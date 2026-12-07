@echo off
chcp 65001 >nul
copy /Y "%~dp0startup_gold_office.vbs" "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\GoldOffice.vbs" >nul
if errorlevel 1 (echo Failed.) else (echo Done: Gold Office will start by itself with Windows.)
start "" wscript "%~dp0تشغيل مخفي.vbs"
echo Gold Office started in the background.
timeout /t 5 >nul
