param([switch]$AllowOfflineLink)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$version=(Get-Content package.json -Raw -Encoding utf8 | ConvertFrom-Json).version
# Keep MSI upgrades monotonic across the public version renumbering.
$v=[version]$version
$installerVersion="$($v.Major+2).$($v.Minor).$($v.Build)"
$stage=Join-Path $PWD (".scratch/msi-"+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage | Out-Null
$env:TEMP="$PWD\.scratch"
$env:TMP=$env:TEMP
$tools="$PWD\.scratch\wix\tools"
if(Test-Path "$tools\candle.exe"){$env:Path="$tools;$env:Path"}
if(!(Get-Command candle.exe -ErrorAction Ignore)){throw "WiX 3.14.1 missing"}
Copy-Item portable/lib,portable/dist,portable/index.html,README.md,LICENSE,THIRD_PARTY.md,licenses -Destination $stage -Recurse
"Manifest-Version: 1.0`r`nMain-Class: Server`r`nClass-Path: lib/gson-2.12.1.jar lib/sqlite-jdbc.jar`r`n" | Set-Content -Encoding ascii "$stage.mf"
jar cfm "$stage/Guiyu.jar" "$stage.mf" -C portable Server.class -C portable 'Server$1.class' -C portable 'Server$2.class' -C portable cn
if($LASTEXITCODE){throw 'JAR packaging failed'}
$icon="$stage.ico"
& "$PSScriptRoot/windows/icon.ps1" $icon
$sdk="$PWD/.scratch/webview.zip"
if(!(Test-Path $sdk)){
 curl.exe -fsSL --retry 3 https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3537.50/microsoft.web.webview2.1.0.3537.50.nupkg -o $sdk
}
if((Get-FileHash $sdk).Hash -ne "5EA526BBD728ADDA0DA4D31219267E96460494A427E4894C4E09D9F320F4B9AA"){throw "Invalid WebView2 SDK"}
Expand-Archive -Path $sdk -DestinationPath "$stage-sdk"
$libs="$stage-sdk/lib/net462"
Copy-Item "$libs/Microsoft.Web.WebView2.Core.dll","$libs/Microsoft.Web.WebView2.WinForms.dll","$stage-sdk/runtimes/win-x64/native/WebView2Loader.dll" $stage
Copy-Item "$stage-sdk/LICENSE.txt" "$stage/licenses/WebView2.txt"
& "$env:WINDIR/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /target:winexe /platform:x64 "/win32icon:$icon" "/out:$stage/GuiyuWindow.exe" "/reference:$stage/Microsoft.Web.WebView2.Core.dll" "/reference:$stage/Microsoft.Web.WebView2.WinForms.dll" ".\windows\GuiyuWindow.cs"
if($LASTEXITCODE){throw 'WebView2 host compilation failed'}
jpackage --temp "$stage-work" --verbose --type msi --name Guiyu --vendor Guiyu --app-version $installerVersion --input $stage --main-jar Guiyu.jar --main-class Server --runtime-image portable/runtime --win-per-user-install --win-menu --win-shortcut --win-upgrade-uuid 275a59e4-ce02-4a9e-9831-6ffd2c26ba51 --icon $icon --java-options "--enable-native-access=ALL-UNNAMED" --dest "$stage-out"
if($LASTEXITCODE){
 if(!$AllowOfflineLink -or !(Test-Path "$stage-work/wixobj/main.wixobj")){throw 'MSI packaging failed'}
 Write-Warning 'Offline WiX link without ICE checks. Verify with msiexec /a and run regression tests.'
 $work="$stage-work"
 New-Item -ItemType Directory -Force "$stage-out" | Out-Null
 Push-Location "$work/image/Guiyu"
 try {
  light.exe -nologo -spdb -sval -ext WixUtilExtension -out "$stage-out/Guiyu-$installerVersion.msi" -b "$work/config" -loc "$work/config/MsiInstallerStrings_zh_CN.wxl" -cultures:zh-cn "$work/wixobj/main.wixobj" "$work/wixobj/bundle.wixobj" "$work/wixobj/ui.wixobj" "$work/wixobj/os-condition.wixobj"
  if($LASTEXITCODE){throw 'Offline link failed'}
 }finally{Pop-Location}
}
Copy-Item "$stage-out/Guiyu-$installerVersion.msi" "Guiyu-$version-x64.msi" -Force
