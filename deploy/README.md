# Despliegue de los sistemas hospitalarios

## Aplicaciones y bases de datos en Docker (Windows)

Desde `SISTEMA CONTABLE/FRONT-SYS-CONTA-HME`, con Docker Desktop abierto:

```powershell
# Primera copia de las bases existentes de Windows y arranque completo:
powershell -ExecutionPolicy Bypass -File .\iniciar-docker-bd.ps1 -ImportarBasesActuales

# Siguientes arranques: conserva las bases del volumen, sin volver a importar.
powershell -ExecutionPolicy Bypass -File .\iniciar-docker-bd.ps1
```

Esta opción combina `compose.local.yaml`, `compose.postgres.yaml` y
`compose.apps.yaml` en el proyecto
independiente `hme-local-db`. Ejecuta PostgreSQL 17 con las bases
`sys_clinico_hme`, `sys_conta_hme`, `sys_estudios_hme` y `sys_rrhh_hme`,
roles separados y un volumen persistente.
Las API se conectan al servicio `postgres`; no se publica el puerto de la base.
Las interfaces compiladas se sirven desde Nginx con compresión y caché de
archivos versionados; no necesitan servidores Vite de desarrollo.

| Sistema | Dirección local |
| --- | --- |
| Clínico | http://localhost:5100 |
| Contable | http://localhost:5150 |
| Estudios / portal del paciente | http://localhost:5107 |
| Recursos Humanos | http://localhost:5164 |
| Página del hospital | http://localhost:5180 |

Estudios comparte el proyecto y la red interna con Clínico, en un contenedor
separado. La integración de signos vitales e historial utiliza un token
compartido generado en `.docker-local/postgres.env`. RRHH usa su propia base;
sus archivos persistentes siguen en `BACK-SYS-RRHH-HME/data`.
Los backends no publican puertos al equipo: Nginx dirige las solicitudes a cada API.
El enlace de la página al portal usa el puerto de Estudios configurado en la compilación.

Los puertos se pueden cambiar con `-PuertoEstudios`, `-PuertoRRHH` y `-PuertoPagina`,
además de los parámetros de Clínico y Contable.
Detén antes otros contenedores que estén usando esos puertos, o indica
`-PuertoClinico 5200 -PuertoContable 5250`.

`-ImportarBasesActuales` lee las conexiones de los `.env` existentes y usa
`pg_dump` de PostgreSQL 17 (ruta alternativa: `-PostgresBin`). No modifica las
bases de Windows. Rechaza destinos con tablas u otros objetos y API activas;
cada restauración es transaccional. Las copias de ambas bases se toman por
separado: evita escrituras en los sistemas mientras se obtiene la copia si
necesitas consistencia entre ellas. Los respaldos y contraseñas aleatorias
quedan en `.docker-local/`, excluido de Git y de las imágenes. Conserva esa
carpeta junto con el volumen; recrear el archivo de contraseñas no cambia las
credenciales de una base ya inicializada.

Para preparar únicamente PostgreSQL usa `-SoloBaseDatos`. Sin importación, las
bases de Clínico y Contable empiezan vacías y no ejecutan migraciones ni seeders
automáticamente. Estudios sí aplica sus migraciones en su base independiente;
RRHH prepara su esquema al iniciar. Los archivos de `storage` de Clínico y
Contable siguen en sus carpetas actuales; Estudios usa el volumen `estudios-storage`.
Las bases originales de Windows y SQLite no se eliminan. Antes de trasladar una
instalación con datos de Estudios o RRHH, respáldalos e impórtalos en sus bases
de destino; `-ImportarBasesActuales` solo copia Clínico y Contable.

```powershell
$compose = @('compose', '-p', 'hme-local-db', '--env-file', '.docker-local/postgres.env', '-f', 'compose.local.yaml', '-f', 'compose.postgres.yaml', '-f', 'compose.apps.yaml')
docker @compose ps
docker @compose logs --tail 50
docker @compose down
```

`down` conserva el volumen. No uses `down -v` si necesitas conservar sus datos.
Para regresar a las bases de Windows, detén este proyecto y usa
`iniciar-docker.ps1`; las escrituras nuevas de Docker no se sincronizan a Windows.
La configuración compartida se puede subir a GitHub; los datos y credenciales
permanecen únicamente en el equipo.

## Ejecución local con Docker Desktop en Windows

Desde `SISTEMA CONTABLE/FRONT-SYS-CONTA-HME`, ejecutar:

```powershell
.\iniciar-docker.ps1
```

El script usa `compose.local.yaml`, construye ambas aplicaciones y espera a que
las tres instancias (API clínica, API contable y servidor web) estén saludables.
Docker Desktop debe estar abierto con el motor Linux activo. Si Windows solicita
reiniciar después de instalar Docker o WSL, hacerlo antes de ejecutar el script.

- Clínico: `http://localhost:5100`.
- Contable: `http://localhost:5150`.
- Otros puertos: `./iniciar-docker.ps1 -PuertoClinico 5200 -PuertoContable 5250`.

Se utilizan los archivos `.env` de los dos backends, sin copiarlos a las imágenes.
Los archivos de `storage` permanecen en sus directorios actuales y PostgreSQL
continúa en Windows, accesible mediante `host.docker.internal`. Sus reglas de
conexión deben permitir al backend de Docker autenticarse con los usuarios
existentes. No se ejecutan migraciones ni se restauran bases automáticamente.

La configuración local solo publica los puertos web en la interfaz de loopback y
utiliza HTTP. `compose.yaml` conserva el despliegue con HTTPS descrito debajo.

```powershell
docker compose -f compose.local.yaml ps
docker compose -f compose.local.yaml logs --tail 50
docker compose -f compose.local.yaml down
```

Los cambios posteriores del código requieren volver a ejecutar el script para
reconstruir las imágenes. Estos contenedores sirven las aplicaciones compiladas.

La PC 1 ejecuta Docker Engine para Linux y el plugin Docker Compose con BuildKit. La PC 2 ejecuta PostgreSQL en la red local. Orthanc conserva su dirección actual. Los ejemplos restantes se ejecutan en Linux desde la raíz de FRONT-SYS-CONTA-HME con `compose.yaml`.

## Preparar el servidor

1. Conservar la estructura `SISTEMA CLINICO/{BACK-SYS-CLINICO-HME,FRONT-SYS-CLINICO-HME}` y `SISTEMA CONTABLE/{BACK-SYS-CONTA-HME,FRONT-SYS-CONTA-HME}` bajo una misma carpeta. Instalar Docker Engine y Compose en la PC 1. Reservar direcciones de red para ambas PCs.
2. En la PC 2, restaurar los roles y las dos bases desde una copia consistente. Usar una versión de PostgreSQL compatible con los respaldos. Configurar PostgreSQL para escuchar en la interfaz LAN y permitir en el firewall y en `pg_hba.conf` los roles necesarios desde la IP de la PC 1. Validar primero con copias de QA.
3. Crear `/etc/hme` con permisos 0700. Copiar allí el archivo de entorno del backend clínico como `clinico.env` y el del contable como `contable.env`, con permisos 0600. Conservar el APP_KEY correspondiente a cada instalación y el CLINICO_INTEGRACION_TOKEN compartido. Revisar las variables de la tabla. Si se usa DB_URL, actualizar también esa URL porque puede prevalecer sobre DB_HOST.
4. Instalar la cadena del certificado y su clave privada como `/etc/hme/tls/fullchain.pem` y `/etc/hme/tls/privkey.pem`. El certificado debe cubrir el nombre o IP que usan las PCs del hospital y su emisor debe ser de confianza para los navegadores. Restringir la lectura de la clave al administrador. Para usar otro directorio, exportar HME_CONFIG_DIR.

| Archivo | Configuración |
|---|---|
| clinico.env | APP_URL con HTTPS y puerto clínico, DB_HOST con la IP de la PC 2, DB_DATABASE=clinico_hme y credenciales clínicas. USUARIOS_DB_HOST con la misma IP, USUARIOS_DB_DATABASE=sys_conta_hme y credenciales autorizadas para esa conexión. Verificar ORTHANC_URL, sus credenciales y cualquier ruta de certificado que apunte al antiguo equipo. |
| contable.env | APP_URL con HTTPS y puerto contable, DB_HOST con la IP de la PC 2, DB_DATABASE=sys_conta_hme y credenciales contables. |

## Construcción y restauración

Con 8 GB de RAM, compilar antes de atender usuarios. Estos comandos limitan el paralelismo y construyen con los archivos de bloqueo de los cuatro proyectos.

```bash
docker compose config --quiet
docker compose --parallel 1 build api-clinica api-contable
docker compose build web
docker compose create
```

Los volúmenes conservan el directorio storage de cada Laravel. Antes del primer arranque, restaurar los archivos persistentes de ambos sistemas. Para restaurar las fotos de instrumental desde el respaldo montado en la PC 1:

```bash
docker compose run --rm --no-deps \
  -v "/mnt/respaldo/clinico/storage/app/imagenes instrumental:/origen:ro" \
  api-clinica sh -ec 'd="storage/app/imagenes instrumental"; test -d /origen; mkdir -p "$d"; cp -a /origen/. "$d/"; chown -R www-data:www-data "$d"'
```

Sustituir la ruta de origen por la copia verificada y comparar las cantidades y sumas de verificación con el respaldo. Mantener los nombres originales. Restaurar de igual manera el resto del contenido persistente de storage/app de cada backend. Conservar una copia externa de estos archivos y de PostgreSQL.

## Arranque y comprobación

```bash
docker compose run --rm --no-deps api-contable php artisan migrate:status
docker compose run --rm --no-deps api-clinica php artisan migrate:status
docker compose up -d
docker compose ps
docker compose logs --tail=50
```

Revisar y aplicar las migraciones pendientes de la versión durante la ventana de actualización, después del respaldo. Los contenedores arrancan sin modificar el esquema automáticamente. Para pruebas en paralelo, exportar CLINICO_PORT y CONTABLE_PORT con dos puertos libres y usar bases, token y APP_URL de QA.

Desde otra PC abrir HTTPS en los puertos 5000 y 5050. Probar inicio de sesión, apertura de una foto existente, carga de otra foto en QA, conexión a Orthanc y el recorrido emergencia → dispensación → cargo en Contabilidad. Recrear los contenedores con `docker compose up -d --force-recreate` y repetir las lecturas. La comprobación /up de Laravel acredita que la API arrancó; el recorrido anterior verifica las integraciones.

Para el corte definitivo, detener las escrituras en el sistema anterior, obtener el respaldo final de ambas bases y los archivos, restaurarlo y cambiar el acceso de los usuarios. Conservar los volúmenes al detener Compose. Si ya hubo escrituras en el nuevo sistema, reconciliar esos datos antes de volver al anterior.
