# Worker Service Dockerfile
FROM node:20-alpine AS builder

WORKDIR /app

# Copy all package files
COPY package.json ./
COPY packages/database/package.json ./packages/database/
COPY packages/shared/package.json ./packages/shared/
COPY packages/tools/package.json ./packages/tools/
COPY apps/worker/package.json ./apps/worker/

# Replace workspace:* with * so npm can resolve them
RUN sed -i 's/"workspace:\*"/"*"/g' package.json apps/worker/package.json packages/tools/package.json packages/database/package.json packages/shared/package.json

# Install dependencies
RUN npm install

# Copy source
COPY packages/database/ ./packages/database/
COPY packages/shared/ ./packages/shared/
COPY packages/tools/ ./packages/tools/
COPY apps/worker/ ./apps/worker/

# Fix workspace refs in copied source
RUN sed -i 's/"workspace:\*"/"*"/g' apps/worker/package.json packages/tools/package.json

# Build packages
RUN cd packages/shared && npm run build
RUN cd packages/database && npm run build
RUN cd packages/tools && npm run build
RUN cd apps/worker && npm run build

# Production image
FROM node:20-alpine

WORKDIR /app

# Copy package.json files for module resolution
COPY --from=builder /app/package.json ./
COPY --from=builder /app/packages/shared/package.json ./packages/shared/
COPY --from=builder /app/packages/database/package.json ./packages/database/
COPY --from=builder /app/packages/tools/package.json ./packages/tools/
COPY --from=builder /app/apps/worker/package.json ./apps/worker/

# Copy built files
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/database/dist ./packages/database/dist
COPY --from=builder /app/packages/tools/dist ./packages/tools/dist
COPY --from=builder /app/apps/worker/dist ./apps/worker/dist

# Copy node_modules (includes workspace symlinks)
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared/node_modules ./packages/shared/node_modules
COPY --from=builder /app/packages/database/node_modules ./packages/database/node_modules
COPY --from=builder /app/packages/tools/node_modules ./packages/tools/node_modules
COPY --from=builder /app/apps/worker/node_modules ./apps/worker/node_modules

CMD ["node", "apps/worker/dist/index.js"]
