$ErrorActionPreference = 'Stop'
$nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
$nodePath = if ($nodeCommand) { $nodeCommand.Source } else { Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' }
if (!(Test-Path -LiteralPath $nodePath)) { throw 'Node.js is required. Install Node.js and run this launcher again.' }
$bridgeRunning = $false
try { $bridgeRunning = (Invoke-RestMethod -Uri 'http://127.0.0.1:8787/health' -TimeoutSec 2).bridge } catch {}
if (!$bridgeRunning) {
    Start-Process -FilePath $nodePath -ArgumentList ('"' + (Join-Path $PSScriptRoot 'rack-bridge.cjs') + '"') -WorkingDirectory $PSScriptRoot -WindowStyle Hidden
    Start-Sleep -Milliseconds 700
    if (!(Invoke-RestMethod -Uri 'http://127.0.0.1:8787/health' -TimeoutSec 3).bridge) { throw 'Could not start the local audio bridge.' }
}
if (!(Get-Process Rack -ErrorAction SilentlyContinue)) {
    $rackPath = 'D:\VCV rack\Rack2Free\Rack.exe'
    if (!(Test-Path -LiteralPath $rackPath)) { throw 'Open VCV Rack and load weaving-time-sound.vcv.' }
    Start-Process -FilePath $rackPath -ArgumentList ('"' + (Join-Path $PSScriptRoot 'weaving-time-sound.vcv') + '"') -WorkingDirectory (Split-Path $rackPath) -WindowStyle Hidden
}
Write-Output 'Audio bridge ready. In the webpage, click Connect Rack. Keep Rack running with weaving-time-sound.vcv loaded.'
