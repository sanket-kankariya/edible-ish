@echo off
setlocal
set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"
cd /d "%~dp0"
echo Starting Edible-ish PWA on http://localhost:3001 ...
start "" http://localhost:3001
npx vite preview --host 0.0.0.0 --port 3001
