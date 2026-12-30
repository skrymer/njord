#!/bin/sh
# Brings the backend up from source under the dev profile, in the background, and takes it down
# again, for the verify walk-through (.claude/skrymer-ai.config.mjs) and the smokes' web server.
# `up` returns once the backend answers on its port; `down` stops what `up` started, and nothing
# else; `run` is `up` that stays in the foreground until it is stopped, then takes it down.
# Each `up` starts on an empty database of its own, which `down` deletes, so no run leaves its rows for
# the next, nor in backend/data, the database `just` runs the app on.
set -eu

cd "$(dirname "$0")/../backend"
log=build/dev-backend.log
# Links resolved, so the project has one such folder whichever path the script is called by.
data_dir=$(pwd -P)/build/dev-backend-data
port=47508

# Every process of this project's run, Gradle, the app and its PostgreSQL included: each inherits
# DEV_BACKEND, which only `start` sets, and keeps it when the process that started it has gone. Read
# from /proc, so on Linux only.
listed() {
  grep -lzxF -e "DEV_BACKEND=$data_dir" /proc/[0-9]*/environ 2>/dev/null | cut -d/ -f3
}

# None only when a second list has none either: a process started after the first was made isn't on it,
# and the one that started it may have ended before it was read.
running() {
  found=$(listed)
  [ -n "$found" ] || found=$(listed)
  echo "$found"
}

refuse_if_running() {
  if curl -s -o /dev/null "http://127.0.0.1:$port/"; then
    echo "port $port is already answering; stop that backend first" >&2
    exit 1
  fi
  # One still starting doesn't answer yet, and its database is the one a second start would delete.
  if [ -n "$(running)" ]; then
    echo "a backend is already starting; stop it first" >&2
    exit 1
  fi
}

start() {
  mkdir -p build
  # One that a killed run left behind.
  rm -rf "$data_dir"
  # No long-lived daemon, which would outlive the run and keep its environment.
  DEV_BACKEND="$data_dir" APP_DATA_DIR="$data_dir" SPRING_PROFILES_ACTIVE=dev \
    ./gradlew --no-daemon bootRun >"$log" 2>&1 &
  i=0
  until curl -s -o /dev/null "http://127.0.0.1:$port/"; do
    i=$((i + 1))
    if [ "$i" -gt 300 ] || ! kill -0 "$!" 2>/dev/null; then
      echo "the backend didn't come up; its log: backend/$log" >&2
      # A backend still starting after the wait is stopped, so a retry finds the port free.
      stop
      exit 1
    fi
    sleep 1
  done
}

stop() {
  signal=TERM
  i=0
  pids=$(running)
  while [ -n "$pids" ] && [ "$i" -lt 35 ]; do
    i=$((i + 1))
    # It has had its time to stop, and its database is about to go.
    [ "$i" -le 30 ] || signal=KILL
    kill -"$signal" $pids 2>/dev/null || true
    sleep 1
    # Again each time, for what one of them started since.
    pids=$(running)
  done
  rm -rf "$data_dir"
}

case "${1:-}" in
up)
  refuse_if_running
  start
  ;;
down)
  stop
  ;;
run)
  refuse_if_running
  # Before the start, so a run stopped while its backend starts takes that down too.
  # Told again to stop, it goes on: a second signal would end `stop` before it deletes the database.
  trap 'trap "" HUP INT TERM; stop' EXIT
  trap 'exit 0' HUP INT TERM
  start
  while kill -0 "$!" 2>/dev/null; do
    sleep 1
  done
  ;;
*)
  echo "usage: $0 up|down|run" >&2
  exit 2
  ;;
esac
