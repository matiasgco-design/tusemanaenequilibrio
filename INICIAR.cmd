@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
    py -3.12 -m venv .venv
    if errorlevel 1 python -m venv .venv
    if errorlevel 1 goto :error
)
".venv\Scripts\python.exe" -c "import fastapi, uvicorn, tzdata" >nul 2>&1
if errorlevel 1 (
    ".venv\Scripts\python.exe" -m pip install -r requirements.txt
    if errorlevel 1 goto :error
)
echo.
echo SEMANA - Agenda semanal
echo Abre http://127.0.0.1:8020 en tu navegador.
echo API: http://127.0.0.1:8020/docs
echo Para detener la agenda, presiona Ctrl+C.
echo.
".venv\Scripts\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port 8020
if errorlevel 1 goto :error
exit /b 0
:error
echo No se pudo iniciar la agenda. Revisa el mensaje anterior.
pause
exit /b 1
