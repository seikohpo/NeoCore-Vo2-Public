@echo off
title J.A.R.V.I.S — Instalacion GUI
color 0B
cd /d "%~dp0"
echo.
echo  ==========================================
echo   J.A.R.V.I.S  --  Instalando sistema GUI
echo  ==========================================
echo.

:: Install Node dependencies
echo [*] Instalando dependencias Node.js...
call npm install
if errorlevel 1 (
    echo [ERROR] npm install fallo. Asegurate de tener Node.js instalado.
    pause & exit /b 1
)

:: Install Python dependencies for backend
echo.
echo [*] Instalando dependencias Python backend...
python -m pip install -r python\requirements.txt

:: Also install from root JARVIS requirements
echo.
echo [*] Instalando JARVIS core...
python -m pip install -r ..\requirements.txt 2>nul

echo.
echo  ==========================================
echo   Instalacion completa.
echo   Ejecuta run.bat para iniciar JARVIS GUI
echo  ==========================================
echo.
pause
