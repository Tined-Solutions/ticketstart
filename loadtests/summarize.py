"""Print a compact table from k6 JSON summaries in loadtests/results/.

Usage: python summarize.py [results/<file>.json ...]   (default: every file)
"""
import glob
import json
import sys


def fmt(v):
    return "-" if v is None else f"{v:,.0f}"


def main(paths):
    for path in paths or sorted(glob.glob("results/*.json")):
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        m = data["metrics"]
        reqs = m.get("http_reqs", {}).get("values", {})
        failed = m.get("http_req_failed", {}).get("values", {}).get("rate", 0)
        vus = m.get("vus_max", {}).get("values", {}).get("max")
        checks = m.get("checks", {}).get("values", {})
        print(f"\n== {path}")
        print(
            f"requests={fmt(reqs.get('count'))}  rps={reqs.get('rate', 0):.1f}  "
            f"failed={failed * 100:.2f}%  checks_ok={checks.get('rate', 0) * 100:.2f}%  max_vus={vus}"
        )
        print(f"{'metric':55} {'avg':>7} {'med':>7} {'p90':>7} {'p95':>7} {'p99':>7} {'max':>7}  (ms)")
        for key in sorted(k for k in m if k.startswith("http_req_duration")):
            v = m[key]["values"]
            print(
                f"{key:55} {fmt(v.get('avg')):>7} {fmt(v.get('med')):>7} {fmt(v.get('p(90)')):>7} "
                f"{fmt(v.get('p(95)')):>7} {fmt(v.get('p(99)')):>7} {fmt(v.get('max')):>7}"
            )
        for key in sorted(k for k in m if k.startswith("status_") or k.endswith("_count")):
            print(f"{key:55} {m[key]['values'].get('count')}")
        bad = [k for k, v in m.items() if v.get("thresholds") and any(not t["ok"] for t in v["thresholds"].values())]
        print("thresholds failed:", ", ".join(bad) if bad else "none")


if __name__ == "__main__":
    main(sys.argv[1:])
