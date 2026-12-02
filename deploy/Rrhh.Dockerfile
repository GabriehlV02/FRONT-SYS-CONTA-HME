FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN --mount=type=cache,id=hme-rrhh-npm,target=/root/.npm npm ci --omit=dev --no-audit --no-fund
COPY *.mjs ./
RUN mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 5065
CMD ["node", "server.mjs"]
