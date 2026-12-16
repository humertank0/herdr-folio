param(
    [string]$HomeDir = $(if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { Join-Path $HOME ".config\herdr-app" }),
    [switch]$Force
)

$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$modsDir = Join-Path $HomeDir "mods"
$dstMod = Join-Path $modsDir "folio"
$markerPath = Join-Path $dstMod ".herdr-folio"

if ((Test-Path -LiteralPath $dstMod) -and -not (Test-Path -LiteralPath $markerPath) -and -not $Force) {
    throw "Refusing to overwrite existing directory '$dstMod' because it lacks the '.herdr-folio' ownership marker. Pass -Force if you want to overwrite it."
}

New-Item -ItemType Directory -Force -Path $dstMod | Out-Null

foreach ($fileName in @("mod.json", "main.js", ".herdr-folio")) {
    $srcFile = Join-Path $here "mods\folio\$fileName"
    $tmpFile = Join-Path $dstMod ".$fileName.tmp.$PID"
    $dstFile = Join-Path $dstMod $fileName
    try {
        Copy-Item -LiteralPath $srcFile -Destination $tmpFile -Force
        [System.IO.File]::Move($tmpFile, $dstFile, $true)
    } finally {
        if (Test-Path -LiteralPath $tmpFile) {
            Remove-Item -LiteralPath $tmpFile -Force -ErrorAction SilentlyContinue
        }
    }
}

$keysPath = Join-Path $HomeDir "keys.json"
$existingAcl = $null
if (Test-Path -LiteralPath $keysPath) {
    try { $existingAcl = Get-Acl -LiteralPath $keysPath } catch { $existingAcl = $null }
    $rawKeys = Get-Content -LiteralPath $keysPath -Raw -Encoding UTF8
    $keys = if ([string]::IsNullOrWhiteSpace($rawKeys)) { @{ global = @{} } } else { $rawKeys | ConvertFrom-Json -AsHashtable }
} else {
    $keys = @{ global = @{} }
}
if (-not ($keys -is [hashtable])) {
    throw "Unexpected root structure in '$keysPath' (expected a JSON object)."
}
if (-not $keys.ContainsKey("global") -or $null -eq $keys["global"]) {
    $keys["global"] = @{}
}

$defaults = [ordered]@{
    'alt-`'        = 'mod.open:folio'
    'ctrl-shift-y' = 'mod.open:folio'
}
foreach ($k in $defaults.Keys) {
    if (-not $keys["global"].ContainsKey($k)) {
        $keys["global"][$k] = $defaults[$k]
        Write-Host "Bound $k -> $($defaults[$k])"
    } else {
        Write-Host "Kept existing binding for ${k}: $($keys['global'][$k])"
    }
}

$json = ($keys | ConvertTo-Json -Depth 10) + "`n"
$keysTmp = "$keysPath.tmp.$PID"
try {
    [System.IO.File]::WriteAllText($keysTmp, $json, [System.Text.UTF8Encoding]::new($false))
    if ($null -ne $existingAcl) {
        try { Set-Acl -LiteralPath $keysTmp -AclObject $existingAcl } catch {}
    }
    [System.IO.File]::Move($keysTmp, $keysPath, $true)
} finally {
    if (Test-Path -LiteralPath $keysTmp) {
        Remove-Item -LiteralPath $keysTmp -Force -ErrorAction SilentlyContinue
    }
}

Write-Host "Installed herdr-folio into $dstMod"
