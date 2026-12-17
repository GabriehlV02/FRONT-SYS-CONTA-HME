param(
    [string]$DirectorioSalida = (Join-Path $env:USERPROFILE 'Documents/HME-SERVIDORES'),
    [switch]$OmitirCompilacion
)

$ErrorActionPreference = 'Stop'
$frontContable = Split-Path $PSScriptRoot -Parent
$raizProyectos = Split-Path $frontContable -Parent
$marca = Get-Date -Format 'yyyyMMdd-HHmmss'
$salida = Join-Path $DirectorioSalida $marca
$backend = Join-Path $salida 'backend'
$frontend = Join-Path $salida 'frontend'
New-Item -ItemType Directory -Path $backend, $frontend -Force | Out-Null

function Copiar-CodigoBackend([string]$Nombre) {
    $origen = Join-Path $raizProyectos $Nombre
    $destino = Join-Path $backend $Nombre
    $archivos = & git -C $origen ls-files --cached --others --exclude-standard
    if ($LASTEXITCODE -ne 0) { throw "No se pudo enumerar $Nombre" }
    foreach ($archivo in ($archivos | Sort-Object -Unique)) {
        $permitido = $archivo -match '^(app/|config/|routes/|resources/|database/(migrations|seeders)/|bootstrap/[^/]+\.php$|public/(index\.php|\.htaccess)$|artisan$|composer\.(json|lock)$)'
        if (-not $permitido) { continue }
        $fuente = Join-Path $origen $archivo
        if (-not (Test-Path -LiteralPath $fuente -PathType Leaf)) { continue }
        $copia = Join-Path $destino $archivo
        New-Item -ItemType Directory -Path (Split-Path $copia -Parent) -Force | Out-Null
        Copy-Item -LiteralPath $fuente -Destination $copia
    }
    foreach ($requerido in 'artisan', 'composer.json', 'composer.lock', 'public/index.php') {
        if (-not (Test-Path (Join-Path $destino $requerido))) { throw "Falta $Nombre/$requerido" }
    }
}

Copiar-CodigoBackend 'BACK-SYS-CLINICO-HME'
Copiar-CodigoBackend 'BACK-SYS-CONTA-HME'

New-Item -ItemType Directory -Path (Join-Path $backend 'deploy'), (Join-Path $frontend 'deploy') -Force | Out-Null
Copy-Item (Join-Path $frontContable 'compose.backend.yaml') (Join-Path $backend 'compose.yaml')
Copy-Item (Join-Path $frontContable 'compose.frontend.yaml') (Join-Path $frontend 'compose.yaml')
foreach ($archivo in 'Api.Dockerfile', 'Api.Dockerfile.dockerignore', 'php-performance.ini') {
    Copy-Item (Join-Path $PSScriptRoot $archivo) (Join-Path $backend "deploy/$archivo")
}
foreach ($archivo in 'WebStatic.Dockerfile', 'nginx.split.conf', 'static-cache.conf') {
    Copy-Item (Join-Path $PSScriptRoot $archivo) (Join-Path $frontend "deploy/$archivo")
}
foreach ($actualizador in @(
    @{ Archivo = 'Actualizar-Backend.sh'; Carpeta = $backend },
    @{ Archivo = 'Actualizar-Frontend.sh'; Carpeta = $frontend }
)) {
    $texto = [IO.File]::ReadAllText((Join-Path $PSScriptRoot $actualizador.Archivo)).Replace("`r`n", "`n")
    [IO.File]::WriteAllText((Join-Path $actualizador.Carpeta 'actualizar.sh'), $texto, (New-Object Text.UTF8Encoding($false)))
}

foreach ($proyecto in @(
    @{ Nombre = 'FRONT-SYS-CLINICO-HME'; Destino = 'clinico' },
    @{ Nombre = 'FRONT-SYS-CONTA-HME'; Destino = 'contable' }
)) {
    $origen = Join-Path $raizProyectos $proyecto.Nombre
    if (-not $OmitirCompilacion) {
        Push-Location $origen
        $anterior = [Environment]::GetEnvironmentVariable('VITE_API_CONTABLE_URL', 'Process')
        try {
            $env:VITE_API_CONTABLE_URL = '/api-contable'
            & npm.cmd run build
            if ($LASTEXITCODE -ne 0) { throw "Fallo al compilar $($proyecto.Nombre)" }
        } finally {
            [Environment]::SetEnvironmentVariable('VITE_API_CONTABLE_URL', $anterior, 'Process')
            Pop-Location
        }
    }
    $dist = Join-Path $origen 'dist'
    if (-not (Test-Path (Join-Path $dist 'index.html'))) { throw "Falta dist en $origen" }
    $destino = Join-Path $frontend $proyecto.Destino
    New-Item -ItemType Directory -Path $destino -Force | Out-Null
    foreach ($elemento in Get-ChildItem -LiteralPath $dist -Force) {
        if ($elemento.Name -in @('estudios-demo', '.env', '.env.local')) { continue }
        Copy-Item -LiteralPath $elemento.FullName -Destination $destino -Recurse
    }
}

foreach ($tipo in 'backend', 'frontend') {
    $paquete = Join-Path $salida "hme-$tipo.tar.gz"
    & tar.exe -czf $paquete -C (Join-Path $salida $tipo) .
    if ($LASTEXITCODE -ne 0) { throw "No se pudo empaquetar $tipo" }
    $entradas = & tar.exe -tzf $paquete
    if ($LASTEXITCODE -ne 0) { throw "No se pudo verificar $tipo" }
    if ($entradas -match '(^|/)(\.env[^/]*|\.git|vendor|node_modules|storage|estudios-demo)(/|$)') {
        throw "El paquete $tipo contiene archivos excluidos"
    }
    $huella = (Get-FileHash -LiteralPath $paquete -Algorithm SHA256).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText("$paquete.sha256", "$huella  hme-$tipo.tar.gz`n", [Text.Encoding]::ASCII)
    Write-Output "Paquete: $paquete"
    Write-Output "SHA256: $huella"
}
