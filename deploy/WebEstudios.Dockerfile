# syntax=docker/dockerfile:1.19
FROM node:24-bookworm-slim AS build-estudios
WORKDIR /app
COPY --from=estudios package*.json ./
RUN --mount=type=cache,id=hme-web-npm,target=/root/.npm,sharing=locked npm ci --prefer-offline --no-audit --no-fund
COPY --from=estudios index.html tsconfig.json vite.config.ts ./
COPY --from=estudios src ./src
COPY --from=estudios public ./public
ARG PAGE_DOCKER_PORT=5180
ENV VITE_HOSPITAL_PORT=$PAGE_DOCKER_PORT
RUN npm run build

FROM nginx:stable-alpine
COPY nginx.estudios.conf /etc/nginx/conf.d/default.conf
COPY static-cache.conf /etc/nginx/snippets/static-cache.conf
COPY --from=build-estudios /app/dist /srv/estudios
