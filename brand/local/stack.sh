#!/usr/bin/env bash
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
branded="${BRANDED_DIR:-$here/../../../tvario-recorder}"

if [[ ! -f "$branded/.brand-applied" ]]; then
	echo "error: $branded is not a branded copy; run scripts/brand/apply.mjs first" >&2
	exit 1
fi

# Docker names (project, containers, image, volumes, network) follow the brand.
STACK_NAME="${STACK_NAME:-$(node -p "require('$here/../brand.json').name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')")}"
export STACK_NAME

port="${LOCAL_PORT:-3100}"
export LOCAL_PORT="$port"
export LOCAL_STACK_DIR="$here"
export CAP_URL="http://localhost:$port"
export MINIO_PORT="127.0.0.1:9000"
export MINIO_CONSOLE_PORT="127.0.0.1:9001"

if [[ -f "$here/extension-key.json" ]]; then
	CAP_CHROME_EXTENSION_ID="$(node -p "require('$here/extension-key.json').extensionId")"
	export CAP_CHROME_EXTENSION_ID
fi

standalone="$branded/apps/web/.next/standalone"

if [[ "${1:-}" == "build-web" ]]; then
	(
		cd "$branded"
		# Some pages load the sign-in settings while the site is compiled, which
		# checks that the required server settings exist. These stand-ins only
		# satisfy that check: nothing connects to them, and the running
		# container gets the real values from docker-compose.yml.
		DATABASE_URL="${DATABASE_URL:-mysql://build:build@127.0.0.1:1/build}" \
			WEB_URL="${WEB_URL:-$CAP_URL}" \
			NEXTAUTH_URL="${NEXTAUTH_URL:-$CAP_URL}" \
			NEXTAUTH_SECRET="${NEXTAUTH_SECRET:-build-time-placeholder}" \
			CAP_AWS_BUCKET="${CAP_AWS_BUCKET:-build}" \
			CAP_AWS_REGION="${CAP_AWS_REGION:-us-east-1}" \
			NEXT_PUBLIC_DOCKER_BUILD=true NEXT_PUBLIC_WEB_URL="$CAP_URL" bun run build:web
	)
	shift
	set -- build cap-web "$@"
fi

if [[ ! -f "$standalone/apps/web/server.js" ]]; then
	echo "error: the web app is not built; run: $0 build-web" >&2
	exit 1
fi

SHARP_VERSION="$(node -p "require('$standalone/node_modules/@img/sharp-darwin-arm64/package.json').version" 2>/dev/null || node -p "require('$branded/node_modules/sharp/package.json').version")"
export SHARP_VERSION
FFMPEG_STATIC_VERSION="$(node -p "require('$standalone/node_modules/ffmpeg-static/package.json').version")"
export FFMPEG_STATIC_VERSION

# Docker only reads a Dockerfile outside the build context when it sits under
# the current directory, so run from the folder that holds Dockerfile.web.
cd "$here"

exec docker compose \
	--project-name "$STACK_NAME" \
	--project-directory "$branded" \
	-f "$branded/docker-compose.yml" \
	-f "$here/docker-compose.override.yml" \
	"$@"
