param([switch]$Configurar, [switch]$SoloCompilar, [switch]$PrepararLocal, [switch]$ProbarCaptura, [switch]$CapturarMuestras, [switch]$CompararMuestras, [string]$DirectorioMuestras, [ValidateSet('A', 'B')][string]$RepetirGrupo)
$ErrorActionPreference = 'Stop'
if ($RepetirGrupo -and -not $CapturarMuestras) { throw 'Usa -RepetirGrupo junto con -CapturarMuestras.' }
$raizBiometria = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$localBiometria = Join-Path $raizBiometria '.docker-local/biometria'
New-Item -ItemType Directory -Path $localBiometria -Force | Out-Null
if ($ProbarCaptura -or $CapturarMuestras -or $CompararMuestras) {
    $configuracionPrueba = Join-Path $localBiometria 'config.json'
    if (-not (Test-Path -LiteralPath $configuracionPrueba)) { throw 'Primero configura el lector en esta PC.' }
    $compiladorPrueba = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    $ejecutablePrueba = Join-Path $env:TEMP ('HmeBiometriaCaptura-' + [Guid]::NewGuid().ToString('N') + '.exe')
    try {
        & $compiladorPrueba /nologo /target:exe /platform:x64 /reference:System.Web.Extensions.dll /reference:System.Security.dll /out:$ejecutablePrueba (Join-Path $PSScriptRoot 'HmeBiometria.cs')
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo compilar la prueba de captura.' }
        if ($CompararMuestras) {
            & docker image inspect hme-biometria-evaluacion:local --format '{{.Id}}' | Out-Null
            if ($LASTEXITCODE -ne 0) { throw 'Primero construye el motor con docker build -t hme-biometria-evaluacion:local -f deploy/BiometriaEvaluacion.Dockerfile deploy desde la carpeta del frontend contable.' }
            if (-not $DirectorioMuestras) {
                $DirectorioMuestras = Get-ChildItem -LiteralPath $localBiometria -Directory -Filter 'muestras-*' | Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty FullName
            }
            if (-not $DirectorioMuestras) { throw 'No se encontraron muestras cifradas.' }
            & $ejecutablePrueba --comparar-muestras $DirectorioMuestras
            if ($LASTEXITCODE -ne 0) { throw 'Fallo la evaluacion de las muestras.' }
        } elseif ($CapturarMuestras) {
            $carpetaOriginal = $null
            if ($RepetirGrupo) {
                $carpetaOriginal = $DirectorioMuestras
                if (-not $carpetaOriginal) {
                    $carpetaOriginal = Get-ChildItem -LiteralPath $localBiometria -Directory -Filter 'muestras-*' | Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty FullName
                }
                if (-not $carpetaOriginal) { throw 'No hay capturas anteriores para conservar.' }
                $grupoConservado = if ($RepetirGrupo -eq 'A') { 'B' } else { 'A' }
                foreach ($numeroMuestra in 1..3) {
                    if (-not (Test-Path -LiteralPath (Join-Path $carpetaOriginal "$grupoConservado$numeroMuestra.bir.dpapi"))) { throw 'El grupo que debe conservarse esta incompleto.' }
                }
            }
            $carpetaMuestras = Join-Path $localBiometria ('muestras-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [Guid]::NewGuid().ToString('N'))
            New-Item -ItemType Directory -Path $carpetaMuestras | Out-Null
            $permisosMuestras = Get-Acl -LiteralPath $carpetaMuestras
            $permisosMuestras.SetAccessRuleProtection($true, $false)
            foreach ($sidMuestras in @([Security.Principal.WindowsIdentity]::GetCurrent().User, (New-Object Security.Principal.SecurityIdentifier('S-1-5-18')), (New-Object Security.Principal.SecurityIdentifier('S-1-5-32-544')))) {
                $permisoMuestras = New-Object Security.AccessControl.FileSystemAccessRule($sidMuestras, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow')
                $permisosMuestras.AddAccessRule($permisoMuestras)
            }
            Set-Acl -LiteralPath $carpetaMuestras -AclObject $permisosMuestras
            if ($carpetaOriginal) {
                foreach ($numeroMuestra in 1..3) {
                    Copy-Item -LiteralPath (Join-Path $carpetaOriginal "$grupoConservado$numeroMuestra.bir.dpapi") -Destination $carpetaMuestras
                }
            }
            $gruposMuestra = if ($RepetirGrupo) { @($RepetirGrupo) } else { @('A', 'B') }
            Write-Output "Carpeta privada de esta prueba: $carpetaMuestras"
            foreach ($grupoMuestra in $gruposMuestra) {
                Write-Host $(if ($grupoMuestra -eq 'A') { 'Usa el MISMO dedo para las tres lecturas A.' } else { 'Usa el MISMO dedo para B1, B2 y B3, distinto del dedo del grupo A.' })
                foreach ($numeroMuestra in 1..3) {
                    Read-Host "Retira el dedo. Pulsa Enter para capturar $grupoMuestra$numeroMuestra" | Out-Null
                    $rutaMuestra = Join-Path $carpetaMuestras "$grupoMuestra$numeroMuestra.bir.dpapi"
                    & $ejecutablePrueba --guardar-muestra $configuracionPrueba $rutaMuestra
                    if ($LASTEXITCODE -ne 0) { throw 'Captura interrumpida. Las muestras previas siguen cifradas en la carpeta indicada.' }
                }
            }
            Write-Output "Muestras protegidas: $carpetaMuestras"
        } else {
            & $ejecutablePrueba --probar-captura $configuracionPrueba
            if ($LASTEXITCODE -ne 0) { throw 'La prueba no confirmo captura RAW. Conserva el mensaje anterior para revisar compatibilidad.' }
        }
    } finally {
        if (Test-Path -LiteralPath $ejecutablePrueba) { Remove-Item -LiteralPath $ejecutablePrueba -Force }
    }
    exit
}
if ($Configurar -or $PrepararLocal) {
$seguridadBiometria = Get-Acl -LiteralPath $localBiometria
if (-not $seguridadBiometria.AreAccessRulesProtected) {
    $seguridadBiometria.SetAccessRuleProtection($true, $false)
    foreach ($sidBiometria in @([Security.Principal.WindowsIdentity]::GetCurrent().User, (New-Object Security.Principal.SecurityIdentifier('S-1-5-18')), (New-Object Security.Principal.SecurityIdentifier('S-1-5-32-544')))) {
        $reglaBiometria = New-Object Security.AccessControl.FileSystemAccessRule($sidBiometria, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow')
        $seguridadBiometria.AddAccessRule($reglaBiometria)
    }
    try {
        Set-Acl -LiteralPath $localBiometria -AclObject $seguridadBiometria
    }
    catch [System.Security.AccessControl.PrivilegeNotHeldException] {
        Write-Warning 'Se conserva la ACL privada heredada de la carpeta local del usuario.'
    }
}
}
$ejecutableBiometria = Join-Path $localBiometria 'HmeBiometriaServicio.exe'
Get-Process -Name HmeBiometriaServicio -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $ejecutableBiometria } | Stop-Process -Force
$compiladorBiometria = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
& $compiladorBiometria /nologo /target:winexe /platform:x64 /reference:System.Web.Extensions.dll /reference:System.Security.dll /out:$ejecutableBiometria (Join-Path $PSScriptRoot 'HmeBiometria.cs')
if ($LASTEXITCODE -ne 0) { throw 'No se pudo compilar el servicio biométrico.' }
if ($SoloCompilar) { Write-Output 'Servicio biométrico compilado.'; exit }
$configuracionBiometria = Join-Path $localBiometria 'config.json'
$databaseBiometria = 'a1b8d9c3-54ac-4e31-8d14-24b0acde6159'
if (-not (Test-Path -LiteralPath $configuracionBiometria)) {
    Add-Type -AssemblyName System.Security
    $claveBiometria = New-Object byte[] 32
    $generadorBiometria = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $generadorBiometria.GetBytes($claveBiometria) } finally { $generadorBiometria.Dispose() }
    $alcanceBiometria = [Security.Cryptography.DataProtectionScope]::CurrentUser
    try {
        $protegidaBiometria = [Security.Cryptography.ProtectedData]::Protect($claveBiometria, $null, $alcanceBiometria)
    }
    catch [Security.Cryptography.CryptographicException] {
        $alcanceBiometria = [Security.Cryptography.DataProtectionScope]::LocalMachine
        $protegidaBiometria = [Security.Cryptography.ProtectedData]::Protect($claveBiometria, $null, $alcanceBiometria)
    }
    $datosBiometria = @{ clave = [Convert]::ToBase64String($protegidaBiometria); proteccion = $alcanceBiometria.ToString(); estacion = 'hme-local'; database = $databaseBiometria }
    [IO.File]::WriteAllText($configuracionBiometria, ($datosBiometria | ConvertTo-Json), (New-Object Text.UTF8Encoding($false)))
    $variablesBiometria = @()
    $variablesBiometria += 'HME_BIOMETRIA_CLAVE=' + [Convert]::ToBase64String($claveBiometria)
    $variablesBiometria += 'HME_BIOMETRIA_ESTACION=hme-local'
    [IO.File]::WriteAllLines((Join-Path $localBiometria 'servicio.env'), $variablesBiometria, (New-Object Text.UTF8Encoding($false)))
}
if ($PrepararLocal) { Write-Output 'Configuración local preparada. Falta habilitar el lector como administrador.'; exit }
if ($Configurar) {
    $pnputilBiometria = Join-Path $env:WINDIR 'System32/pnputil.exe'
    $dispositivosBiometria = & $pnputilBiometria /enum-devices /class Biometric /connected
    if ($LASTEXITCODE -ne 0) { throw 'Windows no pudo enumerar los dispositivos biométricos conectados.' }
    $idsBiometria = @($dispositivosBiometria | ForEach-Object {
        if ($_ -match '^\s*(?:Instance ID|Id\. de instancia)\s*:\s*(.+?)\s*$') { $matches[1] }
    } | Where-Object { $_ })
    $lectorBiometria = $null
    foreach ($idBiometria in $idsBiometria) {
        $configuracionesCandidatas = 'HKLM:\SYSTEM\CurrentControlSet\Enum\' + $idBiometria + '\Device Parameters\WinBio\Configurations'
        if (-not (Test-Path -LiteralPath $configuracionesCandidatas)) { continue }
        $configuracionPredeterminada = Get-ItemProperty -LiteralPath $configuracionesCandidatas
        if (-not $configuracionPredeterminada.DefaultConfiguration) { continue }
        $configuracionActiva = Join-Path $configuracionesCandidatas ([string]$configuracionPredeterminada.DefaultConfiguration)
        if (-not (Test-Path -LiteralPath $configuracionActiva)) { continue }
        $adaptadorBiometria = Get-ItemProperty -LiteralPath $configuracionActiva
        if ($adaptadorBiometria.SensorMode -eq 1 -and $adaptadorBiometria.SensorAdapterBinary -and $adaptadorBiometria.EngineAdapterBinary -and $adaptadorBiometria.StorageAdapterBinary) {
            $lectorBiometria = [pscustomobject]@{ InstanceId = $idBiometria; Configuraciones = $configuracionesCandidatas; Origen = $adaptadorBiometria }
            break
        }
    }
    if (-not $lectorBiometria) { throw 'No hay un lector conectado con adaptadores WinBio compatibles. Instala el controlador oficial del lector y habilita Windows Hello.' }
    $configuracionesBiometria = $lectorBiometria.Configuraciones
    $origenBiometria = $lectorBiometria.Origen
    if ($origenBiometria.SensorMode -ne 1) { throw 'El lector no está en modo de captura compatible.' }
    $databaseBiometria = 'a1b8d9c3-54ac-4e31-8d14-24b0acde6159'
    $bdOriginalBiometria = Get-ItemProperty -LiteralPath ('HKLM:\SYSTEM\CurrentControlSet\Services\WbioSrvc\Databases\{' + $origenBiometria.DatabaseId.Trim('{}') + '}')
    $bdDestinoBiometria = 'HKLM:\SYSTEM\CurrentControlSet\Services\WbioSrvc\Databases\{' + $databaseBiometria + '}'
    $privadaBiometria = Get-ChildItem -LiteralPath $configuracionesBiometria | Where-Object { (Get-ItemProperty -LiteralPath $_.PSPath).DatabaseId -eq $databaseBiometria } | Select-Object -First 1
    if (-not $privadaBiometria) {
        $respaldoBiometria = Join-Path $localBiometria 'configuracion-original.reg'
        & reg.exe export ('HKLM\SYSTEM\CurrentControlSet\Enum\' + $lectorBiometria.InstanceId + '\Device Parameters\WinBio\Configurations') $respaldoBiometria /y | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo respaldar la configuración biométrica.' }
        $numeroBiometria = ((Get-ChildItem -LiteralPath $configuracionesBiometria | ForEach-Object { [int]$_.PSChildName } | Measure-Object -Maximum).Maximum) + 1
        $privadaBiometria = New-Item -Path ($configuracionesBiometria + '\' + $numeroBiometria) -Force
        foreach ($nombreBiometria in @('SensorAdapterBinary','EngineAdapterBinary','StorageAdapterBinary')) {
            New-ItemProperty -LiteralPath $privadaBiometria.PSPath -Name $nombreBiometria -Value $origenBiometria.$nombreBiometria -PropertyType String -Force | Out-Null
        }
        New-ItemProperty -LiteralPath $privadaBiometria.PSPath -Name 'DatabaseId' -Value $databaseBiometria -PropertyType String -Force | Out-Null
        New-ItemProperty -LiteralPath $privadaBiometria.PSPath -Name 'SensorMode' -Value 1 -PropertyType DWord -Force | Out-Null
        New-ItemProperty -LiteralPath $privadaBiometria.PSPath -Name 'SystemSensor' -Value 0 -PropertyType DWord -Force | Out-Null
    }
    if (-not (Test-Path -LiteralPath $bdDestinoBiometria)) {
        New-Item -Path $bdDestinoBiometria -Force | Out-Null
        foreach ($entradaBiometria in @{ BiometricType = 8; Attributes = [int]$bdOriginalBiometria.Attributes; InitialSize = 32; AutoCreate = 1; AutoName = 1 }.GetEnumerator()) {
            New-ItemProperty -LiteralPath $bdDestinoBiometria -Name $entradaBiometria.Key -Value $entradaBiometria.Value -PropertyType DWord -Force | Out-Null
        }
        foreach ($entradaBiometria in @{ Format = $bdOriginalBiometria.Format; FilePath = ''; ConnectionString = '' }.GetEnumerator()) {
            New-ItemProperty -LiteralPath $bdDestinoBiometria -Name $entradaBiometria.Key -Value $entradaBiometria.Value -PropertyType String -Force | Out-Null
        }
    }
    $cuentaBiometria = [Security.Principal.WindowsIdentity]::GetCurrent().Name
    & netsh.exe http add urlacl url=http://127.0.0.1:17864/ user=$cuentaBiometria | Out-Null
    if ((Get-Service -Name WbioSrvc).Status -eq 'Running') { Restart-Service WbioSrvc -Force } else { Start-Service WbioSrvc }
}
if (-not (Test-Path -LiteralPath $configuracionBiometria)) { throw 'Ejecuta primero este script con -Configurar.' }
Start-Process -FilePath $ejecutableBiometria -ArgumentList ('"' + $configuracionBiometria + '"') -WindowStyle Hidden
$inicioAutomaticoBiometria = '"' + $ejecutableBiometria + '" "' + $configuracionBiometria + '"'
New-ItemProperty -Path 'HKCU:/Software/Microsoft/Windows/CurrentVersion/Run' -Name 'HmeBiometria' -Value $inicioAutomaticoBiometria -PropertyType String -Force | Out-Null
Write-Output 'Servicio biométrico iniciado en 127.0.0.1:17864.'
