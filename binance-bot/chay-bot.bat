@echo off
rem Nhap dup file nay de chay bot. Dong cua so = dung bot.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0run.ps1" %*
