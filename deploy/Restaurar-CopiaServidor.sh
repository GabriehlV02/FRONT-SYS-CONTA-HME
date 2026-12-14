#!/usr/bin/env bash
set -euo pipefail
umask 077

if [ "$(id -u)" -ne 0 ]; then
    echo 'Ejecuta este script con sudo.' >&2
    exit 1
fi
origen=$(cd -- "$(dirname -- "$0")" && pwd)
cd "$origen"
sha256sum -c SHA256SUMS
chmod 600 ./*.env ./*.dump ./*-storage.tar.gz
for archivo in /etc/hme/clinico.env /etc/hme/contable.env; do
    if [ -s "$archivo" ]; then
        echo "Ya hay configuracion en $archivo; no se sobrescribira." >&2
        exit 1
    fi
done
cd /opt/hme/backend
if [ -n "$(docker compose ps --status running --services api-clinica api-contable)" ]; then
    echo 'Las API deben estar detenidas durante la restauracion.' >&2
    exit 1
fi

existe=$(docker compose exec -T postgres psql -U hme_admin -d postgres -At -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM pg_database WHERE datname IN ('clinico_hme', 'sys_conta_hme');")
roles=$(docker compose exec -T postgres psql -U hme_admin -d postgres -At -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM pg_roles WHERE rolname IN ('hme_clinico', 'hme_contable');")
if [ "$existe" != 0 ] || [ "$roles" != 0 ]; then
    echo 'Ya existen bases o roles de destino. No se borrara ni sobrescribira nada.' >&2
    exit 1
fi
clave_clinico=$(sed -n 's/^DB_PASSWORD=//p' "$origen/clinico.env")
clave_contable=$(sed -n 's/^DB_PASSWORD=//p' "$origen/contable.env")
if ! [[ "$clave_clinico" =~ ^[a-f0-9]{64}$ && "$clave_contable" =~ ^[a-f0-9]{64}$ ]]; then
    echo 'Las credenciales del paquete no tienen el formato esperado.' >&2
    exit 1
fi
docker compose exec -T postgres psql -U hme_admin -d postgres -v ON_ERROR_STOP=1 <<SQL
CREATE ROLE hme_clinico LOGIN PASSWORD '$clave_clinico';
CREATE ROLE hme_contable LOGIN PASSWORD '$clave_contable';
CREATE DATABASE clinico_hme OWNER hme_clinico;
CREATE DATABASE sys_conta_hme OWNER hme_contable;
SQL
unset clave_clinico clave_contable

for sistema in clinico contable; do
    if [ "$sistema" = clinico ]; then
        base=clinico_hme
        rol=hme_clinico
    else
        base=sys_conta_hme
        rol=hme_contable
    fi
    docker compose cp "$origen/$sistema.dump" "postgres:/tmp/hme-$sistema.dump"
    docker compose exec -T postgres pg_restore -U hme_admin --role="$rol" --dbname="$base" --no-owner --no-acl --single-transaction --exit-on-error "/tmp/hme-$sistema.dump"
    docker compose exec -T postgres rm -f "/tmp/hme-$sistema.dump"
    echo "Base restaurada: $base"
done
install -d -m 700 /etc/hme
install -m 600 "$origen/clinico.env" /etc/hme/clinico.env
install -m 600 "$origen/contable.env" /etc/hme/contable.env
echo 'Bases restauradas y configuracion instalada. Los archivos storage aun deben restaurarse antes de arrancar las API.'
