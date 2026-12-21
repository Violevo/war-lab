@echo off
cd /d "%~dp0"
echo Starting War Lab on this computer. Cold Android startup can take a minute.
"..\work\python\python.exe" -u "..\work\launch.py"
if errorlevel 1 pause
