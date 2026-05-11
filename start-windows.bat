@echo off
chcp 65001 >nul
title 3D 动物园大冒险 - 启动服务器
echo.
echo ========================================
echo   3D 动物园大冒险 - 本地服务器启动
echo ========================================
echo.

REM 优先尝试 Python 3
where python >nul 2>nul
if %errorlevel%==0 (
    echo [OK] 检测到 Python，正在启动服务器...
    echo.
    echo 浏览器将自动打开，如未自动打开请访问：
    echo   http://localhost:8080
    echo.
    echo 按 Ctrl+C 可停止服务器
    echo ========================================
    echo.
    start "" "http://localhost:8080"
    python -m http.server 8080
    goto :end
)

REM 尝试 py 命令
where py >nul 2>nul
if %errorlevel%==0 (
    echo [OK] 检测到 Python (py)，正在启动服务器...
    echo.
    echo 浏览器将自动打开，如未自动打开请访问：
    echo   http://localhost:8080
    echo.
    start "" "http://localhost:8080"
    py -m http.server 8080
    goto :end
)

REM 尝试 Node.js
where npx >nul 2>nul
if %errorlevel%==0 (
    echo [OK] 检测到 Node.js，使用 npx serve 启动...
    echo.
    echo 浏览器将自动打开，如未自动打开请访问：
    echo   http://localhost:8080
    echo.
    start "" "http://localhost:8080"
    npx serve -p 8080
    goto :end
)

echo [ERROR] 未检测到 Python 或 Node.js
echo.
echo 请先安装以下任一软件：
echo   - Python: https://www.python.org/downloads/
echo   - Node.js: https://nodejs.org/
echo.
echo 或者使用 VS Code 的 Live Server 插件打开 index.html
echo.
pause

:end
pause
