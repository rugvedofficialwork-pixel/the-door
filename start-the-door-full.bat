@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Installing, this happens once...
  call npm install
)
echo.
echo The Door (full version) is opening at http://localhost:5177
echo Keep this window open during your session. Close it when you are finished.
echo.
start "" http://localhost:5177
call npm run dev
