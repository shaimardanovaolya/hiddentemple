@echo off
"%SystemRoot%\System32\chcp.com" 65001 >nul
setlocal
set "PYTHONIOENCODING=utf-8"
cd /d "%~dp0"
title Hidden Temple - редактор
python -c "import sys; sys.exit(0 if sys.version_info[0] == 3 else 1)" >nul 2>&1
if not errorlevel 1 (
    python "%~dp0server.py" --open editor/ %*
    goto end
)
py -3 --version >nul 2>&1
if not errorlevel 1 (
    py -3 "%~dp0server.py" --open editor/ %*
    goto end
)
echo Не найден Python 3. Установите Python 3 с сайта python.org и снова откройте Editor.cmd.
pause
exit /b 1
:end
set "game_exit=%errorlevel%"
if not "%game_exit%"=="0" (
    echo Редактор не запустился. Причина указана выше. Покажите это окно, если нужна помощь.
    pause
)
exit /b %game_exit%
