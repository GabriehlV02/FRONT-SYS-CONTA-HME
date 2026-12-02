<?php

require getcwd().'/vendor/autoload.php';
$app = require getcwd().'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$checks = [];
$warnings = [];
$check = function (string $name, callable $action) use (&$checks): void {
    $start = microtime(true);
    try {
        $ok = $action();
        $checks[] = ['name' => $name, 'ok' => $ok === true, 'ms' => round((microtime(true) - $start) * 1000, 1)];
    } catch (Throwable) {
        $checks[] = ['name' => $name, 'ok' => false, 'ms' => round((microtime(true) - $start) * 1000, 1)];
    }
};
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

$check('PostgreSQL principal', function (): bool {
    DB::select('select 1');
    return config('database.default') === 'pgsql' && config('database.connections.pgsql.host') === 'postgres';
});
foreach (['api-clinica' => '/up', 'api-contable' => '/up', 'api-estudios' => '/up', 'api-rrhh:5065' => '/api/health'] as $host => $path) {
    $check('Red interna '.$host, fn (): bool => Http::timeout(8)->get('http://'.$host.$path)->successful());
}
if (config('database.connections.usuarios')) {
    $check('Base compartida de usuarios e inventario', function (): bool {
        DB::connection('usuarios')->select('select 1');
        DB::connection('usuarios')->table('profesionales')->count();
        return config('database.connections.usuarios.host') === 'postgres';
    });
}
if (config('services.clinico.token')) {
    foreach (['pacientes', 'cuentas-emergencias'] as $resource) {
        $check('Contable -> Clinico '.$resource, fn (): bool => Http::acceptJson()->withToken(config('services.clinico.token'))
            ->timeout(10)->get(rtrim(config('services.clinico.url'), '/').'/api/integraciones/contable/'.$resource)->successful());
    }
}
if (class_exists(App\Flows\Autenticacion\AccesoCompartido::class)) {
    $access = app(App\Flows\Autenticacion\AccesoCompartido::class);
    foreach (DB::connection('usuarios')->table('usuarios_sistema')->get() as $user) {
        if (!$access->esAdministrador($user->id)) {
            continue;
        }
        $token = $access->emitir($user)['token'];
        foreach (['/api/session', '/api/citas', '/api/v1/profesionales', '/api/catalogo'] as $path) {
            $check('Clinico autenticado '.$path, fn (): bool => Http::withToken($token)->acceptJson()->timeout(10)->get('http://localhost'.$path)->successful());
        }
        break;
    }
}
if (config('services.clinico_url')) {
    $patient = DB::table('pacientes_estudios')->where('estado', 'ACTIVO')->whereNotNull('documento')->first();
    if ($patient) {
        $login = Http::acceptJson()->timeout(10)->post('http://localhost/api/paciente/login', ['ci' => $patient->documento]);
        $check('Portal acceso CI', fn (): bool => $login->successful() && $login->json('usuario.rol') === 'paciente');
        if ($login->successful()) {
            foreach (['perfil', 'perfil/signos-vitales', 'historial-atenciones', 'perfil/historial-mediciones', 'estudios/laboratorios', 'estudios/informes', 'estudios/imagenologia'] as $path) {
                $check('Portal -> Clinico '.$path, fn (): bool => Http::withToken($login->json('token'))->acceptJson()->timeout(12)->get('http://localhost/api/paciente/'.$path)->successful());
            }
        }
    }
    if (config('orthanc.url')) {
        try {
            $urlOrthanc = rtrim((string) config('orthanc.url'), '/');
            $partesOrthanc = parse_url($urlOrthanc);
            if (isset($partesOrthanc['user']) || isset($partesOrthanc['pass'])) {
                throw new RuntimeException('No se envian credenciales en esta comprobacion.');
            }
            $respuestaOrthanc = Http::connectTimeout(2)->timeout(5)->get($urlOrthanc.'/system');
            if ($respuestaOrthanc->status() === 401 || $respuestaOrthanc->status() === 403) {
                $warnings[] = 'Orthanc responde, pero su acceso autenticado no fue verificado en esta auditoria.';
            } elseif (!$respuestaOrthanc->successful()) {
                $warnings[] = 'Orthanc: el repositorio externo de imagenes no responde correctamente.';
            }
        } catch (Throwable) {
            $warnings[] = 'Orthanc: no hay conexion con el repositorio externo de imagenes.';
        }
    }
}
echo json_encode(['checks' => $checks, 'warnings' => $warnings]).PHP_EOL;
exit(count(array_filter($checks, fn (array $item): bool => !$item['ok'])) > 0 ? 1 : 0);
