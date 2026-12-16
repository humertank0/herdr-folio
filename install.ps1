param(
    [string]$HomeDir = $(if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { Join-Path $HOME ".config\herdr-app" })
)

$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$dstMod = Join-Path $HomeDir "mods\folio"

New-Item -ItemType Directory -Force -Path $dstMod | Out-Null
Copy-Item -Force (Join-Path $here "mods\folio\mod.json") $dstMod
Copy-Item -Force (Join-Path $here "mods\folio\main.js") $dstMod

$keysPath = Join-Path $HomeDir "keys.json"
if (Test-Path $keysPath) {
    $keys = Get-Content $keysPath -Raw | ConvertFrom-Json -AsHashtable
} else {
    $keys = @{ global = @{} }
}
if (-not $keys.ContainsKey("global")) { $keys["global"] = @{} }

foreach ($kv in @{ 'alt-`' = 'mod.open:folio'; 'ctrl-shift-y' = 'mod.open:folio' }.GetEnumerator()) {
    if (-not $keys["global"].ContainsKey($kv.Key)) {
        $keys["global"][$kv.Key] = $kv.Value
        Write-Host "Bound $($kv.Key) -> $($kv.Value)"
    } else {
        Write-Host "Kept existing binding for $($kv.Key): $($keys['global'][$kv.Key])"
    }
}

$json = $keys | ConvertTo-Json -Depth 6
[System.IO.File]::WriteAllText($keysPath, $json + "`n", [System.Text.UTF8Encoding]::new($false))
Write-Host "Installed herdr-folio into $dstMod"
