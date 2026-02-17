import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { z } from 'zod';
import { agentRepository, fileRepository } from '@aicloud/database';
import { authenticate } from '../middleware/auth';
import { getFileUrl, uploadFile } from '@aicloud/tools';
import { PLAN_LIMITS } from '@aicloud/shared';

const listFilesSchema = z.object({
    path: z.string().default('/')
});

const uploadSchema = z.object({
    path: z.string(),
    content: z.string(), // Base64 encoded
    mimeType: z.string().default('application/octet-stream')
});

export async function fileRoutes(app: FastifyInstance, options: FastifyPluginOptions) {
    app.addHook('preHandler', authenticate);

    // List files
    app.get('/:agentId', async (request, reply) => {
        const { agentId } = request.params as { agentId: string };
        const query = listFilesSchema.parse(request.query);

        const agent = await agentRepository.findById(agentId);
        if (!agent || agent.user_id !== request.user.userId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Agent not found' }
            });
        }

        const files = await fileRepository.findByAgentAndParent(agentId, query.path);

        return reply.send({
            success: true,
            data: files.map(f => ({
                id: f.id,
                path: f.path,
                name: f.name,
                size: f.size_bytes,
                isDirectory: f.is_directory,
                mimeType: f.mime_type,
                modifiedAt: f.updated_at
            }))
        });
    });

    // Get file content
    app.get('/:agentId/content', async (request, reply) => {
        const { agentId } = request.params as { agentId: string };
        const { path } = request.query as { path: string };

        if (!path) {
            return reply.status(400).send({
                success: false,
                error: { code: 'BAD_REQUEST', message: 'Path is required' }
            });
        }

        const agent = await agentRepository.findById(agentId);
        if (!agent || agent.user_id !== request.user.userId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Agent not found' }
            });
        }

        try {
            const url = await getFileUrl(agentId, path, 300); // 5 minute expiry
            return reply.send({
                success: true,
                data: { url, path }
            });
        } catch (error: any) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'File not found' }
            });
        }
    });

    // Upload file
    app.post('/:agentId/upload', async (request, reply) => {
        const { agentId } = request.params as { agentId: string };
        const body = uploadSchema.parse(request.body);

        const agent = await agentRepository.findById(agentId);
        if (!agent || agent.user_id !== request.user.userId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Agent not found' }
            });
        }

        // Check storage limits
        const planLimits = PLAN_LIMITS[request.user.plan] || PLAN_LIMITS.free;
        const content = Buffer.from(body.content, 'base64');
        const fileSizeMb = content.length / 1024 / 1024;

        if (fileSizeMb > planLimits.max_file_size_mb) {
            return reply.status(413).send({
                success: false,
                error: {
                    code: 'FILE_TOO_LARGE',
                    message: `File exceeds maximum size of ${planLimits.max_file_size_mb}MB`
                }
            });
        }

        if (agent.storage_used_mb + fileSizeMb > agent.storage_quota_mb) {
            return reply.status(413).send({
                success: false,
                error: {
                    code: 'STORAGE_QUOTA_EXCEEDED',
                    message: 'Storage quota exceeded'
                }
            });
        }

        // Upload to S3
        await uploadFile(agentId, body.path, content, body.mimeType);

        // Update database
        const fileName = body.path.split('/').pop() || 'unnamed';
        const parentPath = body.path.split('/').slice(0, -1).join('/') || '/';

        const existingFile = await fileRepository.findByAgentAndPath(agentId, body.path);
        if (existingFile) {
            await fileRepository.update(existingFile.id, {
                size_bytes: content.length,
                updated_at: new Date()
            });
        } else {
            await fileRepository.create({
                agent_id: agentId,
                path: body.path,
                name: fileName,
                size_bytes: content.length,
                mime_type: body.mimeType,
                is_directory: false,
                parent_path: parentPath,
                s3_key: `agents/${agentId}/${body.path}`,
                checksum: null,
                metadata: {},
                deleted_at: null
            });
        }

        // Update agent storage
        await agentRepository.incrementStorage(agentId, content.length);

        return reply.status(201).send({
            success: true,
            data: {
                path: body.path,
                size: content.length,
                mimeType: body.mimeType
            }
        });
    });

    // Delete file
    app.delete('/:agentId', async (request, reply) => {
        const { agentId } = request.params as { agentId: string };
        const { path } = request.query as { path: string };

        if (!path) {
            return reply.status(400).send({
                success: false,
                error: { code: 'BAD_REQUEST', message: 'Path is required' }
            });
        }

        const agent = await agentRepository.findById(agentId);
        if (!agent || agent.user_id !== request.user.userId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Agent not found' }
            });
        }

        await fileRepository.deleteByPath(agentId, path);

        return reply.send({
            success: true,
            data: { message: 'File deleted successfully' }
        });
    });

    // Create directory
    app.post('/:agentId/mkdir', async (request, reply) => {
        const { agentId } = request.params as { agentId: string };
        const { path } = request.body as { path: string };

        if (!path) {
            return reply.status(400).send({
                success: false,
                error: { code: 'BAD_REQUEST', message: 'Path is required' }
            });
        }

        const agent = await agentRepository.findById(agentId);
        if (!agent || agent.user_id !== request.user.userId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Agent not found' }
            });
        }

        const dirName = path.split('/').pop() || 'unnamed';
        const parentPath = path.split('/').slice(0, -1).join('/') || '/';

        await fileRepository.create({
            agent_id: agentId,
            path,
            name: dirName,
            size_bytes: 0,
            mime_type: 'directory',
            is_directory: true,
            parent_path: parentPath,
            s3_key: null,
            checksum: null,
            metadata: {},
            deleted_at: null
        });

        return reply.status(201).send({
            success: true,
            data: { path, created: true }
        });
    });
}
