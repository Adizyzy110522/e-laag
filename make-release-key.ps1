<#
  Creates the private release key that signs E-Laag and E-Laag Dev (one key for both apps), once per
  PC. Phones and app stores trust the apps by this key, and every future update must be signed
  with the same one, so:
    - it never goes in the repo;
    - back up the key file AND its password somewhere safe outside this PC (a USB drive and a
      password manager). If the key is lost, installed copies can't be updated any more.

  Run it in a window you can see, because it asks you to type a password:
      powershell -ExecutionPolicy Bypass -File .\make-release-key.ps1

  What it does:
    1. Creates %USERPROFILE%\.elaag\elaag-release.jks (it refuses to replace an existing key).
    2. Writes the four ELAAG_RELEASE_* settings into %USERPROFILE%\.gradle\gradle.properties, where
       shared/android/release-signing.gradle reads them during a release build. That file holds the
       password in plain text, as usual for Android builds, so keep it private too.
#>
$ErrorActionPreference = "Stop"

$dir = Join-Path $env:USERPROFILE ".elaag"
$key = Join-Path $dir "elaag-release.jks"
$alias = "elaag"
$gradleProps = Join-Path $env:USERPROFILE ".gradle\gradle.properties"

function Stop-WithMessage([string]$text) {
  Write-Host ""
  Write-Host "  $text" -ForegroundColor Red
  Write-Host ""
  exit 1
}

# keytool comes with Java; Android Studio ships its own copy.
$keytool = $null
foreach ($javaHome in @($env:JAVA_HOME, "C:\Program Files\Android\Android Studio\jbr")) {
  if ($javaHome -and (Test-Path (Join-Path $javaHome "bin\keytool.exe"))) {
    $keytool = Join-Path $javaHome "bin\keytool.exe"
    break
  }
}
if (-not $keytool) { Stop-WithMessage "Couldn't find keytool. Install Android Studio, or set JAVA_HOME." }

if (Test-Path $key) {
  Stop-WithMessage "A release key already exists at $key. It is never replaced: a new key would stop every installed copy from updating."
}

Write-Host ""
Write-Host "  E-Laag release key" -ForegroundColor Cyan
Write-Host "  Choose a password of at least 8 characters, using letters, numbers and symbols"
Write-Host "  found on the keyboard (no spaces at the start or end). Nothing shows as you type."
Write-Host ""

# Asks for the password twice, until both match and it's usable.
while ($true) {
  $first = Read-Host "  Password" -AsSecureString
  $second = Read-Host "  Same password again" -AsSecureString
  $a = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($first))
  $b = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($second))
  if ($a -ne $b) { Write-Host "  The two didn't match. Try again." -ForegroundColor Yellow; continue }
  if ($a.Length -lt 8) { Write-Host "  Use at least 8 characters." -ForegroundColor Yellow; continue }
  if ($a -notmatch '^[\x21-\x7E]([\x20-\x7E]*[\x21-\x7E])?$') {
    Write-Host "  Use only keyboard letters, numbers and symbols, with no space at the start or end." -ForegroundColor Yellow
    continue
  }
  break
}
$password = $a
Remove-Variable a, b

New-Item -ItemType Directory -Force $dir | Out-Null

# keytool reads the password from an environment variable of this window only, so it never
# appears on a command line.
$env:ELAAG_NEW_KEY_PASSWORD = $password
try {
  & $keytool -genkeypair -storetype PKCS12 -keystore $key -alias $alias `
    -keyalg RSA -keysize 4096 -validity 10000 `
    -dname "CN=Cazmire Creates, O=Cazmire Creates, C=PH" `
    -storepass:env ELAAG_NEW_KEY_PASSWORD -keypass:env ELAAG_NEW_KEY_PASSWORD
  if ($LASTEXITCODE -ne 0) { Stop-WithMessage "keytool couldn't create the key (exit code $LASTEXITCODE)." }
  $fingerprint = (& $keytool -list -v -keystore $key -alias $alias -storepass:env ELAAG_NEW_KEY_PASSWORD |
    Select-String "SHA256:").ToString().Trim()
} finally {
  Remove-Item Env:\ELAAG_NEW_KEY_PASSWORD -ErrorAction SilentlyContinue
}

# Java properties treat a backslash as an escape, so double any in the password; the key path
# uses forward slashes.
$escaped = $password.Replace('\', '\\')
$settings = @(
  "ELAAG_RELEASE_STORE_FILE=$($key.Replace('\', '/'))",
  "ELAAG_RELEASE_KEY_ALIAS=$alias",
  "ELAAG_RELEASE_STORE_PASSWORD=$escaped",
  "ELAAG_RELEASE_KEY_PASSWORD=$escaped"
)
Remove-Variable password, escaped

# Keeps whatever else is in gradle.properties, replacing only earlier ELAAG_RELEASE_* lines.
New-Item -ItemType Directory -Force (Split-Path $gradleProps) | Out-Null
$kept = @()
if (Test-Path $gradleProps) {
  $kept = @(Get-Content $gradleProps | Where-Object { $_ -notmatch '^\s*ELAAG_RELEASE_' })
}
Set-Content -Path $gradleProps -Value ($kept + "# E-Laag release signing (make-release-key.ps1)" + $settings) -Encoding ascii

Write-Host ""
Write-Host "  Done. The release key is ready." -ForegroundColor Green
Write-Host ""
Write-Host "  Key file:  $key"
Write-Host "  Settings:  $gradleProps"
Write-Host "  $fingerprint"
Write-Host ""
Write-Host "  BACK UP NOW: copy the key file to a USB drive or other safe place, and save the" -ForegroundColor Yellow
Write-Host "  password in your password manager. Without both, the apps can never be updated." -ForegroundColor Yellow
Write-Host ""
