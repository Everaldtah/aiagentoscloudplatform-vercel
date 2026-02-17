import Queue from 'bull';
import dotenv from 'dotenv';
import { cronJobRepository, agentRepository, agentRunRepository, db } from '@aicloud/database';
import { LLMKernel } from './processors/llm-processor';

dotenv.config();

// Redis configuration
const redisConfig = {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD
};

// Define queues
export const commandQueue = new Queue('command-execution', {
    redis: redisConfig,
    defaultJobOptions: {
        attempts: 3,
        backoff: {
            type: 'exponential',
            delay: 5000
        },
        removeOnComplete: 100,
        removeOnFail: 50
    }
});

export const cronQueue = new Queue('cron-jobs', {
    redis: redisConfig,
    defaultJobOptions: {
        attempts: 2,
        backoff: {
            type: 'fixed',
            delay: 10000
        }
    }
});

export const webhookQueue = new Queue('webhooks', {
    redis: redisConfig,
    defaultJobOptions: {
        attempts: 5,
        backoff: {
            type: 'exponential',
            delay: 60000
        }
    }
});

// Command execution processor
commandQueue.process('execute-command', async (job) => {
    const { agentId, userId, command, commandType, sessionId } = job.data;

    console.log(`[Command] Executing for agent ${agentId}: ${command.substring(0, 50)}...`);

    const agent = await agentRepository.findById(agentId);
    if (!agent) {
        throw new Error('Agent not found');
    }

    const context = {
        agentId,
        userId,
        sessionId,
        runId: job.id?.toString() || '',
        systemPrompt: agent.system_prompt,
        model: agent.model,
        toolPermissions: agent.tool_permissions
    };

    const kernel = new LLMKernel(context);
    const result = await kernel.execute(command, commandType);

    return result;
});

// Cron job processor
cronQueue.process('execute-cron', async (job) => {
    const { jobId, agentId, command, commandType } = job.data;

    console.log(`[Cron] Executing job ${jobId} for agent ${agentId}`);

    const agent = await agentRepository.findById(agentId);
    if (!agent) {
        throw new Error('Agent not found');
    }

    // Update last run time
    const cronJob = await cronJobRepository.findById(jobId);
    if (cronJob) {
        await cronJobRepository.update(jobId, {
            last_run_at: new Date(),
            run_count: cronJob.run_count + 1
        });
    }

    const context = {
        agentId,
        userId: agent.user_id,
        sessionId: `cron-${jobId}`,
        runId: job.id?.toString() || '',
        systemPrompt: agent.system_prompt,
        model: agent.model,
        toolPermissions: agent.tool_permissions
    };

    const kernel = new LLMKernel(context);
    
    try {
        const result = await kernel.execute(command, commandType);
        
        // Calculate next run
        if (cronJob) {
            const { getNextCronRun } = await import('@aicloud/shared');
            const nextRunAt = getNextCronRun(cronJob.schedule);
            await cronJobRepository.update(jobId, { next_run_at: nextRunAt });
        }

        return result;
    } catch (error: any) {
        // Increment fail count
        if (cronJob) {
            await cronJobRepository.update(jobId, {
                fail_count: cronJob.fail_count + 1
            });
        }
        throw error;
    }
});

// Webhook processor
webhookQueue.process('send-webhook', async (job) => {
    const { url, method, headers, payload } = job.data;

    console.log(`[Webhook] Sending to ${url}`);

    const axios = (await import('axios')).default;
    
    try {
        const response = await axios({
            url,
            method,
            headers: {
                'User-Agent': 'AI-Cloud-OS/1.0',
                'Content-Type': 'application/json',
                ...headers
            },
            data: payload,
            timeout: 30000,
            validateStatus: () => true
        });

        if (response.status >= 400) {
            throw new Error(`Webhook failed with status ${response.status}`);
        }

        return {
            success: true,
            status: response.status,
            response: response.data
        };
    } catch (error: any) {
        throw new Error(`Webhook failed: ${error.message}`);
    }
});

// Cron scheduler - runs every minute
async function scheduleCronJobs() {
    try {
        const dueJobs = await cronJobRepository.findActiveDue();
        
        for (const job of dueJobs) {
            // Check if already queued
            const existingJobs = await cronQueue.getJobs(['waiting', 'active', 'delayed']);
            const alreadyQueued = existingJobs.some(j => 
                j.data.jobId === job.id && j.data.agentId === job.agent_id
            );

            if (!alreadyQueued) {
                await cronQueue.add('execute-cron', {
                    jobId: job.id,
                    agentId: job.agent_id,
                    command: job.command,
                    commandType: job.command_type
                }, {
                    jobId: `cron-${job.id}-${Date.now()}`
                });

                console.log(`[Scheduler] Queued cron job ${job.id}: ${job.name}`);
            }
        }
    } catch (error) {
        console.error('[Scheduler] Error scheduling jobs:', error);
    }
}

// Event handlers
commandQueue.on('completed', (job, result) => {
    console.log(`[Command] Job ${job.id} completed`);
});

commandQueue.on('failed', (job, err) => {
    console.error(`[Command] Job ${job.id} failed:`, err.message);
});

cronQueue.on('completed', (job, result) => {
    console.log(`[Cron] Job ${job.id} completed`);
});

cronQueue.on('failed', (job, err) => {
    console.error(`[Cron] Job ${job.id} failed:`, err.message);
});

webhookQueue.on('completed', (job, result) => {
    console.log(`[Webhook] Job ${job.id} completed`);
});

webhookQueue.on('failed', (job, err) => {
    console.error(`[Webhook] Job ${job.id} failed:`, err.message);
});

// Start scheduler
setInterval(scheduleCronJobs, 60000); // Run every minute
scheduleCronJobs(); // Run immediately

console.log('[Worker] Started and listening for jobs...');

// Graceful shutdown
process.on('SIGTERM', async () => {
    console.log('[Worker] Shutting down...');
    await commandQueue.close();
    await cronQueue.close();
    await webhookQueue.close();
    await db.close();
    process.exit(0);
});

process.on('SIGINT', async () => {
    console.log('[Worker] Shutting down...');
    await commandQueue.close();
    await cronQueue.close();
    await webhookQueue.close();
    await db.close();
    process.exit(0);
});
