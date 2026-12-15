#!/bin/sh
# Brings the backend up from source under the dev profile, in the background, and takes it down
# again: the verify walk-through's stack (.claude/skrymer-ai.config.mjs). `up` returns once the
# backend answers on its port; `down` stops the process group `up` started, and nothing else.
set -eu

cd "$(dirname "$0")/../backend"
pid_file=build/dev-backend.pid
log=build/dev-backend.log
port=47508

case "${1:-}" in
up)
  if curl -s -o /dev/null "http://127.0.0.1:$port/"; then
    echo "port $port is already answering; stop that backend first" >&2
    exit 1
  fi
  mkdir -p build
  # No long-lived daemon, so Gradle and the app it forks descend from this process, which `down`
  # stops them through; Gradle's single-use daemon takes a process group of its own.
  SPRING_PROFILES_ACTIVE=dev ./gradlew --no-daemon bootRun >"$log" 2>&1 &
  echo $! >"$pid_file"
  i=0
  until curl -s -o /dev/null "http://127.0.0.1:$port/"; do
    i=$((i + 1))
    if [ "$i" -gt 300 ] || ! kill -0 "$(cat "$pid_file")" 2>/dev/null; then
      echo "the backend didn't come up; its log: backend/$log" >&2
      exit 1
    fi
    sleep 1
  done
  ;;
down)
  [ -f "$pid_file" ] || exit 0
  pids=$(cat "$pid_file")
  # The recorded process and every process below it, the app and its PostgreSQL included.
  next=$pids
  while [ -n "$next" ]; do
    next=$(for p in $next; do pgrep -P "$p" || true; done)
    pids="$pids $next"
  done
  kill -TERM $pids 2>/dev/null || true
  i=0
  while kill -0 $pids 2>/dev/null && [ "$i" -lt 30 ]; do
    i=$((i + 1))
    sleep 1
  done
  rm -f "$pid_file"
  ;;
*)
  echo "usage: $0 up|down" >&2
  exit 2
  ;;
esac
