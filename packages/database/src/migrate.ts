#!/usr/bin/env node
import { db } from './client';
import * as fs from 'fs';
import * as path from 'path';

interface Migration {
    id: number;
    name: string;
    applied_at: Date;
}

async function createMigrationsTable() {
    await db.query(`
        CREATE TABLE IF NOT EXISTS migrations (
            id SERIAL PRIMARY KEY,
            name VARCHAR(255) UNIQUE NOT NULL,
            applied_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        )
    `);
}

async function getAppliedMigrations(): Promise<Migration[]> {
    const result = await db.query<Migration>('SELECT * FROM migrations ORDER BY id');
    return result.rows;
}

async function applyMigration(name: string, sql: string) {
    await db.transaction(async (client) => {
        console.log(`Applying migration: ${name}`);
        await client.query(sql);
        await client.query('INSERT INTO migrations (name) VALUES ($1)', [name]);
        console.log(`✓ Applied: ${name}`);
    });
}

async function runMigrations() {
    const migrationsDir = path.join(__dirname, '..', 'migrations');
    
    if (!fs.existsSync(migrationsDir)) {
        console.log('No migrations directory found');
        return;
    }

    await createMigrationsTable();
    const applied = await getAppliedMigrations();
    const appliedNames = new Set(applied.map(m => m.name));

    const files = fs.readdirSync(migrationsDir)
        .filter(f => f.endsWith('.sql'))
        .sort();

    for (const file of files) {
        if (appliedNames.has(file)) {
            console.log(`✓ Skipping (already applied): ${file}`);
            continue;
        }

        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
        await applyMigration(file, sql);
    }

    console.log('\nMigrations complete!');
}

async function rollback() {
    const result = await db.query<Migration>(
        'SELECT * FROM migrations ORDER BY applied_at DESC LIMIT 1'
    );
    
    if (result.rows.length === 0) {
        console.log('No migrations to rollback');
        return;
    }

    const lastMigration = result.rows[0];
    console.log(`Rolling back: ${lastMigration.name}`);
    
    // Note: Actual rollback would require down migrations
    // For now, just remove the record
    await db.query('DELETE FROM migrations WHERE id = $1', [lastMigration.id]);
    console.log(`✓ Rolled back: ${lastMigration.name}`);
}

const command = process.argv[2];

(async () => {
    try {
        switch (command) {
            case 'up':
                await runMigrations();
                break;
            case 'down':
                await rollback();
                break;
            case 'status':
                const applied = await getAppliedMigrations();
                console.log('Applied migrations:');
                applied.forEach(m => console.log(`  - ${m.name} (${m.applied_at})`));
                break;
            default:
                console.log('Usage: migrate.ts [up|down|status]');
                process.exit(1);
        }
    } catch (err) {
        console.error('Migration error:', err);
        process.exit(1);
    } finally {
        await db.close();
    }
})();
