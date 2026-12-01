# One-shot data loader for the Render Postgres benchmark: copies the `public`
# schema from SOURCE_URL into TARGET_URL, then answers HTTP 200 on $PORT so the
# free web service stays healthy. See loadtests/render/README.md.
FROM postgres:17-alpine
COPY load-db.sh /load-db.sh
RUN chmod +x /load-db.sh
CMD ["/load-db.sh"]
