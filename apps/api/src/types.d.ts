import { JWTPayload } from '@aicloud/shared';

declare module '@fastify/jwt' {
    interface FastifyJWT {
        payload: JWTPayload;
        user: JWTPayload;
    }
}

declare module 'fastify' {
    interface FastifyRequest {
        user: JWTPayload;
    }
}
