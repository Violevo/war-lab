@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\bootstrap.ps1" %*
set "result=%errorlevel%"
if not "%result%"=="0" echo Installation needs attention. Check the message above.
exit /b %result%
