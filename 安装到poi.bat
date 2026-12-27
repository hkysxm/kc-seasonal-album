@echo off
chcp 65001 >nul
title 安装 海色限定图鉴 (poi 插件版)
cd /d "%~dp0"

set "POI_BASE=%APPDATA%\poi"
set "POI_EXTRA=%POI_BASE%\plugins-extra\node_modules"
set "TARGET=%POI_EXTRA%\poi-plugin-seasonal-album"

echo.
echo   ⚓ 正在安装 海色限定图鉴 (poi-plugin-seasonal-album) 到 poi 本地扩展目录...
echo.

if not exist "index.js" (
  echo [信息] 未找到预编译 index.js，正在构建...
  call npm run build
  if errorlevel 1 (
    echo 构建失败，请先执行 npm install 再重试。
    pause
    exit /b 1
  )
)

if not exist "%POI_BASE%" (
  echo [提示] 未检测到默认 poi 数据目录：%POI_BASE%
  echo 请确认已安装并运行过 poi，或手动将以下 3 个文件复制到 poi 数据目录的 plugins-extra\node_modules\poi-plugin-seasonal-album 文件夹中：
  echo   - package.json
  echo   - index.js
  echo   - README.md
  pause
  exit /b 1
)

if not exist "%TARGET%" mkdir "%TARGET%"
copy /y "package.json" "%TARGET%\package.json" >nul
copy /y "index.js" "%TARGET%\index.js" >nul
copy /y "README.md" "%TARGET%\README.md" >nul

echo [完成] 已安装至：%TARGET%
echo [说明] 安装在 plugins-extra 目录，点击 poi「自动修复」不会被清空；仅复制 3 个文件，无需 node_modules！
echo.
echo 请重启 poi 浏览器，即可在插件栏看到「海色限定图鉴」窗口！
pause
