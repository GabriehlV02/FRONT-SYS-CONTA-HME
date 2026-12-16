param([switch]$Configurar, [switch]$SoloCompilar, [switch]$PrepararLocal)
$ErrorActionPreference = 'Stop'
$raizBiometria = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$localBiometria = Join-Path $raizBiometria '.docker-local/biometria'
New-Item -ItemType Directory -Path $localBiometria -Force | Out-Null
if ($Configurar -or $PrepararLocal) {
$seguridadBiometria = Get-Acl -LiteralPath $localBiometria
$seguridadBiometria.SetAccessRuleProtection($true, $false)
foreach ($sidBiometria in @([Security.Principal.WindowsIdentity]::GetCurrent().User, (New-Object Security.Principal.SecurityIdentifier('S-1-5-18')), (New-Object Security.Principal.SecurityIdentifier('S-1-5-32-544')))) {
    $reglaBiometria = New-Object Security.AccessControl.FileSystemAccessRule($sidBiometria, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow')
    $seguridadBiometria.AddAccessRule($reglaBiometria)
}
Set-Acl -LiteralPath $localBiometria -AclObject $seguridadBiometria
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
    $protegidaBiometria = [Security.Cryptography.ProtectedData]::Protect($claveBiometria, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)
    $datosBiometria = @{ clave = [Convert]::ToBase64String($protegidaBiometria); estacion = 'hme-local'; database = $databaseBiometria }
    [IO.File]::WriteAllText($configuracionBiometria, ($datosBiometria | ConvertTo-Json), (New-Object Text.UTF8Encoding($false)))
    $variablesBiometria = @()
    $variablesBiometria += 'HME_BIOMETRIA_CLAVE=' + [Convert]::ToBase64String($claveBiometria)
    $variablesBiometria += 'HME_BIOMETRIA_ESTACION=hme-local'
    [IO.File]::WriteAllLines((Join-Path $localBiometria 'servicio.env'), $variablesBiometria, (New-Object Text.UTF8Encoding($false)))
}
if ($PrepararLocal) { Write-Output 'Configuración local preparada. Falta habilitar el lector como administrador.'; exit }
if ($Configurar) {
    $lectorBiometria = Get-PnpDevice -PresentOnly -Class Biometric | Where-Object InstanceId -Like 'USB\VID_2541&PID_0236\*' | Select-Object -First 1
    if (-not $lectorBiometria) { throw 'Conecta el lector ChipSailing antes de configurar.' }
    $configuracionesBiometria = 'HKLM:\SYSTEM\CurrentControlSet\Enum\' + $lectorBiometria.InstanceId + '\Device Parameters\WinBio\Configurations'
    $origenBiometria = Get-ItemProperty -LiteralPath ($configuracionesBiometria + '\0')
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
    Restart-Service WbioSrvc
}
if (-not (Test-Path -LiteralPath $configuracionBiometria)) { throw 'Ejecuta primero este script con -Configurar.' }
Start-Process -FilePath $ejecutableBiometria -ArgumentList ('"' + $configuracionBiometria + '"') -WindowStyle Hidden
$inicioAutomaticoBiometria = '"' + $ejecutableBiometria + '" "' + $configuracionBiometria + '"'
New-ItemProperty -Path 'HKCU:/Software/Microsoft/Windows/CurrentVersion/Run' -Name 'HmeBiometria' -Value $inicioAutomaticoBiometria -PropertyType String -Force | Out-Null
Write-Output 'Servicio biométrico iniciado en 127.0.0.1:17864.'
