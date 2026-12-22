$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
New-Item -ItemType Directory -Force portable/lib | Out-Null
function Get-PigeonDependency($name,$path,$sha) {
 $file="portable/lib/$name"
 if(!(Test-Path $file)){
  curl.exe --fail --location --retry 2 "https://repo.maven.apache.org/maven2/$path" -o "$file.part"
  if($LASTEXITCODE -or (Get-FileHash "$file.part").Hash -ne $sha){throw "Download failed verification: $name"}
  Move-Item -LiteralPath "$file.part" -Destination $file
 }
 if((Get-FileHash $file).Hash -ne $sha){throw "Unexpected SHA-256: $name"}
}
Get-PigeonDependency 'gson-2.12.1.jar' 'com/google/code/gson/gson/2.12.1/gson-2.12.1.jar' 'EBEE13D5FB7477CD7F1CC010E0C356DF8CA80709715248DA97F79E35CCB4FBEC'
Get-PigeonDependency 'sqlite-jdbc.jar' 'org/xerial/sqlite-jdbc/3.50.3.0/sqlite-jdbc-3.50.3.0.jar' 'A3F53A2AA15AE9425A9E793BBE9C8E5288FEBEB4B65EF5C1A4E80D4C2045CF08'
Copy-Item dist,licenses,README.md,LICENSE,THIRD_PARTY.md,index.html -Destination portable -Recurse -Force
javac -encoding UTF-8 -cp "portable/lib/*" -d portable Server.java ArchiveRules.java Restore.java Protection.java Photos.java
if($LASTEXITCODE){throw 'Compilation failed'}
if(!(Test-Path portable/runtime)){
 jlink --add-modules java.sql,jdk.httpserver,jdk.unsupported,jdk.charsets --strip-debug --no-header-files --no-man-pages --output portable/runtime
 if($LASTEXITCODE){throw 'Runtime build failed'}
}
