@echo off
setlocal
chcp 65001 >nul
title Tuntun - Campus
pushd "%~dp0" || exit /b 1
node scripts\tuntun.mjs demo
set "result=%errorlevel%"
popd
if not "%result%"=="0" pause
exit /b %result%
