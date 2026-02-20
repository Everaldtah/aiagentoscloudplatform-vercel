# Web Service Dockerfile
FROM node:20-alpine AS builder

WORKDIR /app

# Install dependencies
COPY apps/web/package*.json ./
RUN npm install

# Copy source
COPY apps/web/ ./

# Build
RUN npm run build

# Production image
FROM node:20-alpine

WORKDIR /app

# Copy built files
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

EXPOSE 3000

ENV PORT 3000
ENV HOSTNAME "0.0.0.0"

CMD ["node", "server.js"]
