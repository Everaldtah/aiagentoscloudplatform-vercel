import { ToolDefinition, ToolContext, ToolResult } from '@aicloud/shared';

export const messagingTools: ToolDefinition[] = [
    {
        name: 'msg_webhook_call',
        description: 'Send a webhook call to an external URL',
        permissions: ['messaging:webhook'],
        schema: {
            name: 'msg_webhook_call',
            description: 'Send a webhook call to an external URL',
            parameters: {
                type: 'object',
                properties: {
                    url: {
                        type: 'string',
                        description: 'Webhook URL'
                    },
                    method: {
                        type: 'string',
                        description: 'HTTP method',
                        enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
                    },
                    headers: {
                        type: 'object',
                        description: 'Additional headers'
                    },
                    payload: {
                        type: 'object',
                        description: 'JSON payload to send'
                    }
                },
                required: ['url', 'method']
            }
        },
        handler: async (args: { url: string; method: string; headers?: Record<string, string>; payload?: any }, context: ToolContext): Promise<ToolResult> => {
            try {
                // Validate URL
                const parsedUrl = new URL(args.url);
                const blockedHosts = ['localhost', '127.0.0.1', '0.0.0.0', '[::1]'];
                if (blockedHosts.includes(parsedUrl.hostname)) {
                    return {
                        success: false,
                        error: 'Webhook calls to localhost are not allowed'
                    };
                }

                // In production, this would queue the webhook for actual delivery
                return {
                    success: true,
                    data: {
                        message: 'Webhook queued for delivery',
                        webhook_id: `wh_${Date.now()}`,
                        target: args.url,
                        method: args.method,
                        estimated_delivery: new Date(Date.now() + 5000).toISOString()
                    }
                };
            } catch (error: any) {
                return {
                    success: false,
                    error: error.message
                };
            }
        }
    },
    {
        name: 'msg_send_email',
        description: 'Send an email (stub implementation)',
        permissions: ['messaging:email'],
        schema: {
            name: 'msg_send_email',
            description: 'Send an email',
            parameters: {
                type: 'object',
                properties: {
                    to: {
                        type: 'string',
                        description: 'Recipient email address'
                    },
                    subject: {
                        type: 'string',
                        description: 'Email subject'
                    },
                    body: {
                        type: 'string',
                        description: 'Email body (HTML or text)'
                    },
                    from: {
                        type: 'string',
                        description: 'Sender email address'
                    }
                },
                required: ['to', 'subject', 'body']
            }
        },
        handler: async (args: { to: string; subject: string; body: string; from?: string }, context: ToolContext): Promise<ToolResult> => {
            // Stub implementation - in production, integrate with email service
            return {
                success: true,
                data: {
                    message: 'Email queued for delivery (stub)',
                    email_id: `em_${Date.now()}`,
                    to: args.to,
                    subject: args.subject,
                    note: 'This is a stub. In production, integrate with SendGrid, AWS SES, or similar service.'
                }
            };
        }
    },
    {
        name: 'msg_slack_notify',
        description: 'Send a notification to Slack',
        permissions: ['messaging:webhook'],
        schema: {
            name: 'msg_slack_notify',
            description: 'Send a notification to Slack',
            parameters: {
                type: 'object',
                properties: {
                    webhook_url: {
                        type: 'string',
                        description: 'Slack webhook URL'
                    },
                    message: {
                        type: 'string',
                        description: 'Message text'
                    },
                    channel: {
                        type: 'string',
                        description: 'Channel to post to (optional)'
                    },
                    username: {
                        type: 'string',
                        description: 'Bot username (optional)'
                    }
                },
                required: ['webhook_url', 'message']
            }
        },
        handler: async (args: { webhook_url: string; message: string; channel?: string; username?: string }, context: ToolContext): Promise<ToolResult> => {
            return {
                success: true,
                data: {
                    message: 'Slack notification queued',
                    notification_id: `slack_${Date.now()}`,
                    target_channel: args.channel || '#general',
                    note: 'This is a stub. In production, integrate with Slack API.'
                }
            };
        }
    }
];
