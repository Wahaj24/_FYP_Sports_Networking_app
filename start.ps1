# Sports Matchmaking App - Expo Startup Script
# Run: .\start.ps1

param(
    [ValidateSet('dev', 'web', 'ios', 'android', 'reset')]
    [string]$Mode = 'dev',
    [switch]$ClearCache,
    [switch]$Tunnel
)

Write-Host "🏃 Sports Matchmaking App - Expo Runner" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# Check if node_modules exists
if (-not (Test-Path "node_modules")) {
    Write-Host "⚠️  node_modules not found. Installing dependencies..." -ForegroundColor Yellow
    npm install
}

# Clear cache if requested
if ($ClearCache) {
    Write-Host "🗑️  Clearing Expo cache..." -ForegroundColor Yellow
    npx expo start --clear
    exit
}

# Handle reset mode
if ($Mode -eq 'reset') {
    Write-Host "🔄 Resetting Expo project..." -ForegroundColor Yellow
    Remove-Item -Path ".expo" -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host "✅ Cache cleared. Run again without -Reset flag." -ForegroundColor Green
    exit
}

# Build startup command
$startCommand = "npx expo start"

# Add tunnel mode if requested
if ($Tunnel) {
    $startCommand += " --tunnel"
    Write-Host "🌐 Starting with tunnel (cloud connection)..." -ForegroundColor Cyan
} else {
    Write-Host "📱 Starting with local connection (LAN)..." -ForegroundColor Cyan
}

# Add mode-specific flags
switch ($Mode) {
    'dev' {
        Write-Host "Mode: Development (press 'a' for Android, 'i' for iOS, 'w' for Web)" -ForegroundColor Green
        # Default - just run without extra flags
    }
    'web' {
        $startCommand += " --web"
        Write-Host "Mode: Web Browser" -ForegroundColor Green
    }
    'ios' {
        $startCommand += " --ios"
        Write-Host "Mode: iOS Simulator" -ForegroundColor Green
    }
    'android' {
        $startCommand += " --android"
        Write-Host "Mode: Android Emulator" -ForegroundColor Green
    }
}

Write-Host ""
Write-Host "💡 Tips:" -ForegroundColor Yellow
Write-Host "  • Press 'a' to open Android Emulator" -ForegroundColor Gray
Write-Host "  • Press 'i' to open iOS Simulator" -ForegroundColor Gray
Write-Host "  • Press 'w' to open Web Browser" -ForegroundColor Gray
Write-Host "  • Press 'r' to reload app" -ForegroundColor Gray
Write-Host "  • Press 'c' to clear cache" -ForegroundColor Gray
Write-Host "  • Press 'q' to quit" -ForegroundColor Gray
Write-Host ""

# Run the command
Invoke-Expression $startCommand
