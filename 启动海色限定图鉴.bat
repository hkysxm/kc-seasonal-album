@echo off
chcp 65001 >nul
title 海色限定图鉴 (KC Seasonal Album)
cd /d "%~dp0"

echo.
echo   ⚓ 正在启动 海色限定图鉴 (KC Seasonal Album)...
echo.

if not exist "node_modules" (
  echo [1/3] 首次运行，正在安装依赖...
  call npm install
  if errorlevel 1 (
    echo 依赖安装失败，请检查 Node.js 环境。
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo [2/3] 正在构建前端界面...
  call npm run build
  if errorlevel 1 (
    echo 前端构建失败。
    pause
    exit /b 1
  )
)

echo [3/3] 启动本地服务并打开浏览器...
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3842"
node server/index.js
pause
