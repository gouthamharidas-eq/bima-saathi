# Bima Saathi — single container (Node 20 + Express).
FROM node:20-alpine

WORKDIR /app

# Install deps first for better layer caching. `npm ci` installs exactly the
# locked versions (reproducible builds); `--omit=dev` keeps the image lean.
COPY package*.json ./
RUN npm ci --omit=dev

# App source (public/ is served statically; it may be added by the frontend).
COPY . .

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

# The server boots with or without SARVAM_API_KEY.
CMD ["node", "server.js"]
