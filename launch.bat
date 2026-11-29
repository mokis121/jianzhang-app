@echo off
chcp 65001 >nul
cd /d "%~dp0"

netstat -ano | findstr ":5173 " | findstr "LISTENING" >nul 2>&1
if %errorlevel%==0 (
  start "" "http://localhost:5173"
  exit /b 0
)

title 简账本地服务 (关闭此窗口将停止服务)
echo 正在启动「简账」本地服务（已开启局域网访问）...
echo 电脑访问：http://localhost:5173
echo 手机访问：请查看下方 Network 地址（需连接同一 Wi-Fi）
echo （不用时直接关闭此窗口即可停止服务）
echo.
call npm.cmd run dev -- --host --port 5173 --open
