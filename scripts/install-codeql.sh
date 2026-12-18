#!/usr/bin/env bash
set -euo pipefail

CODEQL_VERSION=2.27.6
BUNDLE="codeql-bundle-javascript-linux64.tar.zst"
BUNDLE_URL="https://github.com/github/codeql-action/releases/download/codeql-bundle-v${CODEQL_VERSION}/${BUNDLE}"
BUNDLE_SHA256=872a02eaa11b6ed6dac33796d1b964827d12ab93582db5479de579ea8f6a3539
INSTALL_DIR="${HOME}/.local/share/codeql-${CODEQL_VERSION}"
LINK="${HOME}/.local/bin/codeql"

if [ ! -x "$INSTALL_DIR/codeql/codeql" ]; then
  download_dir=$(mktemp -d)
  trap 'rm -rf "$download_dir"' EXIT

  curl --fail --silent --show-error --location --output "$download_dir/$BUNDLE" "$BUNDLE_URL"
  echo "$BUNDLE_SHA256  $download_dir/$BUNDLE" | sha256sum --check --quiet

  mkdir -p "$download_dir/unpacked"
  tar --zstd --extract --file "$download_dir/$BUNDLE" --directory "$download_dir/unpacked"
  mkdir -p "$(dirname "$INSTALL_DIR")"
  mv "$download_dir/unpacked" "$INSTALL_DIR"
fi

mkdir -p "$(dirname "$LINK")"
ln -sf "$INSTALL_DIR/codeql/codeql" "$LINK"

"$LINK" version --format=terse
