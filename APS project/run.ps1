$ErrorActionPreference = "Stop"

if (-not (Test-Path out)) {
    New-Item -ItemType Directory -Path out | Out-Null
}

javac -d out src\*.java
if ($LASTEXITCODE -ne 0) {
    Write-Error "Compilation failed. Ensure JDK is installed and JAVA_HOME is set."
    exit 1
}

java -cp out Main



