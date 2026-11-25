param(
    [ValidateRange(1024, 65535)][int]$PuertoClinico = 5100,
    [ValidateRange(1024, 65535)][int]$PuertoContable = 5150
)
$ErrorActionPreference = 'Stop'
if ($PuertoClinico -eq $PuertoContable) { throw 'Los puertos deben ser diferentes.' }
$comandoDocker = Get-Command docker -ErrorAction SilentlyContinue
$dockerExe = if ($comandoDocker) { $comandoDocker.Source } else { Join-Path $env:ProgramFiles 'Docker/Docker/resources/bin/docker.exe' }
if (-not (Test-Path -LiteralPath $dockerExe)) { throw 'Instala Docker Desktop y abrelo antes de continuar.' }
& $dockerExe info --format '{{.ServerVersion}}'
if ($LASTEXITCODE -ne 0) { throw 'Docker no esta listo. Abre Docker Desktop y espera a que inicie el motor Linux.' }
$env:CLINICO_DOCKER_PORT = [string]$PuertoClinico
$env:CONTABLE_DOCKER_PORT = [string]$PuertoContable
$composeLocal = Join-Path $PSScriptRoot 'compose.local.yaml'
& $dockerExe compose -f $composeLocal config --quiet
if ($LASTEXITCODE -ne 0) { throw 'La configuracion de Docker no es valida.' }
& $dockerExe compose -f $composeLocal --parallel 1 build
if ($LASTEXITCODE -ne 0) { throw 'No se pudieron construir los contenedores.' }
& $dockerExe compose -f $composeLocal up -d --wait --wait-timeout 180
if ($LASTEXITCODE -ne 0) { throw 'Los contenedores no estan saludables. Revisa docker compose -f compose.local.yaml logs --tail 50.' }
Write-Host "Clinico: http://localhost:$PuertoClinico"
Write-Host "Contable: http://localhost:$PuertoContable"
