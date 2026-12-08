#!/usr/bin/env bash
# 파일명: backend/run.sh
# 작성자: LSH
# 설명: FastAPI 백엔드 prod/dev 실행/중지/상태 확인/재시작 스크립트
# 실행 전 MYWEB_STATE_TAG_SECRET을 UTF-8 32바이트 이상의 환경변수로 주입하고
# primary DB를 PostgreSQL로 설정한다. 서명 Hop 사용 시 MYWEB_INTERNAL_HOP_KEYS_JSON
# 또는 MYWEB_INTERNAL_HOP_KID/MYWEB_INTERNAL_HOP_SECRET도 환경에서 주입한다.

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
LOG_DIR="${LOG_DIR:-$SCRIPT_DIR/logs}"
mkdir -p -- "$LOG_DIR"
LOG_DIR="$(cd -- "$LOG_DIR" && pwd)"
export LOG_DIR

CONFIG_FILE="${BACKEND_CONFIG:-$SCRIPT_DIR/config.ini}"
DEV_CONFIG_FILE="${BACKEND_CONFIG:-$SCRIPT_DIR/config.test.ini}"
PID_FILE_PROD="$LOG_DIR/backend.pid"
PID_FILE_DEV="$LOG_DIR/backend-dev.pid"
OUT_FILE_PROD="$LOG_DIR/backend.out"
ERR_FILE_PROD="$LOG_DIR/backend.err"
OUT_FILE_DEV="$LOG_DIR/backend-dev.out"
ERR_FILE_DEV="$LOG_DIR/backend-dev.err"

parse_port() {
  local config_file="$1"
  [[ "$config_file" == /* ]] || config_file="$SCRIPT_DIR/$config_file"
  if [[ -f "$config_file" ]]; then
    # INI 파싱: [SERVER] 섹션의 port 값을 가져온다.
    # 섹션 이후 첫 port= 라인 추출
    awk -F '=' '
      BEGIN { in_server=0 }
      /^\[SERVER\]/ { in_server=1; next }
      /^\[/ { in_server=0 }
      in_server && tolower($1) ~ /^port[[:space:]]*$/ { gsub(/[[:space:]]/, "", $2); print $2; exit }
    ' "$config_file"
  fi
}

is_port_number() {
  [[ "${1:-}" =~ ^[0-9]+$ ]]
}

is_port_listening() {
  local port="${1:-}"
  if ! is_port_number "$port"; then
    return 1
  fi
  [[ -n "$(ss -Hltn "sport = :$port")" ]]
}

session_is_running() {
  local pid="$1"
  [[ "$pid" =~ ^[1-9][0-9]*$ ]] &&
    ps -s "$pid" -o stat= | awk '$1 !~ /^Z/ { live = 1 } END { exit !live }'
}

stop_session() {
  local pid_file="$1"
  local pid i
  pid="$(<"$pid_file")"
  if session_is_running "$pid"; then
    # uv forwards TERM to uvicorn; the reload supervisor shuts down and reaps its worker.
    kill -TERM -- "$pid" 2>/dev/null || kill -TERM -- "-$pid" 2>/dev/null || true
    for ((i = 0; i < 100; i++)); do
      session_is_running "$pid" || break
      sleep 0.1
    done
    if session_is_running "$pid"; then
      echo "백엔드 종료 시간 초과 (PID $pid)"
      return 1
    fi
  fi
  rm -f -- "$pid_file"
}

wait_until_started() {
  local mode="${1:-prod}"
  local pid_file="${2:-}"
  local port="${3:-}"
  local err_file="${4:-}"
  local retries=20
  local delay_sec=0.5
  local i

  for ((i = 1; i <= retries; i++)); do
    if [[ ! -f "$pid_file" ]]; then
      break
    fi
    local pid
    pid="$(cat "$pid_file" 2>/dev/null || true)"
    if [[ ! "$pid" =~ ^[1-9][0-9]*$ ]] || ! kill -0 "$pid" 2>/dev/null; then
      echo "백엔드($mode) 시작 실패: 프로세스가 종료됨"
      rm -f "$pid_file"
      if [[ -f "$err_file" ]]; then
        tail -n 40 "$err_file" || true
      fi
      return 1
    fi
    if is_port_listening "$port"; then
      return 0
    fi
    sleep "$delay_sec"
  done

  echo "백엔드($mode) 시작 실패: 포트 $port 리슨 확인 불가"
  [[ ! -f "$pid_file" ]] || stop_session "$pid_file" || return 1
  if [[ -f "$err_file" ]]; then
    tail -n 40 "$err_file" || true
  fi
  return 1
}

SERVER_PORT_PROD="$(parse_port "$CONFIG_FILE")"
SERVER_PORT_PROD="${SERVER_PORT_PROD:-4001}"
SERVER_PORT_DEV="${BACKEND_DEV_PORT:-$(parse_port "$DEV_CONFIG_FILE")}"
SERVER_PORT_DEV="${SERVER_PORT_DEV:-4101}"

start_mode() {
  local mode="${1:-prod}"
  local pid_file="$PID_FILE_PROD"
  local out_file="$OUT_FILE_PROD"
  local err_file="$ERR_FILE_PROD"
  local port="$SERVER_PORT_PROD"
  local config_file="$CONFIG_FILE"
  local extra_args=()

  if [[ "$mode" == "dev" ]]; then
    pid_file="$PID_FILE_DEV"
    out_file="$OUT_FILE_DEV"
    err_file="$ERR_FILE_DEV"
    port="$SERVER_PORT_DEV"
    config_file="$DEV_CONFIG_FILE"
    extra_args+=(--reload)
  fi

  if [[ -f "$pid_file" ]] && session_is_running "$(<"$pid_file")"; then
    echo "백엔드($mode) 이미 실행 중 (PID $(<"$pid_file"))"
    return
  fi
  if ! is_port_number "$port" || is_port_listening "$port"; then
    echo "백엔드($mode) 시작 실패: 사용할 수 없는 포트 $port"
    return 1
  fi
  echo "백엔드($mode) 시작... (port=$port)"
  (
    cd "$SCRIPT_DIR"
    BACKEND_CONFIG="$config_file" APP_ENV="${APP_ENV:-$mode}" \
      nohup setsid uv run --locked uvicorn server:app --no-proxy-headers --no-access-log --host 127.0.0.1 --port "$port" "${extra_args[@]}" \
      </dev/null \
      >"$out_file" 2>"$err_file" &
    printf '%s\n' "$!" >"$pid_file"
  )
  if wait_until_started "$mode" "$pid_file" "$port" "$err_file"; then
    echo "백엔드($mode) 시작됨 (PID $(cat "$pid_file"))"
    return 0
  fi
  return 1
}

stop_mode() {
  local mode="${1:-prod}"
  local pid_file="$PID_FILE_PROD"
  if [[ "$mode" == "dev" ]]; then
    pid_file="$PID_FILE_DEV"
  fi
  if [[ -f "$pid_file" ]]; then
    echo "백엔드($mode) 종료 (PID $(<"$pid_file"))"
    stop_session "$pid_file"
  else
    echo "백엔드($mode) 실행 기록 없음"
  fi
}

status_mode() {
  local mode="${1:-prod}"
  local pid_file="$PID_FILE_PROD"
  if [[ "$mode" == "dev" ]]; then
    pid_file="$PID_FILE_DEV"
  fi
  if [[ -f "$pid_file" ]] && session_is_running "$(<"$pid_file")"; then
    echo "백엔드($mode) 실행 중 (PID $(<"$pid_file"))"
  else
    echo "백엔드($mode) 정지"
  fi
}

restart_mode() {
  local mode="${1:-prod}"
  stop_mode "$mode"
  start_mode "$mode"
}

case "${1:-}" in
  start) start_mode prod ;;
  stop) stop_mode prod ;;
  status) status_mode prod ;;
  restart) restart_mode prod ;;
  start-dev) start_mode dev ;;
  stop-dev) stop_mode dev ;;
  status-dev) status_mode dev ;;
  restart-dev) restart_mode dev ;;
  *)
    echo "사용법: $0 {start|stop|status|restart|start-dev|stop-dev|status-dev|restart-dev}"
    exit 1
    ;;
esac
