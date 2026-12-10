# syntax=docker/dockerfile:1.19
FROM node:24-bookworm-slim AS build-rrhh
WORKDIR /app
COPY --from=rrhh package*.json ./
RUN --mount=type=cache,id=hme-web-npm,target=/root/.npm,sharing=locked npm ci --prefer-offline --no-audit --no-fund
COPY --from=rrhh index.html vite.config.js ./
COPY --from=rrhh src ./src
COPY --from=rrhh public ./public
ENV VITE_RRHH_API_URL=/
ARG PAGE_DOCKER_PORT=5180
ENV VITE_HOSPITAL_PORT=$PAGE_DOCKER_PORT
RUN npm run build

FROM node:24-bookworm-slim AS build-hospital
WORKDIR /app
COPY --from=hospital package*.json ./
RUN --mount=type=cache,id=hme-web-npm,target=/root/.npm,sharing=locked npm ci --prefer-offline --no-audit --no-fund
COPY --from=hospital index.html vite.config.js ./
COPY --from=hospital src ./src
COPY --from=hospital public ./public
ARG ESTUDIOS_DOCKER_PORT=5107
ENV VITE_PATIENT_PORTAL_PORT=$ESTUDIOS_DOCKER_PORT
RUN npm run build

FROM nginx:stable-alpine
COPY nginx.complementarias.conf /etc/nginx/conf.d/default.conf
COPY static-cache.conf /etc/nginx/snippets/static-cache.conf
COPY --from=build-rrhh /app/dist /srv/rrhh
COPY --from=build-hospital /app/dist /srv/hospital
