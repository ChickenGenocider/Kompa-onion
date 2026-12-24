# Used by the Windows build on GitHub: installs the app without questions, checks what that made, and removes it again.
# Not meant for your own computer: it installs over a copy you may already have.
param([Parameter(Mandatory)][ValidateSet('install', 'uninstall')]$what)
$ErrorActionPreference = 'Stop'
if (-not $env:GITHUB_ACTIONS) { throw 'This is only for the build on GitHub.' }
$to = Join-Path $env:RUNNER_TEMP 'Skull Clock'
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$entry = 'electron.app.Skull Clock'
$links = @("$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Skull Clock.lnk", (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Skull Clock.lnk'))
$kept = "$env:APPDATA\Skull Clock\reminders.json"
function Assert-That($ok, $words) { if (-not $ok) { throw "Not true: $words" }; Write-Host "OK  $words" }

if ($what -eq 'install') {
  $p = Start-Process (Get-Item dist\*Setup*.exe).FullName -ArgumentList '/S', '/currentuser', "/D=$to" -Wait -PassThru
  Assert-That ($p.ExitCode -eq 0) 'the installer finished'
  Assert-That (Test-Path "$to\Skull Clock.exe") 'the app is in the chosen folder'
  foreach ($l in $links) { Assert-That (Test-Path $l) "there is a shortcut: $l" }

  # Start the real thing and see that it stays up and makes its data folder
  $app = Start-Process "$to\Skull Clock.exe" -PassThru
  Start-Sleep 12
  Assert-That (-not $app.HasExited) 'the installed app keeps running'
  Assert-That (Test-Path "$env:APPDATA\Skull Clock") 'it made its data folder'
  Get-Process 'Skull Clock' | Stop-Process -Force
  Start-Sleep 2
} else {
  Set-Content $kept '[]'
  if (-not (Test-Path $run)) { New-Item $run | Out-Null }
  Set-ItemProperty $run $entry "`"$to\Skull Clock.exe`""
  # _?= makes the uninstaller wait instead of carrying on from a copy of itself, but then it cannot delete itself
  $p = Start-Process "$to\Uninstall Skull Clock.exe" -ArgumentList '/S', '/currentuser', "_?=$to" -Wait -PassThru
  Assert-That ($p.ExitCode -eq 0) 'the uninstaller finished'
  Assert-That (-not (Test-Path "$to\Skull Clock.exe")) 'the app is gone'
  foreach ($l in $links) { Assert-That (-not (Test-Path $l)) "the shortcut is gone: $l" }
  Assert-That ($null -eq (Get-ItemProperty $run).$entry) 'it no longer starts with the computer'
  Assert-That (Test-Path $kept) 'saved things are still there'
}
