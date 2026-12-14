param(
    [string]$DirectorioSalida = (Join-Path $env:USERPROFILE 'Documents/HME-SERVIDORES'),
    [string]$PostgresBin = 'C:/Program Files/PostgreSQL/18/bin'
)

$ErrorActionPreference = 'Stop'
$raizProyectos = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$salida = Join-Path $DirectorioSalida ('datos-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $salida | Out-Null
$identidad = [Security.Principal.WindowsIdentity]::GetCurrent().Name
& icacls.exe $salida /inheritance:r /grant:r "${identidad}:(OI)(CI)F" '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'No se pudo proteger el directorio de respaldo.' }
$contenido = Join-Path $salida 'contenido'
New-Item -ItemType Directory -Path $contenido | Out-Null

function Leer-Entorno([string]$Ruta) {
    $valores = @{}
    foreach ($linea in [IO.File]::ReadAllLines($Ruta)) {
        if ($linea -match '^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$') {
            $valor = $Matches[2]
            if ($valor.Length -ge 2 -and (($valor.StartsWith('"') -and $valor.EndsWith('"')) -or ($valor.StartsWith("'") -and $valor.EndsWith("'")))) {
                $valor = $valor.Substring(1, $valor.Length - 2)
            }
            $valores[$Matches[1]] = $valor
        }
    }
    if ($valores['DB_CONNECTION'] -ne 'pgsql' -or $valores['DB_URL']) { throw 'El origen requiere una conexion PostgreSQL por campos DB_* sin DB_URL.' }
    foreach ($campo in 'DB_HOST', 'DB_PORT', 'DB_DATABASE', 'DB_USERNAME', 'DB_PASSWORD', 'APP_KEY') {
        if (-not $valores.ContainsKey($campo)) { throw "Falta $campo en el entorno de origen." }
    }
    if (-not $valores['APP_KEY']) { throw 'Falta APP_KEY: no se generara una clave nueva.' }
    return $valores
}

function Nueva-Clave {
    $bytes = New-Object byte[] 32
    $generador = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $generador.GetBytes($bytes) } finally { $generador.Dispose() }
    return [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
}

function Escribir-Entorno([string]$Origen, [string]$Destino, [hashtable]$Cambios) {
    $lineas = [IO.File]::ReadAllLines($Origen) | Where-Object {
        -not ($_ -match '^\s*([A-Z][A-Z0-9_]*)\s*=' -and $Cambios.ContainsKey($Matches[1]))
    }
    $texto = ($lineas -join "`n") + "`n"
    foreach ($clave in ($Cambios.Keys | Sort-Object)) { $texto += "$clave=$($Cambios[$clave])`n" }
    [IO.File]::WriteAllText($Destino, $texto, (New-Object Text.UTF8Encoding($false)))
}

$clinicoEnv = Join-Path $raizProyectos 'BACK-SYS-CLINICO-HME/.env'
$contableEnv = Join-Path $raizProyectos 'BACK-SYS-CONTA-HME/.env'
$clinico = Leer-Entorno $clinicoEnv
$contable = Leer-Entorno $contableEnv
if ($clinico['USUARIOS_DB_DATABASE'] -ne $contable['DB_DATABASE']) { throw 'La conexion compartida no corresponde a la base contable seleccionada.' }
$claveClinico = Nueva-Clave
$claveContable = Nueva-Clave
$token = $clinico['CLINICO_INTEGRACION_TOKEN']
if (-not $token -or $token -ne $contable['CLINICO_INTEGRACION_TOKEN']) { $token = Nueva-Clave }
$destinos = @(
    @{ Nombre = 'clinico'; Proyecto = 'BACK-SYS-CLINICO-HME'; Entorno = $clinico; Archivo = $clinicoEnv },
    @{ Nombre = 'contable'; Proyecto = 'BACK-SYS-CONTA-HME'; Entorno = $contable; Archivo = $contableEnv }
)
foreach ($base in $destinos) {
    $origen = $base.Entorno
    $archivo = Join-Path $contenido ($base.Nombre + '.dump')
    $passwordAnterior = $env:PGPASSWORD
    $timeoutAnterior = $env:PGCONNECT_TIMEOUT
    try {
        $env:PGPASSWORD = $origen['DB_PASSWORD']
        $env:PGCONNECT_TIMEOUT = '10'
        & (Join-Path $PostgresBin 'pg_dump.exe') --host $origen['DB_HOST'] --port $origen['DB_PORT'] --username $origen['DB_USERNAME'] --dbname $origen['DB_DATABASE'] --no-password --format=custom --no-owner --no-acl --file $archivo
        if ($LASTEXITCODE -ne 0) { throw "Fallo el respaldo de $($base.Nombre)" }
    } finally { $env:PGPASSWORD = $passwordAnterior; $env:PGCONNECT_TIMEOUT = $timeoutAnterior }
    & (Join-Path $PostgresBin 'pg_restore.exe') --list $archivo | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Respaldo no legible: $($base.Nombre)" }
    $almacen = Join-Path $raizProyectos ($base.Proyecto + '/storage')
    & tar.exe -czf (Join-Path $contenido ($base.Nombre + '-storage.tar.gz')) -C $almacen app
    if ($LASTEXITCODE -ne 0) { throw "Fallo el respaldo de archivos de $($base.Nombre)" }
    Write-Output "Respaldo verificado: $($base.Nombre)"
}

Escribir-Entorno $clinicoEnv (Join-Path $contenido 'clinico.env') @{
    APP_ENV = 'production'; APP_DEBUG = 'false'; APP_URL = 'https://192.168.2.118:5000';
    DB_CONNECTION = 'pgsql'; DB_URL = ''; DB_HOST = 'postgres'; DB_PORT = '5432'; DB_DATABASE = 'clinico_hme'; DB_USERNAME = 'hme_clinico'; DB_PASSWORD = $claveClinico;
    USUARIOS_DB_CONNECTION = 'pgsql'; USUARIOS_DB_HOST = 'postgres'; USUARIOS_DB_PORT = '5432'; USUARIOS_DB_DATABASE = 'sys_conta_hme'; USUARIOS_DB_USERNAME = 'hme_contable'; USUARIOS_DB_PASSWORD = $claveContable;
    CONTABLE_API_URL = 'http://api-contable'; CLINICO_INTEGRACION_TOKEN = $token; ESTUDIOS_API_URL = ''; OPENAI_CA_BUNDLE = '';
    CACHE_STORE = 'file'; SESSION_DRIVER = 'file'; QUEUE_CONNECTION = 'sync'; LOG_CHANNEL = 'stderr'; LOG_LEVEL = 'warning'
}
Escribir-Entorno $contableEnv (Join-Path $contenido 'contable.env') @{
    APP_ENV = 'production'; APP_DEBUG = 'false'; APP_URL = 'https://192.168.2.118:5050';
    DB_CONNECTION = 'pgsql'; DB_URL = ''; DB_HOST = 'postgres'; DB_PORT = '5432'; DB_DATABASE = 'sys_conta_hme'; DB_USERNAME = 'hme_contable'; DB_PASSWORD = $claveContable;
    CLINICO_API_URL = 'http://api-clinica'; CLINICO_INTEGRACION_TOKEN = $token;
    CACHE_STORE = 'file'; SESSION_DRIVER = 'file'; QUEUE_CONNECTION = 'sync'; LOG_CHANNEL = 'stderr'; LOG_LEVEL = 'warning'
}

Copy-Item (Join-Path $PSScriptRoot 'Restaurar-CopiaServidor.sh') (Join-Path $contenido 'restaurar.sh')
$huellas = foreach ($archivo in Get-ChildItem -LiteralPath $contenido -File) {
    '{0}  {1}' -f (Get-FileHash -LiteralPath $archivo.FullName -Algorithm SHA256).Hash.ToLowerInvariant(), $archivo.Name
}
[IO.File]::WriteAllText((Join-Path $contenido 'SHA256SUMS'), (($huellas -join "`n") + "`n"), [Text.Encoding]::ASCII)
$paquete = Join-Path $salida 'hme-datos.tar.gz'
& tar.exe -czf $paquete -C $contenido .
if ($LASTEXITCODE -ne 0) { throw 'No se pudo empaquetar el respaldo.' }
$huella = (Get-FileHash -LiteralPath $paquete -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText("$paquete.sha256", "$huella  hme-datos.tar.gz`n", [Text.Encoding]::ASCII)
Write-Output "Paquete privado: $paquete"
Write-Output 'Copia para pruebas de traslado. Las dos bases y los archivos se capturaron por separado; el corte definitivo requiere detener las escrituras y repetir el respaldo.'
