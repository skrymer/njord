#!/bin/sh
# Brings the backend up from source under the dev profile, in the background, and takes it down
# again, for the verify walk-through (.claude/skrymer-ai.config.mjs) and the smokes' web server.
# `up` returns once the backend answers on its port; `down` stops what `up` started, and nothing
# else; `run` is `up` that stays in the foreground until it is stopped, then takes it down.
# Each `up` starts on an empty database of its own, which `down` deletes, so no run leaves its rows for
# the next, nor in backend/data, the database `just` runs the app on.
set -eu

cd "$(dirname "$0")/../backend"
pid_file=build/dev-backend.pid
log=build/dev-backend.log
data_dir=$PWD/build/dev-backend-data
port=47508
# Names this project's run in Gradle's arguments, so it can be told from any other process.
mark=-Pdev-backend=$data_dir

# The process number the last start recorded, unless it has since gone to another program.
recorded() {
  [ -f "$pid_file" ] || return 0
  pid=$(cat "$pid_file")
  if ps -o args= -p "$pid" | grep -qF -e "$mark"; then echo "$pid"; fi
}

refuse_if_running() {
  if curl -s -o /dev/null "http://127.0.0.1:$port/"; then
    echo "port $port is already answering; stop that backend first" >&2
    exit 1
  fi
  # One still starting doesn't answer yet, and its database is the one a second start would delete.
  if [ -n "$(recorded)" ]; then
    echo "a backend is already starting; stop it first" >&2
    exit 1
  fi
}

start() {
  mkdir -p build
  # One that a killed run left behind.
  rm -rf "$data_dir"
  # No long-lived daemon, so Gradle and the app it forks descend from this process, which `stop`
  # stops them through. It gets a session of its own where there is setsid: a signal to this script's
  # process group would end Gradle first, and leave the app running with no parent to find it by.
  APP_DATA_DIR="$data_dir" SPRING_PROFILES_ACTIVE=dev \
    $(command -v setsid) ./gradlew --no-daemon "$mark" bootRun >"$log" 2>&1 &
  echo $! >"$pid_file"
  i=0
  until curl -s -o /dev/null "http://127.0.0.1:$port/"; do
    i=$((i + 1))
    if [ "$i" -gt 300 ] || ! kill -0 "$(cat "$pid_file")" 2>/dev/null; then
      echo "the backend didn't come up; its log: backend/$log" >&2
      # A backend still starting after the wait is stopped, so a retry finds the port free.
      stop
      exit 1
    fi
    sleep 1
  done
}

# Those of the given processes that still run, and every process below them.
tree() {
  next=$*
  all=$next
  while [ -n "$next" ]; do
    next=$(for p in $next; do pgrep -P "$p" || true; done)
    all="$all $next"
  done
  for p in $(printf '%s\n' $all | sort -u); do
    if kill -0 "$p" 2>/dev/null; then echo "$p"; fi
  done
}

stop() {
  # The process this run started, recorded or not yet, or else the recorded one; and every process
  # below it, the app and its PostgreSQL included.
  pids=$(tree ${!:-$(recorded)})
  signal=TERM
  i=0
  while [ -n "$pids" ] && [ "$i" -lt 35 ]; do
    i=$((i + 1))
    # It has had its time to stop, and its database is about to go.
    [ "$i" -le 30 ] || signal=KILL
    kill -"$signal" $pids 2>/dev/null || true
    sleep 1
    # Again each time, for what one of them started since.
    pids=$(tree $pids)
  done
  rm -f "$pid_file"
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
  while kill -0 "$(cat "$pid_file")" 2>/dev/null; do
    sleep 1
  done
  ;;
*)
  echo "usage: $0 up|down|run" >&2
  exit 2
  ;;
esac
