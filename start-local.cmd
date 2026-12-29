@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
set "GIKAI_DATA=%~dp0local-data"
set "PHP_BIN=php.exe"
if exist "C:\PHP\php.exe" set "PHP_BIN=C:\PHP\php.exe"
if exist "%~dp0php\php.exe" set "PHP_BIN=%~dp0php\php.exe"
echo GikaiNote 0.1.0 - local trial
"%PHP_BIN%" -v >nul 2>&1
if errorlevel 1 (
 echo PHP 8.3 以上が見つかりません。README.md の「Windowsで試す」を参照してください。
 goto failed
)
"%PHP_BIN%" bin\check.php --local
if errorlevel 1 goto failed
if not exist "%GIKAI_DATA%\gikai.sqlite3" (
 "%PHP_BIN%" bin\setup.php
 if errorlevel 1 goto failed
 echo 初回パスワードを控えてからキーを押してください。
 pause >nul
 cls
)
echo 試行専用。架空の情報を入力してください。閉じるとサーバーが停止します。
echo http://127.0.0.1:8765/
start "" "http://127.0.0.1:8765/"
"%PHP_BIN%" -S 127.0.0.1:8765 -t public
if errorlevel 1 goto failed
exit /b 0
:failed
echo 起動できませんでした。上記の表示をご確認ください。
pause
exit /b 1
