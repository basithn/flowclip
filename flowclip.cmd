@echo off
rem flowclip launcher: double-click to open the menu, or run "flowclip render myflow.md".
chcp 65001 >nul
setlocal
set "ROOT=%~dp0"
set "NODE=%ROOT%node\node.exe"
if not exist "%NODE%" set "NODE=node"
if not exist "%ROOT%node_modules\playwright-core\package.json" (
  echo First-time setup needed. Install Node.js 20 or newer, then run "npm install" in this folder.
  if "%~1"=="" pause
  exit /b 1
)
"%NODE%" "%ROOT%src\cli.js" %*
set "CODE=%ERRORLEVEL%"
if "%~1"=="" pause
exit /b %CODE%
