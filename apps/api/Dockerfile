# API Service Dockerfile
FROM node:20-alpine AS builder

WORKDIR /app

# Copy all package files
COPY package.json ./
COPY packages/database/package.json ./packages/database/
COPY packages/shared/package.json ./packages/shared/
COPY packages/tools/package.json ./packages/tools/
COPY apps/api/package.json ./apps/api/

# Replace workspace:* with * so npm can resolve them
RUN sed -i 's/"workspace:\*"/"*"/g' package.json apps/api/package.json packages/tools/package.json packages/database/package.json packages/shared/package.json

# Install dependencies
RUN npm install

# Copy source
COPY packages/database/ ./packages/database/
COPY packages/shared/ ./packages/shared/
COPY packages/tools/ ./packages/tools/
COPY apps/api/ ./apps/api/

# Fix workspace refs in copied source
RUN sed -i 's/"workspace:\*"/"*"/g' apps/api/package.json packages/tools/package.json

# Build packages
RUN cd packages/shared && npm run build
RUN cd packages/database && npm run build
RUN cd packages/tools && npm run build
RUN cd apps/api && npm run build

# Production image
FROM node:20-alpine

WORKDIR /app

# Copy built files and node_modules from builder
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/database/dist ./packages/database/dist
COPY --from=builder /app/packages/tools/dist ./packages/tools/dist
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./

EXPOSE 3001

CMD ["node", "apps/api/dist/index.js"]
