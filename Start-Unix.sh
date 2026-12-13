#!/bin/sh
set -e
cd "$(dirname "$0")"
test -x .venv/bin/python || python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
exec .venv/bin/python -m backend.judge_demo
