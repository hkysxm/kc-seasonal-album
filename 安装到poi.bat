@echo off
chcp 65001 >nul
title 安装 海色限定图鉴 (poi 插件版)
cd /d "%~dp0"

set "POI_PLUGINS=%APPDATA%\poi\plugins\node_modules"
set "TARGET=%POI_PLUGINS%\poi-plugin-seasonal-album"

echo.
echo   ⚓ 正在安装 海色限定图鉴 (poi-plugin-seasonal-album) 到 poi...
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

if not exist "%POI_PLUGINS%" (
  echo [提示] 未检测到默认 poi 插件目录：%POI_PLUGINS%
  echo 请确认已安装并运行过 poi，或手动将以下 3 个文件复制到你的 poi 插件目录的 poi-plugin-seasonal-album 文件夹中：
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
echo [体积] 仅复制了 package.json + index.js + README.md（无需 node_modules，零冗余占用！）
echo.
echo 请重启 poi 浏览器，即可在插件栏看到「海色限定图鉴」窗口！
pause
