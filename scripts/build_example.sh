#!/usr/bin/env bash
# Build a pack's hosted example, retrying transient failures. Some packs fetch Google Fonts at build
# time, and one failed fetch should not fail a deploy. Run it from the pack folder with PAGES_BASE_PATH set.
set -u
for attempt in 1 2 3; do
  if npm run build:example; then exit 0; fi
  echo "::warning::npm run build:example failed (attempt $attempt of 3)"
  [ "$attempt" -lt 3 ] && sleep $((attempt * 20))
done
exit 1
