#!/bin/bash

# AI Cloud OS - Railway Deployment Script
# Usage: ./deploy.sh [environment]

set -e

ENVIRONMENT=${1:-production}
echo "🚀 Deploying AI Cloud OS to Railway ($ENVIRONMENT)..."

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check prerequisites
echo "📋 Checking prerequisites..."

if ! command -v railway &> /dev/null; then
    echo -e "${RED}❌ Railway CLI not found. Installing...${NC}"
    npm install -g @railway/cli
fi

if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ Node.js not found. Please install Node.js 20+${NC}"
    exit 1
fi

# Check if logged in
echo "🔐 Checking Railway authentication..."
if ! railway whoami &> /dev/null; then
    echo -e "${YELLOW}⚠️  Not logged in to Railway. Please login:${NC}"
    railway login
fi

# Link project if not already linked
if [ ! -f .railway/config.json ]; then
    echo "🔗 Linking Railway project..."
    railway link
fi

# Build packages
echo "📦 Building packages..."
npm run build:shared
npm run build:database
npm run build:tools

# Deploy services
echo "🚀 Deploying services..."

echo "  → Deploying API service..."
railway up --service api

echo "  → Deploying Worker service..."
railway up --service worker

echo "  → Deploying Web service..."
railway up --service web

# Run migrations
echo "🗄️  Running database migrations..."
cd packages/database
railway run --service api npx ts-node src/migrate.ts up
cd ../..

# Get service URLs
echo ""
echo -e "${GREEN}✅ Deployment complete!${NC}"
echo ""
echo "📊 Service URLs:"
railway status

echo ""
echo "📝 Next steps:"
echo "  1. Configure Stripe webhooks"
echo "  2. Set up S3 bucket policies"
echo "  3. Configure custom domain (optional)"
echo ""
echo -e "${GREEN}🎉 AI Cloud OS is now live!${NC}"
