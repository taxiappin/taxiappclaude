# ---- builder ----
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
COPY server/package*.json server/
COPY web/package*.json web/
RUN npm ci --workspace=server --workspace=web --if-present || true
COPY . .
RUN cd server && npm ci
RUN cd web && npm ci && npm run build

# ---- production image ----
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/server/package*.json ./server/
COPY --from=builder /app/server/node_modules ./server/node_modules
COPY --from=builder /app/server/src ./server/src
COPY --from=builder /app/shared ./shared
COPY --from=builder /app/web/dist ./web/dist
RUN mkdir -p /app/uploads /app/server/data
EXPOSE 8787
CMD ["node", "--import=tsx/esm", "server/src/index.ts"]
