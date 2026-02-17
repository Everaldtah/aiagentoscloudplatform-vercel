// Shared types for AI Cloud OS

export interface JWTPayload {
    userId: string;
    email: string;
    plan: string;
}

export interface AuthenticatedRequest {
    user: JWTPayload;
}

export interface PlanLimits {
    max_agents: number;
    max_storage_mb: number;
    max_tokens_monthly: number;
    max_cron_jobs: number;
    max_file_size_mb: number;
}

export const PLAN_LIMITS: Record<string, PlanLimits> = {
    free: {
        max_agents: 3,
        max_storage_mb: 1000,
        max_tokens_monthly: 1000000,
        max_cron_jobs: 10,
        max_file_size_mb: 100
    },
    pro: {
        max_agents: 10,
        max_storage_mb: 10000,
        max_tokens_monthly: 10000000,
        max_cron_jobs: 50,
        max_file_size_mb: 500
    },
    enterprise: {
        max_agents: 100,
        max_storage_mb: 100000,
        max_tokens_monthly: 100000000,
        max_cron_jobs: 500,
        max_file_size_mb: 2000
    }
};

// AI Tool Types
export interface ToolSchema {
    name: string;
    description: string;
    parameters: {
        type: string;
        properties: Record<string, any>;
        required?: string[];
    };
}

export interface ToolCall {
    id: string;
    name: string;
    arguments: Record<string, any>;
}

export interface ToolResult {
    success: boolean;
    data?: any;
    error?: string;
}

export interface ToolDefinition {
    name: string;
    description: string;
    schema: ToolSchema;
    permissions: string[];
    handler: (args: any, context: ToolContext) => Promise<ToolResult>;
}

export interface ToolContext {
    agentId: string;
    userId: string;
    sessionId: string;
    runId?: string;
}

// Terminal Types
export interface TerminalOutput {
    type: 'output' | 'error' | 'system' | 'tool';
    content: string;
    timestamp: Date;
}

export interface CommandParseResult {
    type: 'deterministic' | 'ai-intent' | 'natural-language';
    command: string;
    args: string[];
    raw: string;
}

// Execution Types
export interface ExecutionContext {
    agentId: string;
    userId: string;
    sessionId: string;
    runId: string;
    systemPrompt: string;
    model: string;
    toolPermissions: string[];
}

export interface ExecutionResult {
    success: boolean;
    output: string;
    error?: string;
    tokens: {
        input: number;
        output: number;
    };
    toolCalls: ToolCall[];
}

// File System Types
export interface VirtualFile {
    path: string;
    name: string;
    size: number;
    isDirectory: boolean;
    mimeType: string;
    modifiedAt: Date;
}

// Cron Types
export interface CronSchedule {
    minute: string;
    hour: string;
    dayOfMonth: string;
    month: string;
    dayOfWeek: string;
}

// Billing Types
export interface UsageMetrics {
    tokens: number;
    storageBytes: number;
    toolExecutions: number;
    cronRuns: number;
}

export interface SubscriptionInfo {
    status: 'active' | 'canceled' | 'past_due' | 'unpaid' | 'inactive';
    plan: string;
    currentPeriodEnd: Date;
    cancelAtPeriodEnd: boolean;
}

// WebSocket Types
export interface WebSocketMessage {
    type: 'input' | 'output' | 'error' | 'ping' | 'pong' | 'close';
    data: any;
    timestamp: number;
}

export interface TerminalSession {
    sessionId: string;
    agentId: string;
    userId: string;
    connectedAt: Date;
    lastActivity: Date;
}

// LLM Types
export interface LLMMessage {
    role: 'system' | 'user' | 'assistant' | 'tool';
    content: string;
    tool_calls?: ToolCall[];
    tool_call_id?: string;
}

export interface LLMResponse {
    content: string;
    toolCalls: ToolCall[];
    usage: {
        promptTokens: number;
        completionTokens: number;
        totalTokens: number;
    };
}

// API Response Types
export interface ApiResponse<T = any> {
    success: boolean;
    data?: T;
    error?: {
        code: string;
        message: string;
        details?: any;
    };
    meta?: {
        page?: number;
        limit?: number;
        total?: number;
    };
}

// Security Types
export interface RateLimitInfo {
    limit: number;
    remaining: number;
    resetAt: Date;
}

export interface AuditEvent {
    action: string;
    resourceType: string;
    resourceId?: string;
    metadata?: Record<string, any>;
}
