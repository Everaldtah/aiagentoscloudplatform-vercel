import { db } from './client';

// User types
export interface User {
    id: string;
    email: string;
    password_hash: string;
    name: string | null;
    plan: string;
    plan_limits: Record<string, any>;
    email_verified: boolean;
    stripe_customer_id: string | null;
    stripe_subscription_id: string | null;
    subscription_status: string;
    subscription_current_period_end: Date | null;
    created_at: Date;
    updated_at: Date;
    deleted_at: Date | null;
}

export interface Agent {
    id: string;
    user_id: string;
    name: string;
    slug: string;
    description: string | null;
    system_prompt: string;
    model: string;
    tool_permissions: string[];
    memory_quota_mb: number;
    storage_quota_mb: number;
    storage_used_mb: number;
    status: string;
    last_active_at: Date | null;
    metadata: Record<string, any>;
    created_at: Date;
    updated_at: Date;
    deleted_at: Date | null;
}

export interface AgentRun {
    id: string;
    agent_id: string;
    session_id: string;
    command: string;
    command_type: string;
    status: string;
    input_tokens: number;
    output_tokens: number;
    total_tokens: number;
    started_at: Date;
    completed_at: Date | null;
    error_message: string | null;
    created_at: Date;
}

export interface File {
    id: string;
    agent_id: string;
    path: string;
    name: string;
    size_bytes: number;
    mime_type: string;
    is_directory: boolean;
    parent_path: string;
    s3_key: string | null;
    checksum: string | null;
    metadata: Record<string, any>;
    created_at: Date;
    updated_at: Date;
    deleted_at: Date | null;
}

export interface CronJob {
    id: string;
    agent_id: string;
    name: string;
    schedule: string;
    command: string;
    command_type: string;
    is_active: boolean;
    last_run_at: Date | null;
    next_run_at: Date | null;
    run_count: number;
    fail_count: number;
    created_at: Date;
    updated_at: Date;
    deleted_at: Date | null;
}

export interface UsageRecord {
    id: string;
    user_id: string;
    agent_id: string | null;
    resource_type: string;
    quantity: number;
    unit: string;
    cost_cents: number | null;
    metadata: Record<string, any>;
    recorded_at: Date;
    billing_period: string | null;
}

// User Repository
export const userRepository = {
    async create(data: Omit<User, 'id' | 'created_at' | 'updated_at'>): Promise<User> {
        const result = await db.query<User>(
            `INSERT INTO users (email, password_hash, name, plan, plan_limits)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [data.email, data.password_hash, data.name, data.plan, JSON.stringify(data.plan_limits)]
        );
        return result.rows[0];
    },

    async findById(id: string): Promise<User | null> {
        const result = await db.query<User>(
            'SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL',
            [id]
        );
        return result.rows[0] || null;
    },

    async findByEmail(email: string): Promise<User | null> {
        const result = await db.query<User>(
            'SELECT * FROM users WHERE email = $1 AND deleted_at IS NULL',
            [email]
        );
        return result.rows[0] || null;
    },

    async update(id: string, data: Partial<User>): Promise<User | null> {
        const fields = Object.keys(data).filter(k => k !== 'id');
        if (fields.length === 0) return this.findById(id);
        
        const setClause = fields.map((f, i) => `${f} = $${i + 2}`).join(', ');
        const values = fields.map(f => (data as any)[f]);
        
        const result = await db.query<User>(
            `UPDATE users SET ${setClause}, updated_at = NOW() WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
            [id, ...values]
        );
        return result.rows[0] || null;
    },

    async softDelete(id: string): Promise<void> {
        await db.query('UPDATE users SET deleted_at = NOW() WHERE id = $1', [id]);
    }
};

// Agent Repository
export const agentRepository = {
    async create(data: Omit<Agent, 'id' | 'created_at' | 'updated_at'>): Promise<Agent> {
        const result = await db.query<Agent>(
            `INSERT INTO agents (user_id, name, slug, description, system_prompt, model, tool_permissions, memory_quota_mb, storage_quota_mb)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             RETURNING *`,
            [data.user_id, data.name, data.slug, data.description, data.system_prompt, 
             data.model, JSON.stringify(data.tool_permissions), data.memory_quota_mb, data.storage_quota_mb]
        );
        return result.rows[0];
    },

    async findById(id: string): Promise<Agent | null> {
        const result = await db.query<Agent>(
            'SELECT * FROM agents WHERE id = $1 AND deleted_at IS NULL',
            [id]
        );
        return result.rows[0] || null;
    },

    async findBySlug(slug: string): Promise<Agent | null> {
        const result = await db.query<Agent>(
            'SELECT * FROM agents WHERE slug = $1 AND deleted_at IS NULL',
            [slug]
        );
        return result.rows[0] || null;
    },

    async findByUser(userId: string): Promise<Agent[]> {
        const result = await db.query<Agent>(
            'SELECT * FROM agents WHERE user_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC',
            [userId]
        );
        return result.rows;
    },

    async update(id: string, data: Partial<Agent>): Promise<Agent | null> {
        const fields = Object.keys(data).filter(k => k !== 'id' && (data as any)[k] !== undefined);
        if (fields.length === 0) return this.findById(id);
        
        const setClause = fields.map((f, i) => {
            if (f === 'tool_permissions') return `${f} = $${i + 2}::jsonb`;
            return `${f} = $${i + 2}`;
        }).join(', ');
        const values = fields.map(f => {
            if (f === 'tool_permissions') return JSON.stringify((data as any)[f]);
            return (data as any)[f];
        });
        
        const result = await db.query<Agent>(
            `UPDATE agents SET ${setClause}, updated_at = NOW() WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
            [id, ...values]
        );
        return result.rows[0] || null;
    },

    async softDelete(id: string): Promise<void> {
        await db.query('UPDATE agents SET deleted_at = NOW() WHERE id = $1', [id]);
    },

    async incrementStorage(id: string, bytes: number): Promise<void> {
        await db.query(
            'UPDATE agents SET storage_used_mb = storage_used_mb + $1 WHERE id = $2',
            [Math.ceil(bytes / 1024 / 1024), id]
        );
    }
};

// Agent Run Repository
export const agentRunRepository = {
    async create(data: Omit<AgentRun, 'id' | 'started_at' | 'created_at'>): Promise<AgentRun> {
        const result = await db.query<AgentRun>(
            `INSERT INTO agent_runs (agent_id, session_id, command, command_type, status)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [data.agent_id, data.session_id, data.command, data.command_type, data.status]
        );
        return result.rows[0];
    },

    async findById(id: string): Promise<AgentRun | null> {
        const result = await db.query<AgentRun>(
            'SELECT * FROM agent_runs WHERE id = $1',
            [id]
        );
        return result.rows[0] || null;
    },

    async findBySession(sessionId: string): Promise<AgentRun[]> {
        const result = await db.query<AgentRun>(
            'SELECT * FROM agent_runs WHERE session_id = $1 ORDER BY started_at DESC',
            [sessionId]
        );
        return result.rows;
    },

    async update(id: string, data: Partial<AgentRun>): Promise<AgentRun | null> {
        const fields = Object.keys(data).filter(k => k !== 'id' && (data as any)[k] !== undefined);
        if (fields.length === 0) return this.findById(id);
        
        const setClause = fields.map((f, i) => `${f} = $${i + 2}`).join(', ');
        const values = fields.map(f => (data as any)[f]);
        
        const result = await db.query<AgentRun>(
            `UPDATE agent_runs SET ${setClause} WHERE id = $1 RETURNING *`,
            [id, ...values]
        );
        return result.rows[0] || null;
    },

    async complete(id: string, status: string, tokens: { input: number; output: number }, error?: string): Promise<void> {
        await db.query(
            `UPDATE agent_runs 
             SET status = $2, completed_at = NOW(), 
                 input_tokens = $3, output_tokens = $4, total_tokens = $5,
                 error_message = $6
             WHERE id = $1`,
            [id, status, tokens.input, tokens.output, tokens.input + tokens.output, error || null]
        );
    }
};

// File Repository
export const fileRepository = {
    async create(data: Omit<File, 'id' | 'created_at' | 'updated_at'>): Promise<File> {
        const result = await db.query<File>(
            `INSERT INTO files (agent_id, path, name, size_bytes, mime_type, is_directory, parent_path, s3_key, checksum)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             RETURNING *`,
            [data.agent_id, data.path, data.name, data.size_bytes, data.mime_type, 
             data.is_directory, data.parent_path, data.s3_key, data.checksum]
        );
        return result.rows[0];
    },

    async findByAgentAndPath(agentId: string, path: string): Promise<File | null> {
        const result = await db.query<File>(
            'SELECT * FROM files WHERE agent_id = $1 AND path = $2 AND deleted_at IS NULL',
            [agentId, path]
        );
        return result.rows[0] || null;
    },

    async findByAgentAndParent(agentId: string, parentPath: string): Promise<File[]> {
        const result = await db.query<File>(
            'SELECT * FROM files WHERE agent_id = $1 AND parent_path = $2 AND deleted_at IS NULL ORDER BY is_directory DESC, name',
            [agentId, parentPath]
        );
        return result.rows;
    },

    async update(id: string, data: Partial<File>): Promise<File | null> {
        const fields = Object.keys(data).filter(k => k !== 'id' && (data as any)[k] !== undefined);
        if (fields.length === 0) return null;
        
        const setClause = fields.map((f, i) => `${f} = $${i + 2}`).join(', ');
        const values = fields.map(f => (data as any)[f]);
        
        const result = await db.query<File>(
            `UPDATE files SET ${setClause}, updated_at = NOW() WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
            [id, ...values]
        );
        return result.rows[0] || null;
    },

    async softDelete(id: string): Promise<void> {
        await db.query('UPDATE files SET deleted_at = NOW() WHERE id = $1', [id]);
    },

    async deleteByPath(agentId: string, path: string): Promise<void> {
        await db.query(
            'UPDATE files SET deleted_at = NOW() WHERE agent_id = $1 AND path = $2',
            [agentId, path]
        );
    }
};

// Cron Job Repository
export const cronJobRepository = {
    async create(data: Omit<CronJob, 'id' | 'created_at' | 'updated_at'>): Promise<CronJob> {
        const result = await db.query<CronJob>(
            `INSERT INTO cron_jobs (agent_id, name, schedule, command, command_type, next_run_at)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
            [data.agent_id, data.name, data.schedule, data.command, data.command_type, data.next_run_at]
        );
        return result.rows[0];
    },

    async findById(id: string): Promise<CronJob | null> {
        const result = await db.query<CronJob>(
            'SELECT * FROM cron_jobs WHERE id = $1 AND deleted_at IS NULL',
            [id]
        );
        return result.rows[0] || null;
    },

    async findByAgent(agentId: string): Promise<CronJob[]> {
        const result = await db.query<CronJob>(
            'SELECT * FROM cron_jobs WHERE agent_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC',
            [agentId]
        );
        return result.rows;
    },

    async findActiveDue(): Promise<CronJob[]> {
        const result = await db.query<CronJob>(
            `SELECT * FROM cron_jobs 
             WHERE is_active = TRUE 
             AND deleted_at IS NULL 
             AND (next_run_at IS NULL OR next_run_at <= NOW())
             ORDER BY next_run_at ASC`
        );
        return result.rows;
    },

    async update(id: string, data: Partial<CronJob>): Promise<CronJob | null> {
        const fields = Object.keys(data).filter(k => k !== 'id' && (data as any)[k] !== undefined);
        if (fields.length === 0) return this.findById(id);
        
        const setClause = fields.map((f, i) => `${f} = $${i + 2}`).join(', ');
        const values = fields.map(f => (data as any)[f]);
        
        const result = await db.query<CronJob>(
            `UPDATE cron_jobs SET ${setClause}, updated_at = NOW() WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
            [id, ...values]
        );
        return result.rows[0] || null;
    },

    async softDelete(id: string): Promise<void> {
        await db.query('UPDATE cron_jobs SET deleted_at = NOW() WHERE id = $1', [id]);
    }
};

// Usage Record Repository
export const usageRepository = {
    async create(data: Omit<UsageRecord, 'id' | 'recorded_at'>): Promise<UsageRecord> {
        const result = await db.query<UsageRecord>(
            `INSERT INTO usage_records (user_id, agent_id, resource_type, quantity, unit, cost_cents, metadata, billing_period)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING *`,
            [data.user_id, data.agent_id, data.resource_type, data.quantity, data.unit, 
             data.cost_cents, JSON.stringify(data.metadata), data.billing_period]
        );
        return result.rows[0];
    },

    async getUserUsage(userId: string, resourceType: string, billingPeriod: string): Promise<number> {
        const result = await db.query<{ total: string }>(
            `SELECT COALESCE(SUM(quantity), 0) as total 
             FROM usage_records 
             WHERE user_id = $1 AND resource_type = $2 AND billing_period = $3`,
            [userId, resourceType, billingPeriod]
        );
        return parseFloat(result.rows[0]?.total || '0');
    },

    async getUserSummary(userId: string, billingPeriod: string): Promise<Record<string, number>> {
        const result = await db.query<{ resource_type: string; total: string }>(
            `SELECT resource_type, COALESCE(SUM(quantity), 0) as total 
             FROM usage_records 
             WHERE user_id = $1 AND billing_period = $2
             GROUP BY resource_type`,
            [userId, billingPeriod]
        );
        
        return result.rows.reduce((acc, row) => {
            acc[row.resource_type] = parseFloat(row.total);
            return acc;
        }, {} as Record<string, number>);
    }
};

// Session Repository
export const sessionRepository = {
    async create(userId: string, refreshToken: string, expiresAt: Date): Promise<void> {
        await db.query(
            'INSERT INTO sessions (user_id, refresh_token, expires_at) VALUES ($1, $2, $3)',
            [userId, refreshToken, expiresAt]
        );
    },

    async findByToken(token: string) {
        const result = await db.query(
            'SELECT * FROM sessions WHERE refresh_token = $1 AND revoked_at IS NULL',
            [token]
        );
        return result.rows[0] || null;
    },

    async revoke(token: string): Promise<void> {
        await db.query(
            'UPDATE sessions SET revoked_at = NOW() WHERE refresh_token = $1',
            [token]
        );
    },

    async revokeAllForUser(userId: string): Promise<void> {
        await db.query(
            'UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL',
            [userId]
        );
    }
};
