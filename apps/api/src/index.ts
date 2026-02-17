import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import dotenv from 'dotenv';

import { authRoutes } from './routes/auth';
import { agentRoutes } from './routes/agents';
import { terminalRoutes } from './routes/terminal';
import { fileRoutes } from './routes/files';
import { billingRoutes } from './routes/billing';
import { cronRoutes } from './routes/cron';
import { wsTerminalHandler } from './routes/ws-terminal';

dotenv.config();

const app = Fastify({
    logger: {
        level: process.env.LOG_LEVEL || 'info',
        transport: process.env.NODE_ENV === 'development' ? {
            target: 'pino-pretty',
            options: {
                translateTime: 'HH:MM:ss Z',
                ignore: 'pid,hostname'
            }
        } : undefined
    }
});

// Register plugins
async function registerPlugins() {
    // CORS
    await app.register(cors, {
        origin: process.env.FRONTEND_URL || 'http://localhost:3000',
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
        allowedHeaders: ['Content-Type', 'Authorization']
    });

    // JWT
    await app.register(jwt, {
        secret: process.env.JWT_SECRET || 'your-secret-key-change-in-production',
        sign: {
            expiresIn: '15m'
        }
    });

    // Rate limiting
    await app.register(rateLimit, {
        max: 100,
        timeWindow: '1 minute',
        keyGenerator: (req) => req.ip,
        errorResponseBuilder: (req, context) => ({
            statusCode: 429,
            error: 'Too Many Requests',
            message: `Rate limit exceeded. Try again in ${context.after}`,
            retryAfter: context.after
        })
    });

    // WebSocket
    await app.register(websocket);
}

// Register routes
async function registerRoutes() {
    // Health check
    app.get('/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }));

    // API routes
    await app.register(authRoutes, { prefix: '/api/auth' });
    await app.register(agentRoutes, { prefix: '/api/agents' });
    await app.register(terminalRoutes, { prefix: '/api/terminal' });
    await app.register(fileRoutes, { prefix: '/api/files' });
    await app.register(billingRoutes, { prefix: '/api/billing' });
    await app.register(cronRoutes, { prefix: '/api/cron' });

    // WebSocket terminal
    await app.register(wsTerminalHandler, { prefix: '/ws/terminal' });
}

// Error handler
app.setErrorHandler((error, request, reply) => {
    app.log.error(error);
    
    reply.status(error.statusCode || 500).send({
        success: false,
        error: {
            code: error.code || 'INTERNAL_ERROR',
            message: error.message || 'Internal server error'
        }
    });
});

// Not found handler
app.setNotFoundHandler((request, reply) => {
    reply.status(404).send({
        success: false,
        error: {
            code: 'NOT_FOUND',
            message: `Route ${request.method} ${request.url} not found`
        }
    });
});

// Start server
async function start() {
    try {
        await registerPlugins();
        await registerRoutes();

        const port = parseInt(process.env.PORT || '3001');
        const host = process.env.HOST || '0.0.0.0';

        await app.listen({ port, host });
        app.log.info(`Server listening on ${host}:${port}`);
    } catch (err) {
        app.log.error(err);
        process.exit(1);
    }
}

start();

export { app };
