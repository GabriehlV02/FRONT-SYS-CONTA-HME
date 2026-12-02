param(
    [int]$PuertoClinico = 5100,
    [int]$PuertoContable = 5150,
    [int]$PuertoEstudios = 5107,
    [int]$PuertoRRHH = 5164,
    [int]$PuertoPagina = 5180
)
$ErrorActionPreference = 'Stop'
$checksDocker = New-Object 'System.Collections.Generic.List[object]'
$avisosDocker = New-Object 'System.Collections.Generic.List[string]'
function Registrar-Comprobacion {
    param([string]$Nombre, [bool]$Correcto)
    $checksDocker.Add([pscustomobject]@{ nombre = $Nombre; correcto = $Correcto })
    $estadoCheck = if ($Correcto) { 'OK' } else { 'ERROR' }
    Write-Host "$estadoCheck $Nombre"
}
function Leer-JsonHttp {
    param([string]$Url)
    $contenidoHttp = & curl.exe --fail --silent --show-error --max-time 15 $Url
    if ($LASTEXITCODE -ne 0) { throw "No responde $Url" }
    return ($contenidoHttp -join "`n") | ConvertFrom-Json
}
$frontendsDocker = @(
    @{ Nombre = 'Clinico'; Ruta = '../../SISTEMA CLINICO/FRONT-SYS-CLINICO-HME'; Puerto = $PuertoClinico; Config = 'vite.config.ts' },
    @{ Nombre = 'Contable'; Ruta = '.'; Puerto = $PuertoContable; Config = 'vite.config.ts' },
    @{ Nombre = 'Estudios'; Ruta = '../../SISTEMA PAGE Y PACIENTES/FRONT-SYS-ESTUDIOS-HME'; Puerto = $PuertoEstudios; Config = 'vite.config.ts' },
    @{ Nombre = 'RRHH'; Ruta = '../../SISTEMA DE RECURSOS HUMANOS/FRONT-SYS-RRHH-HME'; Puerto = $PuertoRRHH; Config = 'vite.config.js' },
    @{ Nombre = 'Pagina hospital'; Ruta = '../../SISTEMA PAGE Y PACIENTES/HospitalPage'; Puerto = $PuertoPagina; Config = 'vite.config.js' }
)
foreach ($frontendDocker in $frontendsDocker) {
    try {
        $raizFrontend = (Resolve-Path (Join-Path $PSScriptRoot $frontendDocker.Ruta)).Path
        $fuenteLocal = & node (Join-Path $PSScriptRoot 'deploy/source-fingerprint.mjs') --root $raizFrontend --config $frontendDocker.Config
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo calcular la firma local' }
        $localFrontend = ($fuenteLocal -join "`n") | ConvertFrom-Json
        $remotoFrontend = Leer-JsonHttp "http://127.0.0.1:$($frontendDocker.Puerto)/build-info.json"
        Registrar-Comprobacion "$($frontendDocker.Nombre): compilacion coincide con los archivos fuente" ($localFrontend.sourceSha256 -eq $remotoFrontend.sourceSha256)
        & curl.exe --fail --silent --show-error --max-time 15 --output NUL "http://127.0.0.1:$($frontendDocker.Puerto)/health"
        Registrar-Comprobacion "$($frontendDocker.Nombre): API y proxy" ($LASTEXITCODE -eq 0)
    } catch {
        Registrar-Comprobacion "$($frontendDocker.Nombre): $($_.Exception.Message)" $false
    }
}
$backendsDocker = @(
    @{ Servicio = 'api-clinica'; Ruta = '../../SISTEMA CLINICO/BACK-SYS-CLINICO-HME' },
    @{ Servicio = 'api-contable'; Ruta = '../BACK-SYS-CONTA-HME' },
    @{ Servicio = 'api-estudios'; Ruta = '../../SISTEMA PAGE Y PACIENTES/BACK-SYS-ESTUDIOS-HME' }
)
foreach ($backendDocker in $backendsDocker) {
    try {
        $raizBackend = (Resolve-Path (Join-Path $PSScriptRoot $backendDocker.Ruta)).Path
        $firmaBackend = & php (Join-Path $PSScriptRoot 'deploy/source-fingerprint.php') $raizBackend
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo calcular la firma local' }
        $localBackend = ($firmaBackend -join "`n") | ConvertFrom-Json
        $contenedorBackend = "hme-local-db-$($backendDocker.Servicio)-1"
        $firmaContenedor = Get-Content -Raw (Join-Path $PSScriptRoot 'deploy/source-fingerprint.php') | & docker exec -i $contenedorBackend php
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo leer el codigo del contenedor' }
        $remotoBackend = ($firmaContenedor -join "`n") | ConvertFrom-Json
        Registrar-Comprobacion "$($backendDocker.Servicio): codigo ejecutado coincide con la fuente" ($localBackend.sourceSha256 -eq $remotoBackend.sourceSha256)
        $resultadoConexiones = Get-Content -Raw (Join-Path $PSScriptRoot 'deploy/check-connections.php') | & docker exec -i $contenedorBackend php
        $conexionesBackend = ($resultadoConexiones -join "`n") | ConvertFrom-Json
        foreach ($conexionBackend in $conexionesBackend.checks) {
            Registrar-Comprobacion "$($backendDocker.Servicio): $($conexionBackend.name)" ([bool]$conexionBackend.ok)
        }
        foreach ($avisoConexion in $conexionesBackend.warnings) { $avisosDocker.Add([string]$avisoConexion) }
        $migracionesBackend = & docker exec $contenedorBackend php artisan migrate:status --no-interaction
        Registrar-Comprobacion "$($backendDocker.Servicio): sin migraciones pendientes" ($LASTEXITCODE -eq 0 -and -not ($migracionesBackend | Select-String 'Pending'))
    } catch {
        Registrar-Comprobacion "$($backendDocker.Servicio): $($_.Exception.Message)" $false
    }
}
try {
    $raizRrhh = (Resolve-Path (Join-Path $PSScriptRoot '../../SISTEMA DE RECURSOS HUMANOS/BACK-SYS-RRHH-HME')).Path
    $localRrhhJson = & node (Join-Path $PSScriptRoot 'deploy/source-fingerprint.mjs') --root $raizRrhh --mode backend-node
    $localRrhh = ($localRrhhJson -join "`n") | ConvertFrom-Json
    $remotoRrhhJson = Get-Content -Raw (Join-Path $PSScriptRoot 'deploy/source-fingerprint.mjs') | & docker exec -i -e HME_FINGERPRINT_MODE=backend-node hme-local-db-api-rrhh-1 node --input-type=module
    $remotoRrhh = ($remotoRrhhJson -join "`n") | ConvertFrom-Json
    Registrar-Comprobacion 'api-rrhh: codigo ejecutado coincide con la fuente' ($localRrhh.sourceSha256 -eq $remotoRrhh.sourceSha256)
    $codigoRrhh = "import {pool} from './database.mjs'; await pool.query('select 1'); console.log('OK'); await pool.end();"
    $resultadoRrhh = $codigoRrhh | & docker exec -i hme-local-db-api-rrhh-1 node --input-type=module
    Registrar-Comprobacion 'api-rrhh: PostgreSQL' ($LASTEXITCODE -eq 0 -and $resultadoRrhh -contains 'OK')
} catch { Registrar-Comprobacion "api-rrhh: $($_.Exception.Message)" $false }
try {
    $null = Leer-JsonHttp "http://127.0.0.1:$PuertoPagina/api/rrhh/public/convocatorias"
    Registrar-Comprobacion 'Pagina hospital -> RRHH: convocatorias' $true
} catch { Registrar-Comprobacion 'Pagina hospital -> RRHH: convocatorias' $false }
try {
    $agendaWeb = Leer-JsonHttp "http://127.0.0.1:$PuertoPagina/api/public/citas/configuracion"
    if (-not $agendaWeb.especialidades.Count) { $avisosDocker.Add('Agenda web sin especialidades y horarios disponibles.') }
} catch { $avisosDocker.Add('La agenda publica de la web no tiene su API implementada o disponible; el formulario utiliza su aviso de indisponibilidad.') }
$fuenteAccesoRrhh = [System.IO.File]::ReadAllText((Join-Path $PSScriptRoot '../../SISTEMA DE RECURSOS HUMANOS/FRONT-SYS-RRHH-HME/src/App.jsx'))
if ($fuenteAccesoRrhh.Contains('pendiente de integraci')) {
    $avisosDocker.Add('RRHH conserva su acceso de demostracion: la autenticacion institucional sigue pendiente de integracion.')
}
$reporteDocker = [pscustomobject]@{ fechaUtc = [DateTime]::UtcNow.ToString('o'); comprobaciones = $checksDocker.ToArray(); avisos = $avisosDocker.ToArray() }
$directorioReporte = Join-Path $PSScriptRoot '.docker-local'
New-Item -ItemType Directory -Path $directorioReporte -Force | Out-Null
$reporteDocker | ConvertTo-Json -Depth 6 | Set-Content -Encoding UTF8 (Join-Path $directorioReporte 'verificacion-docker.json')
foreach ($avisoDocker in $avisosDocker) { Write-Warning $avisoDocker }
$fallosDocker = @($checksDocker | Where-Object { -not $_.correcto })
if ($fallosDocker.Count -gt 0) { throw "$($fallosDocker.Count) comprobaciones fallaron. Revisa .docker-local/verificacion-docker.json y reconstruye con iniciar-docker-bd.ps1." }
Write-Host "Verificacion completa: $($checksDocker.Count) comprobaciones correctas; $($avisosDocker.Count) avisos."
