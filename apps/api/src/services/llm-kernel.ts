import OpenAI from 'openai';
import {
    ExecutionContext,
    ExecutionResult,
    LLMMessage,
    ToolCall,
    ToolContext,
    ToolResult
} from '@aicloud/shared';
import { getToolSchemas, getToolByName } from '@aicloud/tools';
import { agentRunRepository, usageRepository } from '@aicloud/database';
import { getCurrentBillingPeriod, getProviderForModel, getBaseURLForProvider, getPricingForModel, getAPIKeyEnvVar } from '@aicloud/shared';

const MAX_ITERATIONS = 10;
const MAX_TOKENS_PER_REQUEST = 4000;

// Client cache for reusing connections
const clientCache = new Map<string, OpenAI>();

/**
 * Create or retrieve a cached OpenAI client for the given model
 */
function createClient(modelId: string): OpenAI {
    // Check if client is already cached
    if (clientCache.has(modelId)) {
        return clientCache.get(modelId)!;
    }

    const provider = getProviderForModel(modelId);
    const baseURL = getBaseURLForProvider(provider);
    const apiKeyEnvVar = getAPIKeyEnvVar(provider);
    const apiKey = process.env[apiKeyEnvVar];

    if (!apiKey) {
        throw new Error(`Missing API key for provider '${provider}'. Please set ${apiKeyEnvVar} environment variable.`);
    }

    const client = new OpenAI({
        apiKey,
        baseURL: baseURL || undefined
    });

    // Cache the client for reuse
    clientCache.set(modelId, client);
    return client;
}

interface KernelOptions {
    maxIterations?: number;
    temperature?: number;
    enableStreaming?: boolean;
    onStreamChunk?: (chunk: string) => void;
}

export class LLMKernel {
    private context: ExecutionContext;
    private options: KernelOptions;
    private messageHistory: LLMMessage[] = [];
    private toolCalls: ToolCall[] = [];
    private totalTokens = { input: 0, output: 0 };

    constructor(context: ExecutionContext, options: KernelOptions = {}) {
        this.context = context;
        this.options = {
            maxIterations: MAX_ITERATIONS,
            temperature: 0.7,
            enableStreaming: false,
            ...options
        };
    }

    async execute(command: string, commandType: string = 'shell'): Promise<ExecutionResult> {
        const run = await agentRunRepository.create({
            agent_id: this.context.agentId,
            session_id: this.context.sessionId,
            command,
            command_type: commandType,
            status: 'running',
            input_tokens: 0,
            output_tokens: 0,
            total_tokens: 0,
            completed_at: null,
            error_message: null
        });

        try {
            // Initialize conversation
            this.messageHistory = [
                { role: 'system', content: this.context.systemPrompt },
                { role: 'user', content: this.buildCommandPrompt(command, commandType) }
            ];

            let iteration = 0;
            let finalResponse = '';

            while (iteration < this.options.maxIterations!) {
                iteration++;

                // Get available tools
                const tools = getToolSchemas(this.context.toolPermissions);

                // Call LLM
                const response = await this.callLLM(tools);
                
                if (response.toolCalls.length > 0) {
                    // Execute tools
                    this.messageHistory.push({
                        role: 'assistant',
                        content: response.content,
                        tool_calls: response.toolCalls.map(tc => ({
                            id: tc.id,
                            type: 'function' as const,
                            function: {
                                name: tc.name,
                                arguments: JSON.stringify(tc.arguments)
                            }
                        }))
                    });

                    for (const toolCall of response.toolCalls) {
                        const result = await this.executeTool(toolCall);
                        this.toolCalls.push(toolCall);
                        
                        this.messageHistory.push({
                            role: 'tool',
                            content: JSON.stringify(result),
                            tool_call_id: toolCall.id
                        });
                    }
                } else {
                    // Final response
                    finalResponse = response.content;
                    this.totalTokens.output += response.usage.completionTokens;
                    break;
                }

                this.totalTokens.input += response.usage.promptTokens;
                this.totalTokens.output += response.usage.completionTokens;
            }

            // Complete the run
            await agentRunRepository.complete(
                run.id,
                'completed',
                this.totalTokens,
                iteration >= this.options.maxIterations! ? 'Max iterations reached' : undefined
            );

            // Record usage
            await this.recordUsage();

            return {
                success: true,
                output: finalResponse,
                tokens: this.totalTokens,
                toolCalls: this.toolCalls
            };

        } catch (error: any) {
            await agentRunRepository.complete(
                run.id,
                'failed',
                this.totalTokens,
                error.message
            );

            return {
                success: false,
                output: '',
                error: error.message,
                tokens: this.totalTokens,
                toolCalls: this.toolCalls
            };
        }
    }

    private async callLLM(tools: any[]): Promise<{
        content: string;
        toolCalls: ToolCall[];
        usage: { promptTokens: number; completionTokens: number; totalTokens: number };
    }> {
        const client = createClient(this.context.model);

        const response = await client.chat.completions.create({
            model: this.context.model,
            messages: this.messageHistory as any,
            tools: tools.length > 0 ? tools : undefined,
            tool_choice: tools.length > 0 ? 'auto' : undefined,
            max_tokens: MAX_TOKENS_PER_REQUEST,
            temperature: this.options.temperature
        });

        const message = response.choices[0].message;
        const toolCalls: ToolCall[] = message.tool_calls?.map(tc => ({
            id: tc.id,
            name: tc.function.name,
            arguments: JSON.parse(tc.function.arguments)
        })) || [];

        return {
            content: message.content || '',
            toolCalls,
            usage: {
                promptTokens: response.usage?.prompt_tokens || 0,
                completionTokens: response.usage?.completion_tokens || 0,
                totalTokens: response.usage?.total_tokens || 0
            }
        };
    }

    private async executeTool(toolCall: ToolCall): Promise<ToolResult> {
        const tool = getToolByName(toolCall.name);
        
        if (!tool) {
            return {
                success: false,
                error: `Tool ${toolCall.name} not found`
            };
        }

        // Check permissions
        const hasPermission = tool.permissions.some(perm =>
            this.context.toolPermissions.includes(perm) ||
            this.context.toolPermissions.includes('*')
        );

        if (!hasPermission) {
            return {
                success: false,
                error: `Permission denied for tool ${toolCall.name}`
            };
        }

        const toolContext: ToolContext = {
            agentId: this.context.agentId,
            userId: this.context.userId,
            sessionId: this.context.sessionId,
            runId: this.context.runId
        };

        try {
            const startTime = Date.now();
            const result = await tool.handler(toolCall.arguments, toolContext);
            const executionTime = Date.now() - startTime;

            // Log tool execution
            const { db } = await import('@aicloud/database');
            await db.query(
                `INSERT INTO tool_logs (agent_id, run_id, tool_name, tool_input, tool_output, execution_time_ms, success)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                [
                    this.context.agentId,
                    this.context.runId,
                    toolCall.name,
                    JSON.stringify(toolCall.arguments),
                    JSON.stringify(result),
                    executionTime,
                    result.success
                ]
            );

            return result;
        } catch (error: any) {
            return {
                success: false,
                error: error.message
            };
        }
    }

    private buildCommandPrompt(command: string, commandType: string): string {
        if (commandType === 'natural-language') {
            return command;
        }

        return `Execute the following ${commandType} command:\n\n\`\`\`\n${command}\n\`\`\`\n\nRespond as a Linux terminal would. If the command requires file operations, web requests, or other actions, use the available tools.`;
    }

    private async recordUsage(): Promise<void> {
        const billingPeriod = getCurrentBillingPeriod();
        const pricing = getPricingForModel(this.context.model);

        // Calculate cost based on provider-specific pricing (per 1M tokens)
        const inputCost = Math.ceil((this.totalTokens.input / 1000000) * pricing.input);
        const outputCost = Math.ceil((this.totalTokens.output / 1000000) * pricing.output);
        const totalCost = inputCost + outputCost;

        await usageRepository.create({
            user_id: this.context.userId,
            agent_id: this.context.agentId,
            resource_type: 'tokens',
            quantity: this.totalTokens.input + this.totalTokens.output,
            unit: 'tokens',
            cost_cents: totalCost,
            metadata: {
                input_tokens: this.totalTokens.input,
                output_tokens: this.totalTokens.output,
                model: this.context.model,
                provider: getProviderForModel(this.context.model),
                pricing_per_1m: pricing
            },
            billing_period: billingPeriod
        });
    }
}

// Simple command execution without full kernel
export async function quickExecute(
    command: string,
    context: ExecutionContext
): Promise<ExecutionResult> {
    const kernel = new LLMKernel(context);
    return kernel.execute(command);
}
