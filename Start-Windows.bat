@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" python -m venv .venv
".venv\Scripts\python.exe" -m pip install -r backend\requirements.txt && ".venv\Scripts\python.exe" -m backend.judge_demo
pause
