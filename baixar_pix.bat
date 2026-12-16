@echo off
chcp 65001 >nul
setlocal

if exist "%~dp0index.js" (
    set "PROJECT_DIR=%~dp0"
) else (
    set "PROJECT_DIR=C:\Users\joao_prates\.gemini\antigravity\scratch\whatsapp-group-media-downloader"
)

if not exist "%PROJECT_DIR%\index.js" (
    echo [ERRO] Nao foi possivel encontrar o projeto em:
    echo %PROJECT_DIR%
    pause
    exit /b 1
)

cd /d "%PROJECT_DIR%"
set "GRUPO=Pagamento cliente via Pix"

echo ==================================================
echo  Download de Imagens - %GRUPO%
echo ==================================================
echo.
echo  [1] Baixar pelos ultimos N dias (a partir de hoje)
echo  [2] Baixar por periodo especifico (datas)
echo.
set /p "OPCAO=Escolha uma opcao (1 ou 2): "

if "%OPCAO%"=="1" goto POR_DIAS
if "%OPCAO%"=="2" goto POR_DATA

echo.
echo Opcao invalida.
pause
exit /b 1

:POR_DIAS
echo.
set /p "DIAS=Quantos dias para tras? (ex: 7 ou 10): "
if "%DIAS%"=="" (
    echo Quantidade de dias nao informada.
    pause
    exit /b 1
)
echo.
node index.js --group "%GRUPO%" --days %DIAS%
goto FIM

:POR_DATA
echo.
set /p "DATA_INI=Data inicial (AAAA-MM-DD, ex: 2026-12-06): "
set /p "DATA_FIM=Data final   (AAAA-MM-DD, ex: 2026-12-16): "
if "%DATA_INI%"=="" (
    echo Data inicial nao informada.
    pause
    exit /b 1
)
echo.
if "%DATA_FIM%"=="" (
    node index.js --group "%GRUPO%" --from %DATA_INI%
) else (
    node index.js --group "%GRUPO%" --from %DATA_INI% --to %DATA_FIM%
)

:FIM
echo.
pause
