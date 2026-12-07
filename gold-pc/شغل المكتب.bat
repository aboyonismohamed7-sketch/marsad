@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Gold Office
set "PYTHONIOENCODING=utf-8"
set "PY=%LOCALAPPDATA%\Python\pythoncore-3.13-64\python.exe"
if not exist "%PY%" set "PY=py -3.13"
%PY% office_bridge.py
pause
