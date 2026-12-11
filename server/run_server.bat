@echo off
REM Aurora Concept Designer server. First run: creates server\.venv and installs requirements.
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe (
  python -m venv .venv
  .venv\Scripts\pip install -q -r requirements.txt
)
.venv\Scripts\python -m aurora_server
