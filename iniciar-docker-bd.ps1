param(
    [ValidateRange(1024, 65535)][int]$PuertoClinico = 5100,
    [ValidateRange(1024, 65535)][int]$PuertoContable = 5150,
    [switch]$ImportarBasesActuales,
    [string]$PostgresBin = 'C:/Program Files/PostgreSQL/17/bin',
    [switch]$SoloBaseDatos
)
$ErrorActionPreference = 'Stop'
if ($PuertoClinico -eq $PuertoContable) { throw 'Los puertos deben ser diferentes.' }
$dockerExe = (Get-Command docker -ErrorAction Stop).Source
& $dockerExe info --format '{{.ServerVersion}}'
if ($LASTEXITCODE -ne 0) { throw 'Abre Docker Desktop y espera a que inicie el motor Linux.' }

$directorioLocal = Join-Path $PSScriptRoot '.docker-local'
$archivoEntorno = Join-Path $directorioLocal 'postgres.env'
New-Item -ItemType Directory -Path $directorioLocal -Force | Out-Null
if (-not (Test-Path -LiteralPath $archivoEntorno)) {
    $volumenExistente = & $dockerExe volume ls --quiet --filter 'name=^hme-local-db_postgres-data$'
    if ($LASTEXITCODE -ne 0) { throw 'No se pudieron comprobar los volumenes de Docker.' }
    if ($volumenExistente) { throw 'Ya existe el volumen de PostgreSQL. Recupera .docker-local/postgres.env antes de continuar; no se regeneraran sus contrasenas.' }
    # Credentials remain local and survive subsequent starts with the same volume.
    $credenciales = foreach ($nombre in @('HME_POSTGRES_PASSWORD', 'HME_CLINICO_PASSWORD', 'HME_CONTABLE_PASSWORD')) {
        $bytes = New-Object byte[] 32
        $generador = [System.Security.Cryptography.RandomNumberGenerator]::Create()
        try { $generador.GetBytes($bytes) } finally { $generador.Dispose() }
        $nombre + '=' + [Convert]::ToBase64String($bytes)
    }
    [System.IO.File]::WriteAllLines($archivoEntorno, $credenciales)
}
$env:CLINICO_DOCKER_PORT = [string]$PuertoClinico
$env:CONTABLE_DOCKER_PORT = [string]$PuertoContable
$compose = @('compose', '--project-name', 'hme-local-db', '--env-file', $archivoEntorno,
    '-f', (Join-Path $PSScriptRoot 'compose.local.yaml'),
    '-f', (Join-Path $PSScriptRoot 'compose.postgres.yaml'))
function Invoke-Compose {
    param([string[]]$Argumentos)
    & $dockerExe @compose @Argumentos
    if ($LASTEXITCODE -ne 0) { throw ('Fallo Docker Compose: ' + ($Argumentos -join ' ')) }
}
function Read-DatabaseEnv {
    param([string]$Ruta)
    $valores = @{}
    foreach ($linea in [System.IO.File]::ReadAllLines($Ruta)) {
        if ($linea -match '^\s*(DB_[A-Z_]+)\s*=\s*(.*?)\s*$') {
            $valor = $Matches[2]
            if ($valor.Length -ge 2 -and (($valor.StartsWith('"') -and $valor.EndsWith('"')) -or ($valor.StartsWith("'") -and $valor.EndsWith("'")))) {
                $valor = $valor.Substring(1, $valor.Length - 2)
            }
            $valores[$Matches[1]] = $valor
        }
    }
    if ($valores['DB_CONNECTION'] -ne 'pgsql') { throw 'La importacion solo admite bases PostgreSQL.' }
    if ($valores['DB_URL']) { throw 'La importacion requiere configurar DB_HOST, DB_PORT, DB_DATABASE, DB_USERNAME y DB_PASSWORD sin DB_URL.' }
    foreach ($campo in @('DB_HOST', 'DB_PORT', 'DB_DATABASE', 'DB_USERNAME', 'DB_PASSWORD')) {
        if (-not $valores.ContainsKey($campo)) { throw "Falta $campo en el entorno de origen." }
    }
    return $valores
}
Invoke-Compose -Argumentos @('config', '--quiet')
if ($ImportarBasesActuales) {
    $pgDump = Join-Path $PostgresBin 'pg_dump.exe'
    if (-not (Test-Path -LiteralPath $pgDump)) { throw 'No se encontro pg_dump. Indica -PostgresBin con la carpeta de PostgreSQL 17.' }
}
Invoke-Compose -Argumentos @('up', '-d', '--wait', '--wait-timeout', '180', 'postgres')
if ($ImportarBasesActuales) {
    # Refuse restoration while applications are active or destination tables exist.
    $apisActivas = & $dockerExe @compose ps --status running --services api-clinica api-contable
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo comprobar el estado de las API.' }
    if ($apisActivas) { throw 'Deten las API del proyecto hme-local-db antes de importar.' }
    $bases = @(
        @{ Nombre = 'sys_clinico_hme'; Rol = 'hme_clinico'; Entorno = '../../SISTEMA CLINICO/BACK-SYS-CLINICO-HME/.env' },
        @{ Nombre = 'sys_conta_hme'; Rol = 'hme_contable'; Entorno = '../BACK-SYS-CONTA-HME/.env' }
    )
    foreach ($base in $bases) {
        $tablas = & $dockerExe @compose exec -T postgres psql -U hme_admin -d $base.Nombre -tAc "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind IN ('r','p','v','m','S','f') AND n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%';"
        if ($LASTEXITCODE -ne 0 -or [int]($tablas.Trim()) -ne 0) { throw ('La base destino no esta vacia: ' + $base.Nombre + '. No se sobrescribira.') }
    }
    foreach ($base in $bases) {
        $origen = Read-DatabaseEnv (Join-Path $PSScriptRoot $base.Entorno)
        $archivoDump = Join-Path $directorioLocal ($base.Nombre + '-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.dump')
        $passwordAnterior = $env:PGPASSWORD
        $timeoutAnterior = $env:PGCONNECT_TIMEOUT
        try {
            $env:PGPASSWORD = $origen['DB_PASSWORD']
            $env:PGCONNECT_TIMEOUT = '10'
            & $pgDump --host $origen['DB_HOST'] --port $origen['DB_PORT'] --username $origen['DB_USERNAME'] --dbname $origen['DB_DATABASE'] --no-password --format=custom --no-owner --no-acl --file $archivoDump
            if ($LASTEXITCODE -ne 0) { throw ('No se pudo copiar la base de origen: ' + $base.Nombre) }
        } finally {
            $env:PGPASSWORD = $passwordAnterior
            $env:PGCONNECT_TIMEOUT = $timeoutAnterior
        }
        $contenedor = & $dockerExe @compose ps -q postgres
        if ($LASTEXITCODE -ne 0 -or -not $contenedor) { throw 'No se encontro PostgreSQL en Docker.' }
        & $dockerExe cp $archivoDump "${contenedor}:/tmp/hme-import.dump"
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo copiar el respaldo al contenedor.' }
        try {
            Invoke-Compose -Argumentos @('exec', '-T', 'postgres', 'pg_restore', '-U', 'hme_admin', '--role', $base.Rol, '--dbname', $base.Nombre, '--no-owner', '--no-acl', '--single-transaction', '--exit-on-error', '/tmp/hme-import.dump')
        } finally {
            & $dockerExe @compose exec -T postgres rm -f /tmp/hme-import.dump
        }
        Write-Host ('Copia restaurada: ' + $base.Nombre)
    }
}
if (-not $SoloBaseDatos) {
    Invoke-Compose -Argumentos @('--parallel', '1', 'build')
    Invoke-Compose -Argumentos @('up', '-d', '--wait', '--wait-timeout', '180')
    Write-Host "Clinico: http://localhost:$PuertoClinico"
    Write-Host "Contable: http://localhost:$PuertoContable"
}
Write-Host 'PostgreSQL en Docker: proyecto hme-local-db, volumen postgres-data. Las bases de Windows se conservan.'
