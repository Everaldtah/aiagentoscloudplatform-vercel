import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db, userRepository, sessionRepository } from '@aicloud/database';
import { PLAN_LIMITS, isValidEmail } from '@aicloud/shared';

const signupSchema = z.object({
    email: z.string().email(),
    password: z.string().min(8),
    name: z.string().optional()
});

const loginSchema = z.object({
    email: z.string().email(),
    password: z.string()
});

const refreshSchema = z.object({
    refreshToken: z.string()
});

export async function authRoutes(app: FastifyInstance, options: FastifyPluginOptions) {
    // Signup
    app.post('/signup', {
        config: {
            rateLimit: {
                max: 5,
                timeWindow: '5 minutes'
            }
        }
    }, async (request, reply) => {
        const body = signupSchema.parse(request.body);
        
        // Check if user exists
        const existingUser = await userRepository.findByEmail(body.email);
        if (existingUser) {
            return reply.status(409).send({
                success: false,
                error: {
                    code: 'USER_EXISTS',
                    message: 'User with this email already exists'
                }
            });
        }

        // Hash password
        const passwordHash = await bcrypt.hash(body.password, 12);

        // Create user
        const user = await userRepository.create({
            email: body.email,
            password_hash: passwordHash,
            name: body.name || null,
            plan: 'free',
            plan_limits: PLAN_LIMITS.free,
            email_verified: false,
            stripe_customer_id: null,
            stripe_subscription_id: null,
            subscription_status: 'inactive',
            subscription_current_period_end: null,
            deleted_at: null
        });

        // Generate tokens
        const accessToken = app.jwt.sign({
            userId: user.id,
            email: user.email,
            plan: user.plan
        });

        const refreshToken = crypto.randomUUID();
        const refreshExpiresAt = new Date();
        refreshExpiresAt.setDate(refreshExpiresAt.getDate() + 7); // 7 days

        await sessionRepository.create(user.id, refreshToken, refreshExpiresAt);

        return reply.status(201).send({
            success: true,
            data: {
                user: {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    plan: user.plan
                },
                tokens: {
                    accessToken,
                    refreshToken,
                    expiresIn: 900 // 15 minutes
                }
            }
        });
    });

    // Login
    app.post('/login', {
        config: {
            rateLimit: {
                max: 10,
                timeWindow: '5 minutes'
            }
        }
    }, async (request, reply) => {
        const body = loginSchema.parse(request.body);

        // Find user
        const user = await userRepository.findByEmail(body.email);
        if (!user) {
            return reply.status(401).send({
                success: false,
                error: {
                    code: 'INVALID_CREDENTIALS',
                    message: 'Invalid email or password'
                }
            });
        }

        // Verify password
        const validPassword = await bcrypt.compare(body.password, user.password_hash);
        if (!validPassword) {
            return reply.status(401).send({
                success: false,
                error: {
                    code: 'INVALID_CREDENTIALS',
                    message: 'Invalid email or password'
                }
            });
        }

        // Generate tokens
        const accessToken = app.jwt.sign({
            userId: user.id,
            email: user.email,
            plan: user.plan
        });

        const refreshToken = crypto.randomUUID();
        const refreshExpiresAt = new Date();
        refreshExpiresAt.setDate(refreshExpiresAt.getDate() + 7);

        await sessionRepository.create(user.id, refreshToken, refreshExpiresAt);

        return reply.send({
            success: true,
            data: {
                user: {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    plan: user.plan
                },
                tokens: {
                    accessToken,
                    refreshToken,
                    expiresIn: 900
                }
            }
        });
    });

    // Refresh token
    app.post('/refresh', async (request, reply) => {
        const body = refreshSchema.parse(request.body);

        const session = await sessionRepository.findByToken(body.refreshToken);
        if (!session || new Date(session.expires_at) < new Date()) {
            return reply.status(401).send({
                success: false,
                error: {
                    code: 'INVALID_REFRESH_TOKEN',
                    message: 'Invalid or expired refresh token'
                }
            });
        }

        // Get user
        const user = await userRepository.findById(session.user_id);
        if (!user) {
            return reply.status(401).send({
                success: false,
                error: {
                    code: 'USER_NOT_FOUND',
                    message: 'User not found'
                }
            });
        }

        // Generate new access token
        const accessToken = app.jwt.sign({
            userId: user.id,
            email: user.email,
            plan: user.plan
        });

        return reply.send({
            success: true,
            data: {
                accessToken,
                expiresIn: 900
            }
        });
    });

    // Logout
    app.post('/logout', async (request, reply) => {
        const body = refreshSchema.parse(request.body);
        await sessionRepository.revoke(body.refreshToken);

        return reply.send({
            success: true,
            data: { message: 'Logged out successfully' }
        });
    });

    // Logout all sessions
    app.post('/logout-all', async (request, reply) => {
        const authHeader = request.headers.authorization;
        if (!authHeader?.startsWith('Bearer ')) {
            return reply.status(401).send({
                success: false,
                error: { code: 'UNAUTHORIZED', message: 'Missing token' }
            });
        }

        const decoded = await request.server.jwt.verify<{ userId: string }>(
            authHeader.substring(7)
        );

        await sessionRepository.revokeAllForUser(decoded.userId);

        return reply.send({
            success: true,
            data: { message: 'All sessions logged out' }
        });
    });
}
