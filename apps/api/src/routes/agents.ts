import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { z } from 'zod';
import { agentRepository, usageRepository } from '@aicloud/database';
import { authenticate } from '../middleware/auth';
import { generateSlug, PLAN_LIMITS, getCurrentBillingPeriod, AVAILABLE_MODELS } from '@aicloud/shared';

// Custom validator for model IDs
const validModel = z.string().refine(
    (val) => AVAILABLE_MODELS.some((m) => m.id === val),
    {
        message: `Invalid model. Must be one of: ${AVAILABLE_MODELS.map((m) => m.id).join(', ')}`
    }
);

const createAgentSchema = z.object({
    name: z.string().min(1).max(100),
    description: z.string().max(500).optional(),
    systemPrompt: z.string().max(10000).optional(),
    model: validModel.default('gpt-4o-mini'),
    toolPermissions: z.array(z.string()).optional()
});

const updateAgentSchema = z.object({
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(500).optional(),
    systemPrompt: z.string().max(10000).optional(),
    model: validModel.optional(),
    toolPermissions: z.array(z.string()).optional(),
    status: z.enum(['running', 'stopped', 'paused']).optional()
});

export async function agentRoutes(app: FastifyInstance, options: FastifyPluginOptions) {
    // Apply auth middleware to all routes
    app.addHook('preHandler', authenticate);

    // List agents
    app.get('/', async (request, reply) => {
        const agents = await agentRepository.findByUser(request.user.userId);
        
        return reply.send({
            success: true,
            data: agents.map(agent => ({
                id: agent.id,
                name: agent.name,
                slug: agent.slug,
                description: agent.description,
                model: agent.model,
                status: agent.status,
                storageUsedMb: agent.storage_used_mb,
                storageQuotaMb: agent.storage_quota_mb,
                createdAt: agent.created_at,
                lastActiveAt: agent.last_active_at
            }))
        });
    });

    // Get agent by ID
    app.get('/:id', async (request, reply) => {
        const { id } = request.params as { id: string };
        
        const agent = await agentRepository.findById(id);
        if (!agent || agent.user_id !== request.user.userId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Agent not found' }
            });
        }

        return reply.send({
            success: true,
            data: {
                id: agent.id,
                name: agent.name,
                slug: agent.slug,
                description: agent.description,
                systemPrompt: agent.system_prompt,
                model: agent.model,
                toolPermissions: agent.tool_permissions,
                memoryQuotaMb: agent.memory_quota_mb,
                storageQuotaMb: agent.storage_quota_mb,
                storageUsedMb: agent.storage_used_mb,
                status: agent.status,
                metadata: agent.metadata,
                createdAt: agent.created_at,
                lastActiveAt: agent.last_active_at
            }
        });
    });

    // Create agent
    app.post('/', async (request, reply) => {
        const body = createAgentSchema.parse(request.body);

        // Check plan limits
        const existingAgents = await agentRepository.findByUser(request.user.userId);
        const planLimits = PLAN_LIMITS[request.user.plan] || PLAN_LIMITS.free;
        
        if (existingAgents.length >= planLimits.max_agents) {
            return reply.status(403).send({
                success: false,
                error: {
                    code: 'PLAN_LIMIT_EXCEEDED',
                    message: `Your plan allows maximum ${planLimits.max_agents} agents`
                }
            });
        }

        const slug = generateSlug(body.name);
        
        const agent = await agentRepository.create({
            user_id: request.user.userId,
            name: body.name,
            slug,
            description: body.description || null,
            system_prompt: body.systemPrompt || 'You are an AI-powered virtual Linux server. Respond to commands as a Linux system would.',
            model: body.model,
            tool_permissions: body.toolPermissions || ['filesystem:read', 'filesystem:write', 'web:http', 'scheduler:cron'],
            memory_quota_mb: 512,
            storage_quota_mb: planLimits.max_storage_mb / planLimits.max_agents,
            storage_used_mb: 0,
            status: 'stopped',
            last_active_at: null,
            metadata: {},
            deleted_at: null
        });

        return reply.status(201).send({
            success: true,
            data: {
                id: agent.id,
                name: agent.name,
                slug: agent.slug,
                status: agent.status,
                createdAt: agent.created_at
            }
        });
    });

    // Update agent
    app.patch('/:id', async (request, reply) => {
        const { id } = request.params as { id: string };
        const body = updateAgentSchema.parse(request.body);

        const agent = await agentRepository.findById(id);
        if (!agent || agent.user_id !== request.user.userId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Agent not found' }
            });
        }

        const updated = await agentRepository.update(id, {
            name: body.name,
            description: body.description,
            system_prompt: body.systemPrompt,
            model: body.model,
            tool_permissions: body.toolPermissions,
            status: body.status
        });

        return reply.send({
            success: true,
            data: {
                id: updated!.id,
                name: updated!.name,
                status: updated!.status,
                updatedAt: updated!.updated_at
            }
        });
    });

    // Delete agent
    app.delete('/:id', async (request, reply) => {
        const { id } = request.params as { id: string };

        const agent = await agentRepository.findById(id);
        if (!agent || agent.user_id !== request.user.userId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Agent not found' }
            });
        }

        await agentRepository.softDelete(id);

        return reply.send({
            success: true,
            data: { message: 'Agent deleted successfully' }
        });
    });

    // Get agent stats
    app.get('/:id/stats', async (request, reply) => {
        const { id } = request.params as { id: string };

        const agent = await agentRepository.findById(id);
        if (!agent || agent.user_id !== request.user.userId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Agent not found' }
            });
        }

        const billingPeriod = getCurrentBillingPeriod();
        const usage = await usageRepository.getUserSummary(request.user.userId, billingPeriod);

        return reply.send({
            success: true,
            data: {
                agentId: id,
                storageUsedMb: agent.storage_used_mb,
                storageQuotaMb: agent.storage_quota_mb,
                tokensUsed: usage.tokens || 0,
                toolExecutions: usage.compute || 0,
                billingPeriod
            }
        });
    });
}
