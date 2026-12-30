#!/bin/sh
set -eu

: "${A1_REPO:?A1_REPO is required}"
: "${A1_TEST_NAME:?A1_TEST_NAME is required}"
: "${A1_REVISION:?A1_REVISION is required}"
: "${A1_REPETITION:?A1_REPETITION is required}"

node --version > /results/worker-node-version.txt
git --version > /results/worker-git-version.txt
cd "$A1_REPO/test/unit"
export PATH="$A1_REPO/test/unit/node_modules/.bin:$A1_REPO/node_modules/.bin:$PATH"

set +e
vitest run test/cli-test.test.ts \
  -t "$A1_TEST_NAME" \
  --no-cache \
  --fsModuleCachePath=/tmp/lumi-a1-tmp/fs-cache \
  --reporter=json \
  --outputFile=/results/report.json \
  > /results/vitest.log 2>&1
exit_code=$?
set -e

printf '{"revision":"%s","repetition":%s,"exit_code":%s,"node_version":"%s"}\n' \
  "$A1_REVISION" "$A1_REPETITION" "$exit_code" "$(cat /results/worker-node-version.txt)" \
  > /results/run.json
