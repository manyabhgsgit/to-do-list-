@echo off
setlocal enabledelayedexpansion

echo [Step] Ensuring output directory exists
if not exist out (
  mkdir out
)

echo [Step] Compiling Java sources...
javac -version
javac -d out src\*.java
if errorlevel 1 (
  echo.
  echo [Error] Compilation failed. Ensure JDK is installed and JAVA_HOME is set.
  echo Tips: run "java -version" and "javac -version" and ensure they show versions.
  echo.
  pause
  exit /b 1
)

echo [Step] Starting server...
java -version
java -cp out Main
if errorlevel 1 (
  echo.
  echo [Error] The server failed to start.
  echo If it says the port is in use, change the port in src\Main.java and re-run.
  echo.
  pause
  exit /b 1
)

echo.
echo [Info] Server exited.
pause



