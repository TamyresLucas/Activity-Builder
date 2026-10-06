#!/usr/bin/env bash
# Wait until a published @discuss-ds package version can actually be downloaded.
# npm lists a version in its metadata minutes BEFORE the tarball is served (404), so check both.
# Usage: ds-wait-release.sh <version> [timeout_seconds=900] [package=@discuss-ds/ui]
set -uo pipefail
v="${1:?usage: ds-wait-release.sh <version> [timeout_seconds] [package]}"
timeout="${2:-900}"
pkg="${3:-@discuss-ds/ui}"
name="${pkg#*/}"
end=$((SECONDS + timeout))

echo "Waiting for $pkg@$v on npm (timeout ${timeout}s)..."
until npm view "$pkg@$v" version >/dev/null 2>&1; do
  if (( SECONDS > end )); then echo "TIMEOUT: $pkg@$v is not in the registry metadata yet."; exit 1; fi
  sleep 15
done
echo "metadata: listed"

url="https://registry.npmjs.org/$pkg/-/$name-$v.tgz"
until [ "$(curl -s -o /dev/null -w '%{http_code}' "$url?cb=$SECONDS")" = "200" ]; do
  if (( SECONDS > end )); then echo "TIMEOUT: tarball still 404 ($url). Registry CDN lag; retry in a few minutes."; exit 1; fi
  sleep 20
done
echo "READY: $pkg@$v is downloadable"
