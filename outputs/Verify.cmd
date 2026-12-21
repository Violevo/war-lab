@echo off
cd /d "%~dp0"
if "%~1"=="" (
 "..\work\python\python.exe" backend.py
) else (
 "..\work\python\python.exe" backend.py --apk "%~f1"
)
pause
