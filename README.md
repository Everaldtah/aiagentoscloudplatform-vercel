# AI Cloud Operating System

> Virtual Linux servers powered by LLM reasoning. No VMs, no containers, no real compute - just AI agents with memory, filesystem, tools, and a terminal.

## Features

- **AI-Powered Virtual Servers**: Create agents that behave like Linux servers
- **Web Terminal**: Interactive terminal with xterm.js and WebSocket streaming
- **File System**: Virtual filesystem backed by S3-compatible storage
- **Cron Jobs**: Schedule recurring AI tasks
- **Security Tools**: Built-in vulnerability scanning and reputation checks
- **Web Tools**: HTTP requests, web scraping, DNS lookups
- **Billing & Usage**: Stripe integration with plan limits
- **Multi-tenant**: User accounts with JWT authentication

## Architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Web App   │────▶│  API (Fastify)│────▶│ PostgreSQL  │
│  (Next.js)  │     │             │     │  + pgvector │
└─────────────┘     └──────┬──────┘     └─────────────┘
                           │
                    ┌──────┴──────┐     ┌─────────────┐
                    │   Worker    │────▶│    Redis    │
                    │  (Bull MQ)  │     │   (Queues)  │
                    └──────┬──────┘     └─────────────┘
                           │
                    ┌──────┴──────┐     ┌─────────────┐
                    │    Tools    │────▶│  S3 Storage │
                    │  (AI Kernel)│     │             │
                    └─────────────┘     └─────────────┘
```

## Quick Start

### Prerequisites

- Node.js 20+
- PostgreSQL 15+ with pgvector extension
- Redis 7+
- S3-compatible storage (AWS S3, MinIO, etc.)
- OpenAI API key

### Local Development

1. **Clone and install dependencies:**
```bash
git clone <repo>
cd ai-cloud-os
npm install
```

2. **Set up environment variables:**
```bash
cp .env.example .env
# Edit .env with your credentials
```

3. **Run database migrations:**
```bash
npm run migrate
```

4. **Start development servers:**
```bash
npm run dev
```

This starts:
- API server on http://localhost:3001
- Web app on http://localhost:3000
- Worker process

### Railway Deployment

#### Step 1: Create Railway Project

```bash
# Install Railway CLI
npm install -g @railway/cli

# Login to Railway
railway login

# Create new project
railway init
```

#### Step 2: Provision Services

In Railway dashboard, create:

1. **PostgreSQL** (with pgvector extension)
2. **Redis**
3. **Empty services** for:
   - `api` - Backend API
   - `worker` - Queue worker
   - `web` - Frontend

#### Step 3: Configure Environment Variables

Set these in Railway dashboard for each service:

**API Service:**
```
NODE_ENV=production
PORT=3001
JWT_SECRET=<generate-random-string>
DATABASE_URL=${{Postgres.DATABASE_URL}}
REDIS_URL=${{Redis.REDIS_URL}}
OPENAI_API_KEY=<your-key>
AWS_ACCESS_KEY_ID=<your-key>
AWS_SECRET_ACCESS_KEY=<your-secret>
S3_BUCKET_NAME=aicloud-storage
STRIPE_SECRET_KEY=<your-key>
STRIPE_WEBHOOK_SECRET=<your-secret>
```

**Worker Service:**
```
NODE_ENV=production
DATABASE_URL=${{Postgres.DATABASE_URL}}
REDIS_URL=${{Redis.REDIS_URL}}
OPENAI_API_KEY=<your-key>
AWS_ACCESS_KEY_ID=<your-key>
AWS_SECRET_ACCESS_KEY=<your-secret>
S3_BUCKET_NAME=aicloud-storage
```

**Web Service:**
```
NODE_ENV=production
NEXT_PUBLIC_API_URL=https://<api-service>.up.railway.app
NEXT_PUBLIC_WS_URL=wss://<api-service>.up.railway.app
```

#### Step 4: Deploy

```bash
# Deploy from project root
railway up

# Or deploy specific services
railway up --service api
railway up --service worker
railway up --service web
```

#### Step 5: Run Migrations

```bash
# Connect to API service
railway connect api

# Run migrations
npm run migrate
```

#### Step 6: Configure Stripe Webhooks

In Stripe dashboard:
1. Go to Developers > Webhooks
2. Add endpoint: `https://<api-service>.up.railway.app/api/billing/webhook`
3. Select events:
   - `checkout.session.completed`
   - `invoice.payment_succeeded`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
4. Copy signing secret to `STRIPE_WEBHOOK_SECRET`

## API Documentation

### Authentication

```bash
# Sign up
POST /api/auth/signup
{
  "email": "user@example.com",
  "password": "password123",
  "name": "John Doe"
}

# Login
POST /api/auth/login
{
  "email": "user@example.com",
  "password": "password123"
}
```

### Agents

```bash
# List agents
GET /api/agents

# Create agent
POST /api/agents
{
  "name": "My Server",
  "description": "Development environment",
  "model": "gpt-4o-mini",
  "toolPermissions": ["filesystem:read", "web:http"]
}

# Get agent
GET /api/agents/:id

# Update agent
PATCH /api/agents/:id

# Delete agent
DELETE /api/agents/:id
```

### Terminal

```bash
# Execute command
POST /api/terminal/execute/:agentId
{
  "command": "ls -la",
  "commandType": "shell"
}

# Get command history
GET /api/terminal/history/:agentId?limit=50&offset=0

# WebSocket terminal
wss://api.example.com/ws/terminal/:agentId?token=<jwt>
```

### Files

```bash
# List files
GET /api/files/:agentId?path=/

# Upload file
POST /api/files/:agentId/upload
{
  "path": "/file.txt",
  "content": "base64-encoded-content",
  "mimeType": "text/plain"
}

# Delete file
DELETE /api/files/:agentId?path=/file.txt
```

### Cron Jobs

```bash
# List jobs
GET /api/cron/:agentId

# Create job
POST /api/cron/:agentId
{
  "name": "Daily Report",
  "schedule": "0 9 * * *",
  "command": "generate report"
}

# Update job
PATCH /api/cron/:agentId/:jobId

# Delete job
DELETE /api/cron/:agentId/:jobId

# Run now
POST /api/cron/:agentId/:jobId/run
```

### Billing

```bash
# Get subscription
GET /api/billing/subscription

# Get usage
GET /api/billing/usage

# Get plans
GET /api/billing/plans

# Create checkout
POST /api/billing/checkout
{
  "priceId": "price_xxx",
  "successUrl": "https://example.com/success",
  "cancelUrl": "https://example.com/cancel"
}

# Customer portal
POST /api/billing/portal
{
  "returnUrl": "https://example.com/billing"
}
```

## Available Tools

### Filesystem
- `fs_read` - Read file contents
- `fs_write` - Write to file
- `fs_list` - List directory contents
- `fs_delete` - Delete file/directory
- `fs_mkdir` - Create directory

### Web
- `web_http_request` - Make HTTP requests
- `web_scrape_page` - Scrape web pages
- `web_dns_lookup` - DNS lookups
- `web_ssl_check` - SSL certificate info

### Security
- `security_scan_vuln` - Vulnerability scanning
- `security_reputation_check` - Domain/IP reputation
- `security_sbom_parse` - SBOM analysis
- `security_hash_analyze` - File hash analysis

### Scheduler
- `scheduler_list_jobs` - List cron jobs
- `scheduler_add_job` - Add cron job
- `scheduler_remove_job` - Remove cron job
- `scheduler_run_job_now` - Execute job immediately

### Messaging
- `msg_webhook_call` - Send webhooks
- `msg_send_email` - Send emails (stub)
- `msg_slack_notify` - Slack notifications

## Project Structure

```
ai-cloud-os/
├── apps/
│   ├── api/              # Fastify backend API
│   ├── worker/           # Bull queue worker
│   └── web/              # Next.js frontend
├── packages/
│   ├── database/         # PostgreSQL client & migrations
│   ├── shared/           # Shared types & utilities
│   ├── tools/            # AI tool implementations
│   └── config/           # Shared configuration
├── infra/
│   └── railway.json      # Railway deployment config
├── .env.example          # Environment template
├── package.json          # Root package.json
└── README.md
```

## Database Schema

### Core Tables
- `users` - User accounts
- `sessions` - JWT refresh tokens
- `agents` - AI server instances
- `agent_runs` - Command execution logs
- `terminal_logs` - Terminal output chunks
- `tool_logs` - Tool execution logs
- `files` - Virtual filesystem metadata
- `cron_jobs` - Scheduled tasks
- `agent_memory` - Short-term conversation history
- `semantic_memory` - Long-term embeddings (pgvector)
- `usage_records` - Billing usage tracking
- `stripe_customers` - Stripe integration
- `audit_logs` - Security audit trail

## Security

- JWT authentication with refresh tokens
- Per-agent tool permission system
- Rate limiting on all endpoints
- Input validation with Zod
- SQL injection protection via parameterized queries
- Path traversal protection in filesystem tools
- Blocked localhost access in web tools
- Full audit logging

## License

MIT
