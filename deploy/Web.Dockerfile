# syntax=docker/dockerfile:1.19
FROM node:24-bookworm-slim AS build-clinico
WORKDIR /app
COPY --from=clinico package*.json ./
RUN npm ci
COPY --from=clinico index.html tsconfig.json vite.config.ts ./
COPY --from=clinico src ./src
COPY --from=clinico --exclude=estudios-demo public/ ./public/
RUN npm run build

FROM node:24-bookworm-slim AS build-contable
WORKDIR /app
COPY --from=contable package*.json ./
RUN npm ci
COPY --from=contable index.html tsconfig.json vite.config.ts ./
COPY --from=contable src ./src
COPY --from=contable public ./public
RUN npm run build

FROM nginx:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY static-cache.conf /etc/nginx/snippets/static-cache.conf
COPY --from=build-clinico /app/dist /srv/clinico
COPY --from=build-contable /app/dist /srv/contable
