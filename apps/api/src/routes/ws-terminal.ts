import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { WebSocket } from '@fastify/websocket';
import { agentRepository } from '@aicloud/database';
import { LLMKernel } from '../services/llm-kernel';
import { generateSessionId } from '@aicloud/shared';

interface TerminalSession {
    sessionId: string;
    agentId: string;
    userId: string;
    ws: WebSocket;
    lastActivity: Date;
}

// In-memory session store (use Redis in production)
const sessions = new Map<string, TerminalSession>();

export async function wsTerminalHandler(app: FastifyInstance, options: FastifyPluginOptions) {
    app.get('/:agentId', { websocket: true }, async (connection, req) => {
        const { agentId } = req.params as { agentId: string };
        
        // Get token from query params
        const url = new URL(req.url, `http://${req.headers.host}`);
        const token = url.searchParams.get('token');

        if (!token) {
            connection.socket.close(4001, 'Missing token');
            return;
        }

        // Verify token
        let userId: string;
        try {
            const decoded = await app.jwt.verify<{ userId: string }>(token);
            userId = decoded.userId;
        } catch {
            connection.socket.close(4002, 'Invalid token');
            return;
        }

        // Verify agent access
        const agent = await agentRepository.findById(agentId);
        if (!agent || agent.user_id !== userId) {
            connection.socket.close(4004, 'Agent not found');
            return;
        }

        const sessionId = generateSessionId();
        
        // Store session
        const session: TerminalSession = {
            sessionId,
            agentId,
            userId,
            ws: connection.socket,
            lastActivity: new Date()
        };
        sessions.set(sessionId, session);

        // Send session info
        connection.socket.send(JSON.stringify({
            type: 'system',
            data: {
                sessionId,
                agent: {
                    id: agent.id,
                    name: agent.name,
                    status: agent.status
                }
            }
        }));

        // Handle messages
        connection.socket.on('message', async (message: Buffer) => {
            try {
                const data = JSON.parse(message.toString());
                session.lastActivity = new Date();

                if (data.type === 'input') {
                    const command = data.data;

                    // Send acknowledgment
                    connection.socket.send(JSON.stringify({
                        type: 'system',
                        data: { processing: true }
                    }));

                    // Update agent status
                    await agentRepository.update(agentId, {
                        status: 'running',
                        last_active_at: new Date()
                    });

                    // Execute command
                    const context = {
                        agentId,
                        userId,
                        sessionId,
                        runId: '',
                        systemPrompt: agent.system_prompt,
                        model: agent.model,
                        toolPermissions: agent.tool_permissions
                    };

                    const kernel = new LLMKernel(context, {
                        temperature: 0.7,
                        enableStreaming: true,
                        onStreamChunk: (chunk) => {
                            connection.socket.send(JSON.stringify({
                                type: 'output',
                                data: chunk
                            }));
                        }
                    });

                    const result = await kernel.execute(command, data.commandType || 'shell');

                    // Send result
                    connection.socket.send(JSON.stringify({
                        type: 'result',
                        data: {
                            success: result.success,
                            output: result.output,
                            tokens: result.tokens,
                            toolCalls: result.toolCalls
                        }
                    }));

                } else if (data.type === 'ping') {
                    connection.socket.send(JSON.stringify({ type: 'pong' }));
                }
            } catch (error: any) {
                connection.socket.send(JSON.stringify({
                    type: 'error',
                    data: { message: error.message }
                }));
            }
        });

        // Handle close
        connection.socket.on('close', async () => {
            sessions.delete(sessionId);
            
            // Update agent status
            await agentRepository.update(agentId, {
                status: 'stopped'
            });
        });

        // Handle errors
        connection.socket.on('error', (error) => {
            console.error('WebSocket error:', error);
            sessions.delete(sessionId);
        });

        // Keepalive ping
        const keepalive = setInterval(() => {
            if (connection.socket.readyState === 1) { // OPEN
                connection.socket.send(JSON.stringify({ type: 'ping' }));
            } else {
                clearInterval(keepalive);
            }
        }, 30000);
    });
}

// Cleanup inactive sessions
setInterval(() => {
    const now = new Date();
    const maxInactiveTime = 30 * 60 * 1000; // 30 minutes

    for (const [sessionId, session] of sessions) {
        if (now.getTime() - session.lastActivity.getTime() > maxInactiveTime) {
            session.ws.close(4000, 'Session timeout');
            sessions.delete(sessionId);
        }
    }
}, 60000); // Check every minute
