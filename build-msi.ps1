param([switch]$AllowOfflineLink)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$version=(Get-Content package.json -Raw -Encoding utf8 | ConvertFrom-Json).version
$stage=Join-Path $PWD (".scratch/msi-"+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage | Out-Null
$env:TEMP="$PWD\.scratch"
$env:TMP=$env:TEMP
$tools="$PWD\.scratch\wix\tools"
if(Test-Path "$tools\candle.exe"){$env:Path="$tools;$env:Path"}
if(!(Get-Command candle.exe -ErrorAction Ignore)){throw "WiX 3.14.1 missing"}
Copy-Item portable/lib,portable/dist,portable/index.html,README.md,THIRD_PARTY.md,licenses -Destination $stage -Recurse
"Manifest-Version: 1.0`r`nMain-Class: Server`r`nClass-Path: lib/gson-2.12.1.jar lib/sqlite-jdbc.jar`r`n" | Set-Content -Encoding ascii "$stage.mf"
jar cfm "$stage/Guiyu.jar" "$stage.mf" -C portable Server.class -C portable cn
if($LASTEXITCODE){throw 'JAR packaging failed'}
jpackage --temp "$stage-work" --verbose --type msi --name Guiyu --vendor Guiyu --app-version $version --input $stage --main-jar Guiyu.jar --main-class Server --runtime-image portable/runtime --win-per-user-install --win-menu --win-shortcut --win-upgrade-uuid 275a59e4-ce02-4a9e-9831-6ffd2c26ba51 --win-console --java-options "--enable-native-access=ALL-UNNAMED" --dest "$stage-out"
if($LASTEXITCODE){
 if(!$AllowOfflineLink -or !(Test-Path "$stage-work/wixobj/main.wixobj")){throw 'MSI packaging failed'}
 Write-Warning 'Offline WiX link without ICE checks. Verify with msiexec /a and run regression tests.'
 $work="$stage-work"
 New-Item -ItemType Directory -Force "$stage-out" | Out-Null
 Push-Location "$work/image/Guiyu"
 try {
  light.exe -nologo -spdb -sval -ext WixUtilExtension -out "$stage-out/Guiyu-$version.msi" -b "$work/config" -loc "$work/config/MsiInstallerStrings_zh_CN.wxl" -cultures:zh-cn "$work/wixobj/main.wixobj" "$work/wixobj/bundle.wixobj" "$work/wixobj/ui.wixobj" "$work/wixobj/os-condition.wixobj"
  if($LASTEXITCODE){throw 'Offline link failed'}
 }finally{Pop-Location}
}
Copy-Item "$stage-out/Guiyu-$version.msi" "Guiyu-$version-x64.msi" -Force
