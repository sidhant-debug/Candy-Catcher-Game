@echo off
echo ===================================================
echo   Compiling Candy Catcher Standalone Executable...
echo ===================================================
echo.

set CSC_PATH=C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe

if not exist "%CSC_PATH%" (
    echo [ERROR] C# Compiler not found at:
    echo "%CSC_PATH%"
    echo Please make sure Microsoft .NET Framework 4.0 or higher is installed.
    pause
    exit /b 1
)

echo Compiling Launcher.cs and embedding main.py...
"%CSC_PATH%" /target:winexe /reference:System.Windows.Forms.dll /resource:main.py /out:CandyCatcher.exe Launcher.cs

if %ERRORLEVEL% equ 0 (
    echo.
    echo ===================================================
    echo   SUCCESS! Standalone CandyCatcher.exe built.
    echo ===================================================
    echo.
) else (
    echo.
    echo [ERROR] Compilation failed.
    pause
    exit /b 1
)
