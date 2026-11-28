@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo [J.A.R.V.I.S.] กำลังเปิดกระดานหมากรุกพ่อมด Wizard's Chess ที่ http://localhost:5173 ...
start "" "http://localhost:5173"
npx vite --port 5173
