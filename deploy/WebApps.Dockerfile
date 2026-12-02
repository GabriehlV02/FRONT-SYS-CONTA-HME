# syntax=docker/dockerfile:1.19
FROM node:24-bookworm-slim AS build-clinico
WORKDIR /app
COPY --from=clinico package*.json ./
RUN --mount=type=cache,id=hme-web-npm,target=/root/.npm,sharing=locked npm ci --prefer-offline --no-audit --no-fund --fetch-retries=3 --fetch-retry-mintimeout=1000 --fetch-retry-maxtimeout=10000
COPY --from=clinico index.html tsconfig.json vite.config.ts ./
COPY --from=clinico src ./src
COPY --from=clinico --exclude=estudios-demo public/ ./public/
COPY source-fingerprint.mjs /tmp/source-fingerprint.mjs
RUN npm run build && node /tmp/source-fingerprint.mjs --config vite.config.ts --manifest /app/dist/build-info.json

FROM node:24-bookworm-slim AS build-contable
WORKDIR /app
COPY --from=contable package*.json ./
RUN --mount=type=cache,id=hme-web-npm,target=/root/.npm,sharing=locked npm ci --prefer-offline --no-audit --no-fund --fetch-retries=3 --fetch-retry-mintimeout=1000 --fetch-retry-maxtimeout=10000
COPY --from=contable index.html tsconfig.json vite.config.ts ./
COPY --from=contable src ./src
COPY --from=contable public ./public
COPY source-fingerprint.mjs /tmp/source-fingerprint.mjs
RUN npm run build && node /tmp/source-fingerprint.mjs --config vite.config.ts --manifest /app/dist/build-info.json

FROM node:24-bookworm-slim AS build-estudios
WORKDIR /app
COPY --from=estudios package*.json ./
RUN --mount=type=cache,id=hme-web-npm,target=/root/.npm,sharing=locked npm ci --prefer-offline --no-audit --no-fund --fetch-retries=3 --fetch-retry-mintimeout=1000 --fetch-retry-maxtimeout=10000
COPY --from=estudios index.html tsconfig.json vite.config.ts ./
COPY --from=estudios src ./src
COPY --from=estudios public ./public
ARG PAGE_DOCKER_PORT=5180
ENV VITE_HOSPITAL_PORT=$PAGE_DOCKER_PORT
COPY source-fingerprint.mjs /tmp/source-fingerprint.mjs
RUN npm run build && node /tmp/source-fingerprint.mjs --config vite.config.ts --manifest /app/dist/build-info.json

FROM node:24-bookworm-slim AS build-page
WORKDIR /app
COPY --from=page package*.json ./
RUN --mount=type=cache,id=hme-web-npm,target=/root/.npm,sharing=locked npm ci --prefer-offline --no-audit --no-fund --fetch-retries=3 --fetch-retry-mintimeout=1000 --fetch-retry-maxtimeout=10000
COPY --from=page index.html vite.config.js ./
COPY --from=page src ./src
COPY --from=page public ./public
ARG ESTUDIOS_DOCKER_PORT=5107
ENV VITE_PATIENT_PORTAL_PORT=$ESTUDIOS_DOCKER_PORT
COPY source-fingerprint.mjs /tmp/source-fingerprint.mjs
RUN npm run build && node /tmp/source-fingerprint.mjs --config vite.config.js --manifest /app/dist/build-info.json

FROM node:24-bookworm-slim AS build-rrhh
WORKDIR /app
COPY --from=rrhh package*.json ./
RUN --mount=type=cache,id=hme-web-npm,target=/root/.npm,sharing=locked npm ci --prefer-offline --no-audit --no-fund --fetch-retries=3 --fetch-retry-mintimeout=1000 --fetch-retry-maxtimeout=10000
COPY --from=rrhh index.html vite.config.js ./
COPY --from=rrhh src ./src
COPY --from=rrhh public ./public
ENV VITE_RRHH_API_URL=/
ARG PAGE_DOCKER_PORT=5180
ENV VITE_HOSPITAL_PORT=$PAGE_DOCKER_PORT
COPY source-fingerprint.mjs /tmp/source-fingerprint.mjs
RUN npm run build && node /tmp/source-fingerprint.mjs --config vite.config.js --manifest /app/dist/build-info.json

FROM nginx:stable-alpine
COPY nginx.local.conf /etc/nginx/conf.d/default.conf
COPY nginx.apps.conf /etc/nginx/conf.d/apps.conf
COPY static-cache.conf /etc/nginx/snippets/static-cache.conf
COPY --from=build-clinico /app/dist /srv/clinico
COPY --from=build-contable /app/dist /srv/contable
COPY --from=build-estudios /app/dist /srv/estudios
COPY --from=build-page /app/dist /srv/page
COPY --from=build-rrhh /app/dist /srv/rrhh
