import { ToolDefinition, ToolContext, ToolResult } from '@aicloud/shared';

export const schedulerTools: ToolDefinition[] = [
    {
        name: 'scheduler_list_jobs',
        description: 'List all scheduled cron jobs',
        permissions: ['scheduler:cron'],
        schema: {
            name: 'scheduler_list_jobs',
            description: 'List all scheduled cron jobs',
            parameters: {
                type: 'object',
                properties: {},
                required: []
            }
        },
        handler: async (args: {}, context: ToolContext): Promise<ToolResult> => {
            // This tool is handled by the backend - the LLM just needs to call it
            return {
                success: true,
                data: {
                    message: 'Jobs will be listed by the system',
                    agent_id: context.agentId
                }
            };
        }
    },
    {
        name: 'scheduler_add_job',
        description: 'Add a new scheduled cron job',
        permissions: ['scheduler:cron'],
        schema: {
            name: 'scheduler_add_job',
            description: 'Add a new scheduled cron job',
            parameters: {
                type: 'object',
                properties: {
                    name: {
                        type: 'string',
                        description: 'Name for the job'
                    },
                    schedule: {
                        type: 'string',
                        description: 'Cron expression (e.g., "0 */6 * * *" for every 6 hours)'
                    },
                    command: {
                        type: 'string',
                        description: 'Command to execute'
                    }
                },
                required: ['name', 'schedule', 'command']
            }
        },
        handler: async (args: { name: string; schedule: string; command: string }, context: ToolContext): Promise<ToolResult> => {
            // Validate cron expression format
            const cronParts = args.schedule.split(' ');
            if (cronParts.length !== 5) {
                return {
                    success: false,
                    error: 'Invalid cron expression. Must have 5 parts: minute hour day month weekday'
                };
            }
            
            return {
                success: true,
                data: {
                    message: 'Job will be created by the system',
                    name: args.name,
                    schedule: args.schedule,
                    command: args.command,
                    agent_id: context.agentId
                }
            };
        }
    },
    {
        name: 'scheduler_remove_job',
        description: 'Remove a scheduled cron job',
        permissions: ['scheduler:cron'],
        schema: {
            name: 'scheduler_remove_job',
            description: 'Remove a scheduled cron job',
            parameters: {
                type: 'object',
                properties: {
                    job_id: {
                        type: 'string',
                        description: 'ID of the job to remove'
                    }
                },
                required: ['job_id']
            }
        },
        handler: async (args: { job_id: string }, context: ToolContext): Promise<ToolResult> => {
            return {
                success: true,
                data: {
                    message: 'Job will be removed by the system',
                    job_id: args.job_id,
                    agent_id: context.agentId
                }
            };
        }
    },
    {
        name: 'scheduler_run_job_now',
        description: 'Run a scheduled job immediately',
        permissions: ['scheduler:cron'],
        schema: {
            name: 'scheduler_run_job_now',
            description: 'Run a scheduled job immediately',
            parameters: {
                type: 'object',
                properties: {
                    job_id: {
                        type: 'string',
                        description: 'ID of the job to run'
                    }
                },
                required: ['job_id']
            }
        },
        handler: async (args: { job_id: string }, context: ToolContext): Promise<ToolResult> => {
            return {
                success: true,
                data: {
                    message: 'Job will be executed by the system',
                    job_id: args.job_id,
                    agent_id: context.agentId
                }
            };
        }
    },
    {
        name: 'scheduler_get_job_logs',
        description: 'Get execution logs for a scheduled job',
        permissions: ['scheduler:cron'],
        schema: {
            name: 'scheduler_get_job_logs',
            description: 'Get execution logs for a scheduled job',
            parameters: {
                type: 'object',
                properties: {
                    job_id: {
                        type: 'string',
                        description: 'ID of the job'
                    },
                    limit: {
                        type: 'number',
                        description: 'Number of log entries to return'
                    }
                },
                required: ['job_id']
            }
        },
        handler: async (args: { job_id: string; limit?: number }, context: ToolContext): Promise<ToolResult> => {
            return {
                success: true,
                data: {
                    message: 'Job logs will be retrieved by the system',
                    job_id: args.job_id,
                    limit: args.limit || 10,
                    agent_id: context.agentId
                }
            };
        }
    }
];
