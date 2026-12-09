@echo off
rem Opens the app with no console window. Run "python app.py --install" once for a desktop shortcut.
cd /d "%~dp0"
start "" pythonw app.py
