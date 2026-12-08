#!/usr/bin/env bash
# Run the offline test layers.
#   ./run_tests.sh           smoke + Layer 1 unit tests
#   ./run_tests.sh --all     adds Layer 2 Firefox integration (Firefox + geckodriver)
#   ./run_tests.sh --chrome  adds Layer 2 Chrome integration (Chrome for Testing + chromedriver)
#   ./run_tests.sh --both    adds both Layer 2 suites
set -uo pipefail
cd "$(dirname "$0")"

echo "== Smoke tests =="
node tests/smoke.js || exit 1

echo
echo "== Layer 1: unit tests (mocked DOM, mocked Netflix player) =="
node tests/unit/run.js || exit 1

ran_layer2=0
case "${1:-}" in
  --all|--both)
    echo
    echo "== Layer 2: Firefox integration tests =="
    node tests/integration/run.js || exit 1
    ran_layer2=1
    ;;
esac
case "${1:-}" in
  --chrome|--both)
    echo
    echo "== Layer 2: Chrome integration tests =="
    node tests/integration-chrome/run-chrome.js || exit 1
    ran_layer2=1
    ;;
esac
if [[ "$ran_layer2" == "0" ]]; then
  echo
  echo "Layer 2 skipped - ./run_tests.sh --all (Firefox), --chrome (Chrome), or --both to include it."
  echo "Layer 3 is the in-extension self-test: press t on a Netflix or Prime watch page."
fi
