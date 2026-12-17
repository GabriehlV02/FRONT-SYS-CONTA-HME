#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

if [ "$(id -u)" -ne 0 ]; then echo 'Ejecuta con sudo.' >&2; exit 1; fi
actual=${HME_BACKEND_DIR:-/opt/hme/backend}
proyecto=${HME_BACKEND_PROJECT:-hme-backend}
paquete=$(realpath "${1:-$actual/hme-backend.tar.gz}")
cd "$(dirname "$paquete")"
sha256sum -c "$(basename "$paquete").sha256"
marca=$(date +%Y%m%d-%H%M%S)-$$
respaldo="${HME_BACKUP_DIR:-/opt/hme/backups}/actualizacion-$marca"
install -d -m 700 "$respaldo"
stage=$(mktemp -d "$actual/.release-XXXXXXXX")
trap 'echo "Actualizacion interrumpida. Respaldo: $respaldo. Revisa el error antes de reintentar; no restaures una copia de Windows sobre la BD del servidor." >&2' ERR
tar --no-same-owner --no-same-permissions -xzf "$paquete" -C "$stage"
find "$stage" -type d -exec chmod 755 {} +
find "$stage" -type f -exec chmod 644 {} +
test -f "$stage/BACK-SYS-CLINICO-HME/composer.lock"
test -f "$stage/BACK-SYS-CONTA-HME/composer.lock"
test -s "$actual/.env"
test -s /etc/hme/clinico.env
test -s /etc/hme/contable.env
cp "$actual/compose.yaml" "$stage/compose.yaml"
cp "$actual/deploy/php-performance.ini" "$stage/deploy/php-performance.ini"

actual_compose() { docker compose --project-name "$proyecto" --env-file "$actual/.env" -f "$actual/compose.yaml" "$@"; }
nuevo_compose() { docker compose --project-name "$proyecto" --env-file "$actual/.env" -f "$stage/compose.yaml" "$@"; }
actual_compose config --quiet
nuevo_compose config --quiet
for servicio in api-clinica api-contable; do
    contenedor=$(actual_compose ps -q "$servicio")
    test -n "$contenedor"
    imagen=$(docker inspect --format '{{.Image}}' "$contenedor")
    etiqueta="hme-respaldo-$servicio:$marca"
    docker tag "$imagen" "$etiqueta"
    printf '%s %s\n' "$servicio" "$etiqueta" >> "$respaldo/imagenes.txt"
done
tar -czf "$respaldo/codigo-backend.tar.gz" -C "$actual" BACK-SYS-CLINICO-HME BACK-SYS-CONTA-HME deploy compose.yaml
cp "$actual/.env" "$respaldo/compose.env"
cp /etc/hme/clinico.env /etc/hme/contable.env "$respaldo/"
echo 'Construyendo imagenes antes de detener las API...'
nuevo_compose --parallel 1 build api-clinica api-contable

echo 'Comienza la pausa de servicio y el respaldo de los datos actuales.'
actual_compose stop api-clinica api-contable
for base in clinico_hme sys_conta_hme; do
    actual_compose exec -T postgres pg_dump -U hme_admin --dbname="$base" --format=custom --no-owner --no-acl > "$respaldo/$base.dump"
    actual_compose exec -T postgres pg_restore --list < "$respaldo/$base.dump" > /dev/null
done
for servicio in api-clinica api-contable; do
    nuevo_compose run --rm --no-deps -T --entrypoint tar "$servicio" -czf - -C /var/www/html/storage app > "$respaldo/$servicio-storage.tar.gz"
    tar -tzf "$respaldo/$servicio-storage.tar.gz" > /dev/null
done
(cd "$respaldo" && sha256sum ./*.dump ./*storage.tar.gz codigo-backend.tar.gz > SHA256SUMS)
echo 'Aplicando migraciones a las bases existentes...'
nuevo_compose run --rm --no-deps -T api-contable php artisan migrate --force --no-interaction
nuevo_compose run --rm --no-deps -T api-clinica php artisan migrate --force --no-interaction

for directorio in BACK-SYS-CLINICO-HME BACK-SYS-CONTA-HME; do
    mv "$actual/$directorio" "$respaldo/$directorio"
    mv "$stage/$directorio" "$actual/$directorio"
done
cp "$stage/deploy/Api.Dockerfile" "$stage/deploy/Api.Dockerfile.dockerignore" "$actual/deploy/"
actual_compose up -d --no-deps --force-recreate --wait --wait-timeout 180 api-clinica api-contable
for servicio in api-clinica api-contable; do
    actual_compose exec -T "$servicio" curl -fsS -o /dev/null http://localhost/up
done
actual_compose ps
echo "BACKEND ACTUALIZADO. Respaldo conservado: $respaldo"
