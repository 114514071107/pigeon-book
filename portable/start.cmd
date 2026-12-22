@echo off
cd /d "%~dp0"
if not exist temp mkdir temp
runtime\bin\java.exe --enable-native-access=ALL-UNNAMED -Dorg.sqlite.tmpdir=temp -cp ".;lib/*" Server --open
if errorlevel 1 pause
