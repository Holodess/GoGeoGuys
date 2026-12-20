$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host ""
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "   GoGeoGuys - Запуск сервера для игры с друзьями   " -ForegroundColor Cyan
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Free port 3001 if a previous GoGeoGuys server was left behind
$existing = Get-NetTCPConnection -LocalPort 3001 -State Listen -ErrorAction SilentlyContinue
if ($existing) {
    foreach ($conn in $existing) {
        $proc = Get-Process -Id $conn.OwningProcess -ErrorAction SilentlyContinue
        if ($proc -and $proc.ProcessName -eq "node") {
            Write-Host "[0/3] Закрываю прошлый фоновый сервер GoGeoGuys (PID $($proc.Id))..." -ForegroundColor DarkYellow
            Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
            Start-Sleep -Milliseconds 400
        }
    }
}

# 2. Check build
if (-not (Test-Path "$Root\client\dist\index.html") -or -not (Test-Path "$Root\server\dist\index.js")) {
    Write-Host "[1/3] Собираю проект (первый запуск)..." -ForegroundColor Yellow
    npm run build
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Ошибка сборки! Проверьте вывод выше." -ForegroundColor Red
        Read-Host "Нажмите Enter для выхода"
        exit 1
    }
} else {
    Write-Host "[1/3] Сборка уже готова." -ForegroundColor Green
}

# 3. Start Node server
Write-Host "[2/3] Запускаю сервер GoGeoGuys на порту 3001..." -ForegroundColor Yellow
$serverProc = Start-Process -FilePath "node" -ArgumentList "server/dist/index.js" -WorkingDirectory $Root -PassThru -WindowStyle Hidden

Start-Sleep -Seconds 1
if ($serverProc.HasExited) {
    Write-Host "Сервер не смог запуститься (порт 3001 занят другой программой)." -ForegroundColor Red
    Read-Host "Нажмите Enter для выхода"
    exit 1
}

$tunnelProc = $null
$publicUrl = $null
$logFile = Join-Path $env:TEMP "gogeoguys_tunnel_out.log"
$errFile = Join-Path $env:TEMP "gogeoguys_tunnel_err.log"

try {
    # Try #1: localhost.run (non-Cloudflare, usually works without VPN for friends)
    Write-Host "[3/3] Поднимаю публичную HTTPS-ссылку (localhost.run)..." -ForegroundColor Yellow
    if (Test-Path $logFile) { Remove-Item $logFile -Force }
    $tunnelProc = Start-Process -FilePath "ssh" -ArgumentList "-o", "StrictHostKeyChecking=no", "-o", "ServerAliveInterval=30", "-R", "80:localhost:3001", "nokey@localhost.run" -PassThru -WindowStyle Hidden -RedirectStandardOutput $logFile

    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Milliseconds 500
        if ($tunnelProc.HasExited) { break }
        $txt = Get-Content $logFile -Raw -ErrorAction SilentlyContinue
        if ($txt -match "https://[a-z0-9.-]+\.lhr\.life") {
            $publicUrl = $Matches[0]
            break
        }
    }

    # Try #2: Fallback to Cloudflare Tunnel (HTTP/2) if localhost.run failed
    if (-not $publicUrl) {
        if ($tunnelProc -and -not $tunnelProc.HasExited) {
            Stop-Process -Id $tunnelProc.Id -Force -ErrorAction SilentlyContinue
        }
        Write-Host "localhost.run не ответил — пробую запасной Cloudflare Tunnel (HTTP/2)..." -ForegroundColor DarkYellow
        $cf = Get-Command cloudflared -ErrorAction SilentlyContinue
        $cfPath = if ($cf) { $cf.Source } else { "C:\Program Files (x86)\cloudflared\cloudflared.exe" }
        if (Test-Path $cfPath) {
            if (Test-Path $logFile) { Remove-Item $logFile -Force }
            if (Test-Path $errFile) { Remove-Item $errFile -Force }
            $tunnelProc = Start-Process -FilePath $cfPath -ArgumentList "tunnel", "--protocol", "http2", "--url", "http://localhost:3001", "--no-autoupdate" -PassThru -WindowStyle Hidden -RedirectStandardOutput $logFile -RedirectStandardError $errFile

            for ($i = 0; $i -lt 30; $i++) {
                Start-Sleep -Milliseconds 500
                if ($tunnelProc.HasExited) { break }
                $combined = ""
                if (Test-Path $errFile) { $combined += (Get-Content $errFile -Raw -ErrorAction SilentlyContinue) }
                if (Test-Path $logFile) { $combined += (Get-Content $logFile -Raw -ErrorAction SilentlyContinue) }
                if ($combined -match "https://[a-z0-9-]+\.trycloudflare\.com") {
                    $publicUrl = $Matches[0]
                    break
                }
            }
        }
    }

    if ($publicUrl) {
        Write-Host "Проверяю доступность ссылки..." -ForegroundColor DarkGray
        for ($w = 0; $w -lt 8; $w++) {
            try {
                $h = Invoke-RestMethod -Uri "$publicUrl/api/health" -TimeoutSec 4 -ErrorAction Stop
                if ($h.ok) { break }
            } catch {
                Start-Sleep -Milliseconds 800
            }
        }

        Set-Clipboard -Value $publicUrl
        Write-Host ""
        Write-Host "====================================================" -ForegroundColor Green
        Write-Host "   ГОТОВО! ИГРА ЗАПУЩЕНА И ДОСТУПНА ПО ССЫЛКЕ:      " -ForegroundColor Green
        Write-Host ""
        Write-Host "   $publicUrl" -ForegroundColor White
        Write-Host ""
        Write-Host "   (Ссылка уже скопирована в ваш буфер обмена!)     " -ForegroundColor Yellow
        Write-Host "====================================================" -ForegroundColor Green
        Write-Host ""
        Write-Host "Как играть с друзьями:" -ForegroundColor Cyan
        Write-Host "  1. Браузер сейчас откроет игру по ЭТОЙ публичной ссылке."
        Write-Host "  2. Введите свой ник и нажмите 'Создать лобби'."
        Write-Host "  3. Внутри лобби нажмите 'Скопировать ссылку' — она будет уже с этим адресом!"
        Write-Host "     (Не открывайте localhost:3001, иначе ссылка для друга не сработает.)"
        Write-Host ""
        Write-Host "НЕ ЗАКРЫВАЙТЕ это окно, пока играете!" -ForegroundColor Yellow
        Start-Process $publicUrl
    } else {
        Write-Host ""
        Write-Host "====================================================" -ForegroundColor Red
        Write-Host "  Не удалось поднять публичный туннель!" -ForegroundColor Red
        Write-Host "  Провайдер блокирует и SSH (localhost.run), и Cloudflare." -ForegroundColor Yellow
        Write-Host ""
        Write-Host "  Что сделать:" -ForegroundColor Cyan
        Write-Host "   - Включите VPN только на своём ПК (как хост) и перезапустите PlayWithFriends.bat"
        Write-Host "     (ссылка *.lhr.life у друзей откроется без VPN)."
        Write-Host "   - ИЛИ выложите проект на бесплатный Render.com (постоянный сайт без VPN)."
        Write-Host "====================================================" -ForegroundColor Red
    }

    Write-Host ""
    Read-Host "Когда закончите играть, нажмите Enter — сервер и туннель остановятся"
}
finally {
    Write-Host "Останавливаю сервер и туннель..." -ForegroundColor Yellow
    if ($tunnelProc -and -not $tunnelProc.HasExited) { Stop-Process -Id $tunnelProc.Id -Force -ErrorAction SilentlyContinue }
    if ($serverProc -and -not $serverProc.HasExited) { Stop-Process -Id $serverProc.Id -Force -ErrorAction SilentlyContinue }
    Write-Host "Готово. Можно закрыть окно." -ForegroundColor Green
}
