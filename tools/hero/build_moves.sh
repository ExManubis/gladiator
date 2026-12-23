#!/bin/sh
# Builds assets/hero/moves.bin and moves.json from tools/hero/moves*.py and tools/hero/recordings, in about half a minute.
# The versions are fixed so that the same scripts give the same file.
set -e; cd "$(dirname "$0")/../.."; V=${VENV:-${TMPDIR:-/tmp}/moves-venv}
[ -x "$V/bin/python" ] || python3 -m venv "$V"
"$V/bin/pip" -q install --disable-pip-version-check numpy==2.5.5 scipy==1.18.1
exec "$V/bin/python" -I tools/hero/moves.py
