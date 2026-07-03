@echo off
chcp 65001 >nul
title 修真世界模拟器

echo ========================================
echo      修真世界模拟器 - 启动器
echo ========================================
echo.

REM 检查Node.js
where node >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [错误] 未检测到Node.js
    echo 请先安装Node.js: https://nodejs.org/
    pause
    exit /b 1
)

REM 获取当前目录
set APP_DIR=%~dp0
cd /d "%APP_DIR%"

REM 启动后端API服务器 (新窗口)
echo [1/2] 启动后端API服务器...
start "修真世界-API服务器" cmd /k "node server/index.js"

REM 等待后端启动
timeout /t 3 /nobreak >nul

REM 启动前端开发服务器
echo [2/2] 启动前端服务...
start "修真世界模拟器" cmd /k "npm run dev"

echo.
echo ========================================
echo   后端API: http://localhost:3001
echo   前端界面: http://localhost:5173
echo ========================================
echo.
echo   请在浏览器中打开: http://localhost:5173
echo   按任意键退出此窗口...
pause >nul