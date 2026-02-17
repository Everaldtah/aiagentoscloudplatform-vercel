import { FastifyRequest, FastifyReply } from 'fastify';
import { JWTPayload } from '@aicloud/shared';
import { db, userRepository } from '@aicloud/database';

declare module 'fastify' {
    interface FastifyRequest {
        user: JWTPayload;
    }
}

export async function authenticate(request: FastifyRequest, reply: FastifyReply) {
    try {
        const authHeader = request.headers.authorization;
        
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            reply.status(401).send({
                success: false,
                error: {
                    code: 'UNAUTHORIZED',
                    message: 'Missing or invalid authorization header'
                }
            });
            return;
        }

        const token = authHeader.substring(7);
        const decoded = await request.server.jwt.verify<JWTPayload>(token);
        
        // Verify user still exists and is active
        const user = await userRepository.findById(decoded.userId);
        if (!user || user.deleted_at) {
            reply.status(401).send({
                success: false,
                error: {
                    code: 'UNAUTHORIZED',
                    message: 'User not found or deactivated'
                }
            });
            return;
        }

        request.user = decoded;
    } catch (err) {
        reply.status(401).send({
            success: false,
            error: {
                code: 'UNAUTHORIZED',
                message: 'Invalid or expired token'
            }
        });
    }
}

export async function optionalAuth(request: FastifyRequest, reply: FastifyReply) {
    try {
        const authHeader = request.headers.authorization;
        
        if (authHeader && authHeader.startsWith('Bearer ')) {
            const token = authHeader.substring(7);
            const decoded = await request.server.jwt.verify<JWTPayload>(token);
            request.user = decoded;
        }
    } catch {
        // Optional auth, ignore errors
    }
}
