param(
    [string]$HomeDir = $(if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { Join-Path $HOME ".config\herdr-app" }),
    [switch]$Force
)

$ErrorActionPreference = "Stop"

function Move-AtomicFile {
    param(
        [Parameter(Mandatory = $true)][string]$Source,
        [Parameter(Mandatory = $true)][string]$Destination
    )

    if ([System.IO.File]::Exists($Destination)) {
        $backup = "$Destination.bak.$PID"
        try {
            [System.IO.File]::Replace($Source, $Destination, $backup, $true)
        } finally {
            if ([System.IO.File]::Exists($backup)) {
                Remove-Item -LiteralPath $backup -Force -ErrorAction SilentlyContinue
            }
        }
    } else {
        [System.IO.File]::Move($Source, $Destination)
    }
}

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$modsDir = Join-Path $HomeDir "mods"
$dstMod = Join-Path $modsDir "folio"
$markerPath = Join-Path $dstMod ".herdr-folio"

if (Test-Path -LiteralPath $dstMod) {
    $dstItem = Get-Item -LiteralPath $dstMod -Force
    $isReparse = ($dstItem.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0
    if (($isReparse -or -not (Test-Path -LiteralPath $markerPath)) -and -not $Force) {
        throw "Refusing to overwrite existing '$dstMod' (reparse point or missing '.herdr-folio' ownership marker). Pass -Force if you want to overwrite it."
    }
}

New-Item -ItemType Directory -Force -Path $dstMod | Out-Null

foreach ($fileName in @("mod.json", "main.js", ".herdr-folio")) {
    $srcFile = Join-Path $here "mods\folio\$fileName"
    $tmpFile = Join-Path $dstMod ".$fileName.tmp.$PID"
    $dstFile = Join-Path $dstMod $fileName
    try {
        Copy-Item -LiteralPath $srcFile -Destination $tmpFile -Force
        Move-AtomicFile -Source $tmpFile -Destination $dstFile
    } finally {
        if (Test-Path -LiteralPath $tmpFile) {
            Remove-Item -LiteralPath $tmpFile -Force -ErrorAction SilentlyContinue
        }
    }
}

$keysPath = Join-Path $HomeDir "keys.json"
$keysExisted = Test-Path -LiteralPath $keysPath
$existingAcl = $null
if ($keysExisted) {
    # Fail closed if reading existing NTFS ACL fails (never replace keys.json with weakened permissions)
    $existingAcl = Get-Acl -LiteralPath $keysPath
    if ($null -eq $existingAcl) {
        throw "Failed to read NTFS ACL from '$keysPath'; aborting to preserve existing file permissions."
    }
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
$utf8Bytes = [System.Text.UTF8Encoding]::new($false).GetBytes($json)
$keysTmp = "$keysPath.tmp.$PID"
if (Test-Path -LiteralPath $keysTmp) {
    Remove-Item -LiteralPath $keysTmp -Force
}
try {
    # 1. Create an empty 0-byte temp file with exclusive access first
    $initStream = [System.IO.File]::Open(
        $keysTmp,
        [System.IO.FileMode]::CreateNew,
        [System.IO.FileAccess]::Write,
        [System.IO.FileShare]::None
    )
    $initStream.Close()

    # 2. Apply restrictive ACL onto the 0-byte file BEFORE writing any configuration content (fail closed)
    if ($keysExisted) {
        Set-Acl -LiteralPath $keysTmp -AclObject $existingAcl
    } else {
        $ownerSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
        $systemSid = [System.Security.Principal.SecurityIdentifier]::new([System.Security.Principal.WellKnownSidType]::LocalSystemSid, $null)
        $adminsSid = [System.Security.Principal.SecurityIdentifier]::new([System.Security.Principal.WellKnownSidType]::BuiltinAdministratorsSid, $null)
        $newAcl = [System.Security.AccessControl.FileSecurity]::new()
        $newAcl.SetAccessRuleProtection($true, $false)
        foreach ($sid in @($ownerSid, $systemSid, $adminsSid)) {
            if ($null -ne $sid) {
                $rule = [System.Security.AccessControl.FileSystemAccessRule]::new(
                    $sid,
                    [System.Security.AccessControl.FileSystemRights]::FullControl,
                    [System.Security.AccessControl.AccessControlType]::Allow
                )
                $newAcl.AddAccessRule($rule)
            }
        }
        Set-Acl -LiteralPath $keysTmp -AclObject $newAcl
    }

    # 3. Write configuration bytes only after the file's ACL is locked down, flush to disk, and replace atomically
    $writeStream = [System.IO.File]::Open(
        $keysTmp,
        [System.IO.FileMode]::Truncate,
        [System.IO.FileAccess]::Write,
        [System.IO.FileShare]::None
    )
    try {
        $writeStream.Write($utf8Bytes, 0, $utf8Bytes.Length)
        $writeStream.Flush($true)
    } finally {
        $writeStream.Close()
    }

    Move-AtomicFile -Source $keysTmp -Destination $keysPath
} finally {
    if (Test-Path -LiteralPath $keysTmp) {
        Remove-Item -LiteralPath $keysTmp -Force -ErrorAction SilentlyContinue
    }
}

Write-Host "Installed herdr-folio into $dstMod"
