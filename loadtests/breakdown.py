"""Per-step breakdown of a k6 CSV time series (`k6 run --out csv=...`).

Buckets every HTTP request by the number of active VUs at that moment and
prints throughput, latency percentiles and error rate per VU level, so the
breaking point of a ramping test is visible at a glance.

Usage: python breakdown.py results/public-browse-stress.csv
"""
import csv
import sys
from bisect import bisect_right
from collections import defaultdict


def pct(values, p):
    if not values:
        return 0.0
    values = sorted(values)
    k = max(0, min(len(values) - 1, round(p / 100 * (len(values) - 1))))
    return values[k]


def main(path):
    vus_points = []  # (timestamp, vus)
    reqs = []  # (timestamp, duration_ms, status)
    with open(path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            name = row["metric_name"]
            if name == "vus":
                vus_points.append((int(row["timestamp"]), int(float(row["metric_value"]))))
            elif name == "http_req_duration":
                reqs.append((int(row["timestamp"]), float(row["metric_value"]), row["status"]))
    vus_points.sort()
    times = [t for t, _ in vus_points]

    buckets = defaultdict(list)
    seconds = defaultdict(set)
    for ts, dur, status in reqs:
        i = bisect_right(times, ts) - 1
        vus = vus_points[i][1] if i >= 0 else 0
        level = vus if vus < 10 else round(vus / 10) * 10
        buckets[level].append((dur, status))
        seconds[level].add(ts)

    print(f"{'VUs':>5} {'reqs':>6} {'rps':>6} {'p50':>7} {'p95':>7} {'p99':>7} {'err%':>6} {'5xx':>5}")
    for level in sorted(buckets):
        rows = buckets[level]
        durs = [d for d, _ in rows]
        errors = sum(1 for _, s in rows if not s.startswith("2"))
        server = sum(1 for _, s in rows if s.startswith("5"))
        span = max(1, len(seconds[level]))
        print(
            f"{level:>5} {len(rows):>6} {len(rows) / span:>6.1f} {pct(durs, 50):>7.0f} {pct(durs, 95):>7.0f} "
            f"{pct(durs, 99):>7.0f} {errors / len(rows) * 100:>6.1f} {server:>5}"
        )


if __name__ == "__main__":
    main(sys.argv[1])
