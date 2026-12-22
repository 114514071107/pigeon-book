$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$tools="sdk/android-15"
$jar="sdk/android-35/android.jar"
function Assert-Build {if($LASTEXITCODE){throw 'Android build failed'}}
foreach($d in 'assets','classes','out','dex'){New-Item -ItemType Directory -Force "android/$d" | Out-Null}
Copy-Item LICENSE,THIRD_PARTY.md,index.html,dist/app.js,dist/app.css -Destination android/assets -Force
Copy-Item licenses -Destination android/assets -Recurse -Force
& "$tools/aapt2.exe" compile --dir android/res -o android/out/res.zip
Assert-Build
& "$tools/aapt2.exe" link -I $jar --manifest android/AndroidManifest.xml -A android/assets -o android/out/base.apk android/out/res.zip
Assert-Build
javac --release 11 -encoding UTF-8 -cp $jar -d android/classes android/MainActivity.java ArchiveRules.java Restore.java Protection.java Photos.java
Assert-Build
jar cf android/out/classes.jar -C android/classes .
java -cp "$tools/lib/d8.jar" com.android.tools.r8.D8 --lib $jar --min-api 26 --output android/dex android/out/classes.jar
Assert-Build
jar uf android/out/base.apk -C android/dex classes.dex
Assert-Build
& "$tools/zipalign.exe" -f 4 android/out/base.apk android/out/aligned.apk
Assert-Build
New-Item -ItemType Directory -Force keys | Out-Null
if(!(Test-Path keys/guiyu.p12)){
 $env:GUIYU_PASS=[guid]::NewGuid().ToString("N")
 $env:GUIYU_PASS | Set-Content -Encoding ascii keys/password.txt
 keytool -genkeypair -keystore keys/guiyu.p12 -alias guiyu -storepass:env GUIYU_PASS -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Guiyu"
 Assert-Build
}
java -jar "$tools/lib/apksigner.jar" sign --ks keys/guiyu.p12 --ks-pass file:keys/password.txt --out Guiyu.apk android/out/aligned.apk
Assert-Build
java -jar "$tools/lib/apksigner.jar" verify --verbose Guiyu.apk
Assert-Build
