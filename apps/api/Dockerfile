# API Service Dockerfile
FROM node:20-alpine AS builder

WORKDIR /app

# Install dependencies
COPY package*.json ./
COPY packages/database/package*.json ./packages/database/
COPY packages/shared/package*.json ./packages/shared/
COPY packages/tools/package*.json ./packages/tools/
COPY apps/api/package*.json ./apps/api/

RUN npm install

# Copy source
COPY packages/database/ ./packages/database/
COPY packages/shared/ ./packages/shared/
COPY packages/tools/ ./packages/tools/
COPY apps/api/ ./apps/api/

# Build packages
RUN cd packages/shared && npm run build
RUN cd packages/database && npm run build
RUN cd packages/tools && npm run build
RUN cd apps/api && npm run build

# Production image
FROM node:20-alpine

WORKDIR /app

# Copy built files
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/database/dist ./packages/database/dist
COPY --from=builder /app/packages/tools/dist ./packages/tools/dist
COPY --from=builder /app/apps/api/dist ./apps/api/dist

# Copy package files
COPY package*.json ./
COPY packages/database/package*.json ./packages/database/
COPY packages/shared/package*.json ./packages/shared/
COPY packages/tools/package*.json ./packages/tools/
COPY apps/api/package*.json ./apps/api/

# Install production dependencies
RUN npm install --only=production

EXPOSE 3001

CMD ["node", "apps/api/dist/index.js"]
