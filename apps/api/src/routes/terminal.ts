import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { z } from 'zod';
import { agentRepository, agentRunRepository } from '@aicloud/database';
import { authenticate } from '../middleware/auth';
import { LLMKernel } from '../services/llm-kernel';
import { generateSessionId } from '@aicloud/shared';

const executeSchema = z.object({
    command: z.string().min(1).max(10000),
    sessionId: z.string().optional(),
    commandType: z.enum(['shell', 'ai-intent', 'natural-language']).default('shell')
});

const getLogsSchema = z.object({
    limit: z.string().optional().default('50'),
    offset: z.string().optional().default('0'),
    sessionId: z.string().optional()
});

export async function terminalRoutes(app: FastifyInstance, options: FastifyPluginOptions) {
    app.addHook('preHandler', authenticate);

    // Execute command
    app.post('/execute/:agentId', async (request, reply) => {
        const { agentId } = request.params as { agentId: string };
        const body = executeSchema.parse(request.body);

        // Get agent
        const agent = await agentRepository.findById(agentId);
        if (!agent || agent.user_id !== request.user.userId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Agent not found' }
            });
        }

        // Update agent status
        await agentRepository.update(agentId, { 
            status: 'running',
            last_active_at: new Date()
        });

        const sessionId = body.sessionId || generateSessionId();

        // Create execution context
        const context = {
            agentId,
            userId: request.user.userId,
            sessionId,
            runId: '', // Will be set by kernel
            systemPrompt: agent.system_prompt,
            model: agent.model,
            toolPermissions: agent.tool_permissions
        };

        // Execute via LLM kernel
        const kernel = new LLMKernel(context, {
            temperature: 0.7
        });

        const result = await kernel.execute(body.command, body.commandType);

        return reply.send({
            success: result.success,
            data: {
                output: result.output,
                sessionId,
                tokens: result.tokens,
                toolCalls: result.toolCalls
            },
            error: result.error ? {
                code: 'EXECUTION_ERROR',
                message: result.error
            } : undefined
        });
    });

    // Get command history for session
    app.get('/history/:agentId', async (request, reply) => {
        const { agentId } = request.params as { agentId: string };
        const query = getLogsSchema.parse(request.query);

        const agent = await agentRepository.findById(agentId);
        if (!agent || agent.user_id !== request.user.userId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Agent not found' }
            });
        }

        const runs = await agentRunRepository.findBySession(query.sessionId || agentId);
        const limited = runs.slice(
            parseInt(query.offset),
            parseInt(query.offset) + parseInt(query.limit)
        );

        return reply.send({
            success: true,
            data: limited.map(run => ({
                id: run.id,
                command: run.command,
                commandType: run.command_type,
                status: run.status,
                tokens: {
                    input: run.input_tokens,
                    output: run.output_tokens,
                    total: run.total_tokens
                },
                startedAt: run.started_at,
                completedAt: run.completed_at,
                error: run.error_message
            })),
            meta: {
                total: runs.length,
                limit: parseInt(query.limit),
                offset: parseInt(query.offset)
            }
        });
    });

    // Get session list for agent
    app.get('/sessions/:agentId', async (request, reply) => {
        const { agentId } = request.params as { agentId: string };

        const agent = await agentRepository.findById(agentId);
        if (!agent || agent.user_id !== request.user.userId) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'Agent not found' }
            });
        }

        const { db } = await import('@aicloud/database');
        const result = await db.query(
            `SELECT DISTINCT session_id, 
                    MIN(started_at) as created_at,
                    MAX(started_at) as last_activity,
                    COUNT(*) as command_count
             FROM agent_runs 
             WHERE agent_id = $1 
             GROUP BY session_id
             ORDER BY last_activity DESC`,
            [agentId]
        );

        return reply.send({
            success: true,
            data: result.rows.map(row => ({
                sessionId: row.session_id,
                createdAt: row.created_at,
                lastActivity: row.last_activity,
                commandCount: parseInt(row.command_count)
            }))
        });
    });

    // Parse command (for client-side preview)
    app.post('/parse', async (request, reply) => {
        const { command } = z.object({ command: z.string() }).parse(request.body);

        // Simple command parsing logic
        const trimmed = command.trim().toLowerCase();
        const parts = trimmed.split(/\s+/);
        const cmd = parts[0];

        // Deterministic commands (no LLM needed)
        const deterministicCommands = [
            'ls', 'cd', 'pwd', 'cat', 'mkdir', 'rm', 'mv', 'cp',
            'jobs', 'ps', 'kill', 'cron', 'agent', 'help', 'clear'
        ];

        // AI-intent commands
        const aiIntentCommands = [
            'scan', 'check', 'monitor', 'analyze', 'summarise', 'summarize',
            'reputation', 'vuln', 'vulnerability'
        ];

        let commandType: 'deterministic' | 'ai-intent' | 'natural-language';

        if (deterministicCommands.includes(cmd)) {
            commandType = 'deterministic';
        } else if (aiIntentCommands.some(ic => cmd.includes(ic) || trimmed.includes(ic))) {
            commandType = 'ai-intent';
        } else {
            commandType = 'natural-language';
        }

        return reply.send({
            success: true,
            data: {
                command,
                type: commandType,
                parsed: {
                    command: cmd,
                    args: parts.slice(1)
                }
            }
        });
    });
}
