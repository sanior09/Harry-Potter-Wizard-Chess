@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "BLENDER_EXE=%LOCALAPPDATA%\Programs\Blender\blender-4.2.9-windows-x64\blender.exe"
if exist "%BLENDER_EXE%" (
    echo [J.A.R.V.I.S.] กำลังเปิดไฟล์โมเดลต้นฉบับ wizard_chess_master.blend ใน Blender 4.2 LTS...
    start "" "%BLENDER_EXE%" "%~dp0blender\wizard_chess_master.blend"
) else (
    echo ไม่พบ Blender ที่ %BLENDER_EXE% กรุณาเปิดไฟล์ blender\wizard_chess_master.blend ด้วยโปรแกรม Blender ของท่าน
    pause
)
