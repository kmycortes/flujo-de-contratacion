@echo off
chcp 65001 >nul
set PYTHONIOENCODING=utf-8
cd /d "%~dp0"

set "PY_CMD="
where python >nul 2>&1 && set "PY_CMD=python"
if not defined PY_CMD (
  if exist "C:\Users\CamiloCortes\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe" (
    set "PY_CMD=C:\Users\CamiloCortes\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
  )
)

if not defined PY_CMD (
  echo [ERROR] No se encontro Python 3 en el equipo.
  pause
  exit /b 1
)

"%PY_CMD%" "importar_openproject.py"
echo.
pause
