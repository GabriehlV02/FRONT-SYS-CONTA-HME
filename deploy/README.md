# Despliegue Clínico y Contable en dos PCs

La PC 1 ejecuta Docker Engine para Linux y el plugin Docker Compose con BuildKit. La PC 2 ejecuta PostgreSQL en la red local. Orthanc conserva su dirección actual. Los ejemplos se ejecutan en Linux desde la raíz de FRONT-SYS-CONTA-HME.

## Preparar el servidor

1. Colocar los cuatro repositorios como carpetas hermanas con sus nombres actuales. Instalar Docker Engine y Compose en la PC 1. Reservar direcciones de red para ambas PCs.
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
