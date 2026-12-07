@echo off
chcp 65001 >nul
echo Stopping Gold Office...
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { ($_.CommandLine -like '*office_bridge.py*' -or $_.CommandLine -like '*engine_profile*') -and $_.ProcessId -ne $PID } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"
echo Done.
timeout /t 3 >nul
