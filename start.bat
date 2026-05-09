@echo off
REM Sports Matchmaking App - Expo Startup Script
REM Run: start.bat [mode] [--clear-cache] [--tunnel]

setlocal enabledelayedexpansion

echo.
echo 🏃 Sports Matchmaking App - Expo Runner
echo ========================================
echo.

REM Check for node_modules
if not exist "node_modules" (
    echo ⚠️  node_modules not found. Installing dependencies...
    echo.
    call npm install
    if errorlevel 1 (
        echo ❌ Installation failed
        exit /b 1
    )
)

REM Default mode is 'dev'
set MODE=dev
set CLEAR_CACHE=0
set USE_TUNNEL=0

REM Parse arguments
for %%A in (%*) do (
    if "%%A"=="reset" (
        set MODE=reset
    ) else if "%%A"=="--clear-cache" (
        set CLEAR_CACHE=1
    ) else if "%%A"=="--tunnel" (
        set USE_TUNNEL=1
    ) else if "%%A"=="web" (
        set MODE=web
    ) else if "%%A"=="ios" (
        set MODE=ios
    ) else if "%%A"=="android" (
        set MODE=android
    )
)

REM Handle reset mode
if "%MODE%"=="reset" (
    echo 🔄 Resetting Expo project...
    if exist .expo (
        rmdir /s /q .expo
    )
    echo ✅ Cache cleared. Run again without 'reset' flag.
    exit /b 0
)

REM Clear cache if requested
if "%CLEAR_CACHE%"=="1" (
    echo 🗑️  Clearing Expo cache...
    call npx expo start --clear
    exit /b 0
)

REM Build startup command
set CMD=npx expo start

if "%USE_TUNNEL%"=="1" (
    set CMD=!CMD! --tunnel
    echo 🌐 Starting with tunnel (cloud connection)...
) else (
    echo 📱 Starting with local connection (LAN)...
)

echo.
if "%MODE%"=="dev" (
    echo 🚀 Mode: Development
    echo Press 'a' for Android, 'i' for iOS, 'w' for Web
) else if "%MODE%"=="web" (
    set CMD=!CMD! --web
    echo 🌐 Mode: Web Browser
) else if "%MODE%"=="ios" (
    set CMD=!CMD! --ios
    echo 🍎 Mode: iOS Simulator
) else if "%MODE%"=="android" (
    set CMD=!CMD! --android
    echo 🤖 Mode: Android Emulator
)

echo.
echo 💡 Keyboard Shortcuts:
echo   • Press 'a' - Android Emulator
echo   • Press 'i' - iOS Simulator
echo   • Press 'w' - Web Browser
echo   • Press 'r' - Reload App
echo   • Press 'c' - Clear Cache
echo   • Press 'q' - Quit
echo.

call !CMD!
