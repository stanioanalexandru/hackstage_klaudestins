#!/usr/bin/env bash
# Pornește ambele worker-e; dacă unul se oprește, îl repornește după 5 s. Containerul rămâne pornit.
set -u
cd "$(dirname "$0")/.."

ruleaza() {
  local nume=$1; shift
  while true; do
    echo "[$nume] pornit"
    "$@"
    echo "[$nume] oprit (cod $?), repornesc în 5 s"
    sleep 5
  done
}

python -u deploy/recupereaza.py || echo "[recuperare] a eșuat, merg mai departe"

ruleaza analiza python -u analiza/worker.py &
ruleaza montaj python -u montaj/worker.py &
wait
