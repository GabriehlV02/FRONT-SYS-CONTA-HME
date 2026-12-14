FROM nginx:stable-alpine
COPY deploy/nginx.split.conf /etc/nginx/conf.d/default.conf
COPY deploy/static-cache.conf /etc/nginx/snippets/static-cache.conf
COPY clinico/ /srv/clinico/
COPY contable/ /srv/contable/
