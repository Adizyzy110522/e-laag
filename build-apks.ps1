<#
  Builds the release APKs of both apps (E-Laag and E-Laag Dev) for testing on a phone, and copies
  them to the Desktop as E-Laag.apk and E-Laag-Dev.apk.

  Run it in a terminal you can see, so Gradle's live progress bar shows:
      powershell -ExecutionPolicy Bypass -File .\build-apks.ps1
  Only one app:
      powershell -ExecutionPolicy Bypass -File .\build-apks.ps1 -Only mobile   (or -Only dev)
  Open it in its own new window (what Claude uses):
      Start-Process powershell -ArgumentList '-NoExit','-ExecutionPolicy','Bypass','-File','C:\dev\e-laag\build-apks.ps1'

  When it's done it plays a tone, then a voice says the APKs are ready (or that the build failed).
#>
param(
  [ValidateSet("all", "mobile", "dev")]
  [string]$Only = "all"
)

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$desktop = [Environment]::GetFolderPath("Desktop")

# The two apps, in build order: folder, the name shown here, the file it becomes on the Desktop.
$apps = @(
  @{ Dir = "mobile"; Name = "E-Laag"; Apk = "E-Laag.apk" },
  @{ Dir = "dev"; Name = "E-Laag Dev"; Apk = "E-Laag-Dev.apk" }
) | Where-Object { $Only -eq "all" -or $_.Dir -eq $Only }

function Write-Banner([string]$text, [string]$color = "Cyan") {
  Write-Host ""
  Write-Host ("=" * 60) -ForegroundColor $color
  Write-Host "  $text" -ForegroundColor $color
  Write-Host ("=" * 60) -ForegroundColor $color
}

# A tone, then a voice saying how it went.
function Send-Announcement([string]$words, [bool]$ok) {
  try {
    $tone = if ($ok) { "C:\Windows\Media\Alarm01.wav" } else { "C:\Windows\Media\Windows Critical Stop.wav" }
    (New-Object Media.SoundPlayer $tone).PlaySync()
  } catch { [Console]::Beep(880, 400) }
  try {
    Add-Type -AssemblyName System.Speech
    (New-Object System.Speech.Synthesis.SpeechSynthesizer).Speak($words)
  } catch { }
}

# Who signed an APK: the certificate's name and its SHA-256 fingerprint, read with apksigner from
# the newest Android build-tools. $null when apksigner can't verify it.
function Get-ApkSigner([string]$apk) {
  $tools = Get-ChildItem "C:\Android\Sdk\build-tools" -Directory |
    Sort-Object { [version]($_.Name -replace '[^\d.].*$', '') } | Select-Object -Last 1
  $apksigner = Join-Path $tools.FullName "apksigner.bat"
  # Through cmd, so apksigner's Java warnings on stderr can't stop this script.
  $lines = cmd /c "`"$apksigner`" verify --print-certs `"$apk`" 2>nul"
  if ($LASTEXITCODE -ne 0) { return $null }
  $name = ($lines | Select-String "certificate DN: (.*)$" | Select-Object -First 1).Matches.Groups[1].Value
  $sha = ($lines | Select-String "certificate SHA-256 digest: (.*)$" | Select-Object -First 1).Matches.Groups[1].Value
  return @{ Name = $name; Sha256 = $sha }
}

$total = $apps.Count
$started = Get-Date
$step = 0
$built = @()

foreach ($app in $apps) {
  $step++
  $label = "Step $step/${total}: $($app.Name)"
  $host.UI.RawUI.WindowTitle = "Building APKs - $label"
  Write-Banner "$label   (overall $([math]::Round(($step - 1) / $total * 100))% done)"

  $android = Join-Path $root "$($app.Dir)\android"
  # Old bundled assets from an earlier build would otherwise ship again (they made the APK 60 MB bigger once)
  foreach ($stale in @("app\build\generated\res\react", "app\build\generated\assets\react")) {
    $p = Join-Path $android $stale
    if (Test-Path $p) { Remove-Item -Recurse -Force $p }
  }

  $t0 = Get-Date
  Push-Location $android
  try {
    # --console=rich draws Gradle's live bar: <=====------> 42% EXECUTING [1m 03s]
    # Two CPU types cover practically every Android phone and keep the APK small.
    & .\gradlew.bat assembleRelease "-PreactNativeArchitectures=arm64-v8a,armeabi-v7a" --console=rich
    $code = $LASTEXITCODE
  } finally {
    Pop-Location
  }
  if ($code -ne 0) {
    $host.UI.RawUI.WindowTitle = "APK build FAILED - $($app.Name)"
    Write-Banner "$($app.Name) failed to build (exit code $code). Scroll up for the error." "Red"
    Send-Announcement "The $($app.Name) build failed." $false
    exit $code
  }

  $out = Join-Path $android "app\build\outputs\apk\release\app-release.apk"

  # Phone installers (Infinix's, for one) reject apps signed with Android's public debug key, so an
  # APK signed with it is never handed over. make-release-key.ps1 sets up the real key, once.
  $signer = Get-ApkSigner $out
  if (-not $signer -or $signer.Name -like "*CN=Android Debug*") {
    $host.UI.RawUI.WindowTitle = "APK build FAILED - $($app.Name)"
    Write-Banner "$($app.Name) is signed with the public debug key, not the E-Laag release key. Run make-release-key.ps1 once, then build again." "Red"
    Send-Announcement "The $($app.Name) build isn't signed with the release key." $false
    exit 1
  }
  Write-Host "  Signed with: $($signer.Name)" -ForegroundColor Green
  Write-Host "  Key SHA-256: $($signer.Sha256)" -ForegroundColor Green

  $dest = Join-Path $desktop $app.Apk
  Copy-Item $out $dest -Force
  $mb = [math]::Round((Get-Item $dest).Length / 1MB)
  $mins = [math]::Round(((Get-Date) - $t0).TotalMinutes, 1)
  Write-Host ""
  Write-Host "  Done: $($app.Apk), $mb MB, in $mins min" -ForegroundColor Green
  $built += "$($app.Apk) ($mb MB)"
}

$host.UI.RawUI.WindowTitle = "APKs ready"
$all = [math]::Round(((Get-Date) - $started).TotalMinutes, 1)
Write-Banner "All done in $all min (100%). On your Desktop: $($built -join ', ')" "Green"
Send-Announcement "The APKs are ready." $true
