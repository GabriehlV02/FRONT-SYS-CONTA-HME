#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
if [ "$(id -u)" -ne 0 ]; then echo 'Ejecuta con sudo.' >&2; exit 1; fi
origen=$(realpath "${1:?Indica el directorio con clinico.dump, contable.dump y SHA256SUMS}")
cd "$origen"
sha256sum -c SHA256SUMS
cd /opt/hme/backend
dc() { docker compose --project-name hme-backend "$@"; }
marca=$(date +%Y%m%d_%H%M%S)_$$
respaldo="/opt/hme/backups/reemplazo-$marca"
install -d -m 700 "$respaldo"
trap 'echo "Proceso interrumpido. Revisa el error. Respaldos: $respaldo. Las API pueden permanecer detenidas." >&2' ERR
dc exec -T postgres pg_isready -U hme_admin
# Restore into separate databases before changing the active databases.
for sistema in clinico contable; do
    rol=hme_clinico
    if [ "$sistema" = contable ]; then rol=hme_contable; fi
    temporal="import_${sistema}_$marca"
    dc exec -T postgres createdb -U hme_admin --owner="$rol" "$temporal"
    dc cp "$origen/$sistema.dump" "postgres:/tmp/$temporal.dump"
    dc exec -T postgres pg_restore -U hme_admin --role="$rol" --dbname="$temporal" --no-owner --no-acl --single-transaction --exit-on-error "/tmp/$temporal.dump"
    dc exec -T postgres rm -f "/tmp/$temporal.dump"
done
dc stop api-clinica api-contable
for base in clinico_hme sys_conta_hme; do
    dc exec -T postgres pg_dump -U hme_admin --dbname="$base" --format=custom --no-owner --no-acl > "$respaldo/$base.dump"
    dc exec -T postgres pg_restore --list < "$respaldo/$base.dump" > /dev/null
done
(cd "$respaldo" && sha256sum ./*.dump > SHA256SUMS)
dc exec -T postgres psql -U hme_admin -d postgres -v ON_ERROR_STOP=1 <<SQL
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ('clinico_hme','sys_conta_hme') AND pid <> pg_backend_pid();
BEGIN;
ALTER DATABASE clinico_hme RENAME TO anterior_clinico_$marca;
ALTER DATABASE sys_conta_hme RENAME TO anterior_contable_$marca;
ALTER DATABASE import_clinico_$marca RENAME TO clinico_hme;
ALTER DATABASE import_contable_$marca RENAME TO sys_conta_hme;
COMMIT;
SQL
for servicio in api-contable api-clinica; do
    dc run --rm --no-deps -T "$servicio" php artisan migrate --force --no-interaction
    dc run --rm --no-deps -T "$servicio" php artisan optimize:clear --no-interaction
done
dc up -d --no-deps --wait --wait-timeout 180 api-clinica api-contable
for servicio in api-clinica api-contable; do
    dc exec -T "$servicio" curl -fsS -o /dev/null http://localhost/up
done
echo "BASES REEMPLAZADAS. Copia del servidor: $respaldo"
echo "Bases anteriores conservadas: anterior_clinico_$marca y anterior_contable_$marca"
echo 'Se conservaron las credenciales y los archivos storage del servidor.'
