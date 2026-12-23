@echo off
title Anu Mithila Vana Apartment Maintenance Portal
echo Starting Anu Mithila Vana Apartment Maintenance Website...
echo Close this window when you want to stop the local server.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"
pause
