#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
if [ "$(id -u)" -ne 0 ]; then echo 'Ejecuta con sudo.' >&2; exit 1; fi
archivo=$(realpath "${1:?Indica el archivo privado servicio.env}")
chmod 600 "$archivo"
clave=$(sed -n 's/^HME_BIOMETRIA_CLAVE=//p' "$archivo" | tr -d '\r')
estacion=$(sed -n 's/^HME_BIOMETRIA_ESTACION=//p' "$archivo" | tr -d '\r')
if ! [[ "$clave" =~ ^[A-Za-z0-9+/]{43}=$ && "$estacion" =~ ^[A-Za-z0-9_-]{1,80}$ ]]; then
    echo 'Configuracion biometrica invalida.' >&2
    exit 1
fi
cd /opt/hme/backend
docker compose config --quiet
for sistema in clinico contable; do test -s "/etc/hme/$sistema.env"; done
respaldo="/opt/hme/backups/biometria-$(date +%Y%m%d-%H%M%S)-$$"
install -d -m 700 "$respaldo"
for sistema in clinico contable; do
    entorno="/etc/hme/$sistema.env"
    cp "$entorno" "$respaldo/$sistema.env"
    temporal=$(mktemp /etc/hme/.biometria-XXXXXXXX)
    awk '!/^[[:space:]]*HME_BIOMETRIA_(CLAVE|ESTACION)[[:space:]]*=/' "$entorno" > "$temporal"
    printf '\nHME_BIOMETRIA_CLAVE=%s\nHME_BIOMETRIA_ESTACION=%s\n' "$clave" "$estacion" >> "$temporal"
    chmod 600 "$temporal"
    mv "$temporal" "$entorno"
done
unset clave
docker compose up -d --no-deps --force-recreate --wait --wait-timeout 180 api-clinica api-contable
for servicio in api-clinica api-contable; do
    docker compose exec -T "$servicio" php artisan config:clear --no-interaction
    docker compose exec -T "$servicio" curl -fsS -o /dev/null http://localhost/up
done
echo "Biometria configurada para $estacion. Respaldo: $respaldo"
