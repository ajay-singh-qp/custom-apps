#!/usr/bin/env bash
# Builds the production image and boots it the way the platform's deploy
# agent does for an app without a database: the app container with the same
# Docker healthcheck (`wget … /api/health`). Passes when the container turns
# healthy and `/` renders with OAuth off (no OAuth env set); cleans
# everything up on exit.
#
# Knobs (env): SMOKE_HEALTH_TIMEOUT_SECONDS, SMOKE_KEEP_IMAGE=1.
set -euo pipefail

HEALTH_TIMEOUT_SECONDS="${SMOKE_HEALTH_TIMEOUT_SECONDS:-90}"
APP_PORT=3000

RUN_ID="$(date +%s)-$$"
IMAGE="custom-apps-tenants/template-smoke:smoke-${RUN_ID}"
APP_CONTAINER="template-smoke-app-${RUN_ID}"
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"

log() { printf '[docker-smoke] %s\n' "$*"; }

SECRET_FILE=""
cleanup() {
  local status=$?
  # The npm token's temp file goes on every exit path (Ctrl-C, failed build).
  [ -n "$SECRET_FILE" ] && rm -f "$SECRET_FILE"
  if [ "$status" -ne 0 ] && docker container inspect "$APP_CONTAINER" >/dev/null 2>&1; then
    log "app container logs:"
    docker logs --tail 100 "$APP_CONTAINER" 2>&1 || true
  fi
  docker rm -f "$APP_CONTAINER" >/dev/null 2>&1 || true
  if [ "${SMOKE_KEEP_IMAGE:-0}" != "1" ]; then
    docker image rm "$IMAGE" >/dev/null 2>&1 || true
  fi
  if [ "$status" -eq 0 ]; then log "PASS"; else log "FAIL (exit $status)"; fi
}
trap cleanup EXIT

if [ -z "${NPM_TOKEN:-}" ]; then
  log "NPM_TOKEN is not set — the build needs it for the private @npm-questionpro packages (passed as a BuildKit secret)."
  exit 1
fi

log "building $IMAGE"
# File-based secret (`src=`), same as calcite's build-app.yml: works on every
# BuildKit version. Removed right after the build.
SECRET_FILE="$(mktemp)"
printf '%s' "$NPM_TOKEN" > "$SECRET_FILE"
build_status=0
docker build --secret "id=npm_token,src=${SECRET_FILE}" -t "$IMAGE" "$APP_DIR" || build_status=$?
rm -f "$SECRET_FILE"
[ "$build_status" -eq 0 ] || exit "$build_status"

user="$(docker image inspect -f '{{.Config.User}}' "$IMAGE")"
if [ -z "$user" ] || [ "$user" = "root" ] || [ "$user" = "0" ]; then
  log "image runs as root (Config.User='$user') — the deploy agent refuses it"
  exit 1
fi

log "starting the app with the deploy agent's healthcheck"
docker run -d --name "$APP_CONTAINER" \
  --health-cmd "wget -qO /dev/null http://127.0.0.1:${APP_PORT}/api/health" \
  --health-interval 2s --health-timeout 3s --health-retries 3 \
  "$IMAGE" >/dev/null

deadline=$(( $(date +%s) + HEALTH_TIMEOUT_SECONDS ))
while :; do
  health="$(docker inspect -f '{{.State.Health.Status}}' "$APP_CONTAINER" 2>/dev/null || echo missing)"
  running="$(docker inspect -f '{{.State.Running}}' "$APP_CONTAINER" 2>/dev/null || echo false)"
  if [ "$health" = "healthy" ]; then
    log "app is healthy"
    break
  fi
  if [ "$running" != "true" ]; then
    log "app container exited before becoming healthy"
    exit 1
  fi
  if [ "$(date +%s)" -ge "$deadline" ]; then
    log "app not healthy after ${HEALTH_TIMEOUT_SECONDS}s (last status: $health)"
    exit 1
  fi
  sleep 2
done

# No OAuth env is passed, so QUESTIONPRO_OAUTH_ENABLED is unset and OAuth is
# off: a real page must render (not just /api/health).
log "loading / with OAuth disabled"
if ! docker exec "$APP_CONTAINER" wget -qO /dev/null "http://127.0.0.1:${APP_PORT}/"; then
  log "GET / failed with OAuth disabled"
  docker logs --tail 50 "$APP_CONTAINER" || true
  exit 1
fi
