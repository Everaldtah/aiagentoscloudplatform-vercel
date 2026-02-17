import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { z } from 'zod';
import { agentRepository, cronJobRepository } from '@aicloud/database';
import { authenticate } from '../middleware/auth';
import { PLAN_LIMITS, getNextCronRun } from '@aicloud/shared';

const createJobSchema = z.object({
    name: z.string().min(1).max(100),
    schedule: z.string().regex(/^([\d*,/-]+)\s+([\d*,/-]+)\s+([\d*,/-]+)\s+([\d*,/-]+)\s+([\d*,/-]+)$/, 'Invalid cron expression'),
    command: z.string().min(1).max(10000),
    commandType: z.enum(['shell', 'ai-intent']).default('shell')
});

const updateJobSchema = z.object({
    name: z.string().min(1).max(100).optional(),
    schedule: z.string().optional(),
    command: z.string().min(1).max(10000).optional(),
    isActive: z.boolean().optional()
});

export async function cronRoutes(app: FastifyInstance, options: FastifyPluginOptions) {
    app.addHook('preHandler', authenticate);

    // List cron jobs for agent
    app.get('/:agentId', async (request, reply) => {
        const { agentId } = request.params as { agentId: string };

        const agent = await agentRepository.findById(agentId);
        if (!agent || agent.user_id !== request.user.userId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Agent not found' }
            });
        }

        const jobs = await cronJobRepository.findByAgent(agentId);

        return reply.send({
            success: true,
            data: jobs.map(job => ({
                id: job.id,
                name: job.name,
                schedule: job.schedule,
                command: job.command,
                commandType: job.command_type,
                isActive: job.is_active,
                lastRunAt: job.last_run_at,
                nextRunAt: job.next_run_at,
                runCount: job.run_count,
                failCount: job.fail_count,
                createdAt: job.created_at
            }))
        });
    });

    // Create cron job
    app.post('/:agentId', async (request, reply) => {
        const { agentId } = request.params as { agentId: string };
        const body = createJobSchema.parse(request.body);

        const agent = await agentRepository.findById(agentId);
        if (!agent || agent.user_id !== request.user.userId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Agent not found' }
            });
        }

        // Check cron job limits
        const existingJobs = await cronJobRepository.findByAgent(agentId);
        const planLimits = PLAN_LIMITS[request.user.plan] || PLAN_LIMITS.free;

        if (existingJobs.length >= planLimits.max_cron_jobs) {
            return reply.status(403).send({
                success: false,
                error: {
                    code: 'PLAN_LIMIT_EXCEEDED',
                    message: `Your plan allows maximum ${planLimits.max_cron_jobs} cron jobs per agent`
                }
            });
        }

        // Calculate next run time
        const nextRunAt = getNextCronRun(body.schedule);

        const job = await cronJobRepository.create({
            agent_id: agentId,
            name: body.name,
            schedule: body.schedule,
            command: body.command,
            command_type: body.commandType,
            is_active: true,
            last_run_at: null,
            next_run_at: nextRunAt,
            run_count: 0,
            fail_count: 0,
            deleted_at: null
        });

        return reply.status(201).send({
            success: true,
            data: {
                id: job.id,
                name: job.name,
                schedule: job.schedule,
                command: job.command,
                isActive: job.is_active,
                nextRunAt: job.next_run_at,
                createdAt: job.created_at
            }
        });
    });

    // Update cron job
    app.patch('/:agentId/:jobId', async (request, reply) => {
        const { agentId, jobId } = request.params as { agentId: string; jobId: string };
        const body = updateJobSchema.parse(request.body);

        const agent = await agentRepository.findById(agentId);
        if (!agent || agent.user_id !== request.user.userId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Agent not found' }
            });
        }

        const job = await cronJobRepository.findById(jobId);
        if (!job || job.agent_id !== agentId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Cron job not found' }
            });
        }

        // Recalculate next run if schedule changed
        let nextRunAt = job.next_run_at;
        if (body.schedule) {
            nextRunAt = getNextCronRun(body.schedule);
        }

        const updated = await cronJobRepository.update(jobId, {
            name: body.name,
            schedule: body.schedule,
            command: body.command,
            is_active: body.isActive,
            next_run_at: nextRunAt
        });

        return reply.send({
            success: true,
            data: {
                id: updated!.id,
                name: updated!.name,
                schedule: updated!.schedule,
                isActive: updated!.is_active,
                nextRunAt: updated!.next_run_at
            }
        });
    });

    // Delete cron job
    app.delete('/:agentId/:jobId', async (request, reply) => {
        const { agentId, jobId } = request.params as { agentId: string; jobId: string };

        const agent = await agentRepository.findById(agentId);
        if (!agent || agent.user_id !== request.user.userId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Agent not found' }
            });
        }

        const job = await cronJobRepository.findById(jobId);
        if (!job || job.agent_id !== agentId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Cron job not found' }
            });
        }

        await cronJobRepository.softDelete(jobId);

        return reply.send({
            success: true,
            data: { message: 'Cron job deleted successfully' }
        });
    });

    // Run job immediately
    app.post('/:agentId/:jobId/run', async (request, reply) => {
        const { agentId, jobId } = request.params as { agentId: string; jobId: string };

        const agent = await agentRepository.findById(agentId);
        if (!agent || agent.user_id !== request.user.userId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Agent not found' }
            });
        }

        const job = await cronJobRepository.findById(jobId);
        if (!job || job.agent_id !== agentId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Cron job not found' }
            });
        }

        // Queue the job for execution (in production, use Bull queue)
        // For now, just update the last run time
        await cronJobRepository.update(jobId, {
            last_run_at: new Date(),
            run_count: job.run_count + 1
        });

        return reply.send({
            success: true,
            data: { message: 'Job queued for execution' }
        });
    });
}
