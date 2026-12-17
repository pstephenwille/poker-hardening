#!/usr/bin/env bash
set -euo pipefail

SOUFFLE_VERSION=2.5
PACKAGE="x86_64-ubuntu-2404-souffle-${SOUFFLE_VERSION}-Linux.deb"
PACKAGE_URL="https://github.com/souffle-lang/souffle/releases/download/${SOUFFLE_VERSION}/${PACKAGE}"
PACKAGE_SHA512=6b86e554f6aa5abf8a8b55d8312ae37c0957c5bd6c9edeea89246db9406f645ec5e600b84fe6636b1c163da556f0da6c3d2dad46c1083413f2fcf4f95b9ac62c

download_dir=$(mktemp -d)
trap 'rm -rf "$download_dir"' EXIT
chmod 755 "$download_dir"

curl --fail --silent --show-error --location --output "$download_dir/$PACKAGE" "$PACKAGE_URL"
echo "$PACKAGE_SHA512  $download_dir/$PACKAGE" | sha512sum --check --quiet

sudo apt-get update --quiet
sudo apt-get install --yes "$download_dir/$PACKAGE"

souffle --version
