#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

if [ "$(id -u)" -ne 0 ]; then echo 'Ejecuta con sudo.' >&2; exit 1; fi
actual=${HME_FRONTEND_DIR:-/opt/hme/frontend}
proyecto=${HME_FRONTEND_PROJECT:-hme-frontend}
paquete=$(realpath "${1:-$actual/hme-frontend.tar.gz}")
cd "$(dirname "$paquete")"
sha256sum -c "$(basename "$paquete").sha256"
marca=$(date +%Y%m%d-%H%M%S)-$$
respaldo="$actual/respaldo-$marca"
install -d -m 700 "$respaldo"
stage=$(mktemp -d "$actual/.release-XXXXXXXX")
trap 'echo "Actualizacion interrumpida. Respaldo: $respaldo. Revisa el error antes de reintentar." >&2' ERR
tar --no-same-owner --no-same-permissions -xzf "$paquete" -C "$stage"
find "$stage" -type d -exec chmod 755 {} +
find "$stage" -type f -exec chmod 644 {} +
test -s "$stage/clinico/index.html"
test -s "$stage/contable/index.html"
cp "$actual/compose.yaml" "$stage/compose.yaml"
cp "$actual/deploy/nginx.split.conf" "$actual/deploy/static-cache.conf" "$stage/deploy/"
opciones=()
if [ -f "$actual/.env" ]; then
    opciones=(--env-file "$actual/.env")
    cp "$actual/.env" "$respaldo/compose.env"
fi
actual_compose() { docker compose --project-name "$proyecto" "${opciones[@]}" -f "$actual/compose.yaml" "$@"; }
nuevo_compose() { docker compose --project-name "$proyecto" "${opciones[@]}" -f "$stage/compose.yaml" "$@"; }
actual_compose config --quiet
nuevo_compose config --quiet
contenedor=$(actual_compose ps -q web)
test -n "$contenedor"
imagen=$(docker inspect --format '{{.Image}}' "$contenedor")
docker tag "$imagen" "hme-respaldo-web:$marca"
printf '%s\n' "hme-respaldo-web:$marca" > "$respaldo/imagen.txt"
tar -czf "$respaldo/codigo-frontend.tar.gz" -C "$actual" clinico contable deploy compose.yaml
nuevo_compose build web
nuevo_compose run --rm --no-deps -T web nginx -t
for directorio in clinico contable; do
    mv "$actual/$directorio" "$respaldo/$directorio"
    mv "$stage/$directorio" "$actual/$directorio"
done
cp "$stage/deploy/WebStatic.Dockerfile" "$actual/deploy/"
actual_compose up -d --no-deps --force-recreate --wait --wait-timeout 180 web
actual_compose ps
echo "FRONTEND ACTUALIZADO. Respaldo conservado: $respaldo"
