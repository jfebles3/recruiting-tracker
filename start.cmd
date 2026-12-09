@echo off
rem Double-click to open the recruiting tracker. The first run also adds a desktop and Start menu shortcut.
cd /d "%~dp0"
python -c "import sys; sys.exit(sys.version_info < (3, 12))" >nul 2>nul
if errorlevel 1 (
  echo This app needs Python 3.12 or newer, and it is not installed yet.
  echo Opening python.org. Install it, tick "Add python.exe to PATH", then double-click start.cmd again.
  start "" https://www.python.org/downloads/
  pause
  exit /b 1
)
if not exist "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Recruiting Tracker.lnk" (
  echo Adding a Recruiting Tracker shortcut to your desktop...
  python app.py --install
)
start "" pythonw app.py
