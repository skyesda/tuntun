@echo off
setlocal
chcp 65001 >nul
title Tuntun - Stop
pushd "%~dp0" || exit /b 1
node scripts\tuntun.mjs stop
set "result=%errorlevel%"
popd
if not "%result%"=="0" pause
exit /b %result%
