@echo off
rem =====================================================================
rem  Ivalis - export anonymise de Firestore (LECTURE SEULE)
rem  Double-clic : demande le projet, puis exporte tout.
rem  En ligne de commande, les options passent a l'outil, par exemple :
rem    lancer-export.bat --projet mon-projet --limite 20
rem  Voir README.md.
rem =====================================================================
setlocal
chcp 65001 >nul
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js est introuvable. Installez Node.js LTS depuis https://nodejs.org puis relancez.
  pause
  exit /b 1
)

if not exist "node_modules\firebase-admin" (
  echo Installation des dependances, une seule fois...
  call npm ci --no-audit --no-fund
  if errorlevel 1 (
    echo L'installation des dependances a echoue.
    pause
    exit /b 1
  )
)

node exporter.mjs %*
set CODE=%ERRORLEVEL%
echo.
if "%CODE%"=="0" (
  echo Export termine. Les fichiers sont dans le dossier exports\ - ne les publiez pas sur GitHub.
) else (
  echo L'export a echoue - voir le message ci-dessus et la section Depannage de README.md.
)
pause
exit /b %CODE%
