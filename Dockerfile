# Bima Saathi — single container (Node 20 + Express).
FROM node:20-alpine

ENV NODE_ENV=production \
    PORT=3000

WORKDIR /app

# Install prod deps first for better layer caching. `npm ci` installs exactly the
# locked versions (reproducible builds); `--omit=dev` keeps the image lean.
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# App source (public/ is served statically). .dockerignore keeps secrets (.env),
# node_modules, tests and designs OUT of the image.
COPY . .

# Drop privileges: run as the unprivileged `node` user baked into the base image.
USER node

EXPOSE 3000
STOPSIGNAL SIGTERM

# Liveness probe — the app answers /api/health even without a Sarvam key.
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# The server boots with or without SARVAM_API_KEY.
CMD ["node", "server.js"]
