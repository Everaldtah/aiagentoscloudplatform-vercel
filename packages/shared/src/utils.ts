// Shared utilities

export function generateUUID(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        const r = Math.random() * 16 | 0;
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

export function generateSlug(name: string): string {
    return name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        + '-' + Date.now().toString(36);
}

export function generateSessionId(): string {
    return 'sess_' + Date.now().toString(36) + '_' + Math.random().toString(36).substr(2, 9);
}

export function delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

export function formatBytes(bytes: number, decimals = 2): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

export function formatNumber(num: number): string {
    return new Intl.NumberFormat().format(num);
}

export function getCurrentBillingPeriod(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function parseCronExpression(expression: string): {
    minute: string;
    hour: string;
    dayOfMonth: string;
    month: string;
    dayOfWeek: string;
} {
    const parts = expression.split(' ');
    if (parts.length !== 5) {
        throw new Error('Invalid cron expression: must have 5 parts');
    }
    return {
        minute: parts[0],
        hour: parts[1],
        dayOfMonth: parts[2],
        month: parts[3],
        dayOfWeek: parts[4]
    };
}

export function getNextCronRun(expression: string): Date | null {
    try {
        const parts = expression.split(' ');
        if (parts.length !== 5) return null;
        
        // Simple implementation - just adds 1 hour for */1 patterns
        // In production, use a proper cron parser like node-cron
        const now = new Date();
        const next = new Date(now);
        
        if (parts[0] === '*/1') {
            next.setMinutes(now.getMinutes() + 1);
        } else if (parts[1] === '*/1') {
            next.setHours(now.getHours() + 1);
        } else {
            next.setHours(now.getHours() + 1);
        }
        
        return next;
    } catch {
        return null;
    }
}

export function sanitizePath(path: string): string {
    // Remove null bytes and prevent path traversal
    return path
        .replace(/\0/g, '')
        .replace(/\.\./g, '')
        .replace(/\/+/g, '/')
        .replace(/^\/+/, '/');
}

export function getParentPath(path: string): string {
    const sanitized = sanitizePath(path);
    const parts = sanitized.split('/').filter(p => p);
    parts.pop();
    return '/' + parts.join('/');
}

export function getFileName(path: string): string {
    const sanitized = sanitizePath(path);
    const parts = sanitized.split('/').filter(p => p);
    return parts[parts.length - 1] || '';
}

export function isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

export function isValidSlug(slug: string): boolean {
    const slugRegex = /^[a-z0-9-]+$/;
    return slugRegex.test(slug) && slug.length >= 3 && slug.length <= 100;
}

export function truncate(str: string, maxLength: number): string {
    if (str.length <= maxLength) return str;
    return str.slice(0, maxLength - 3) + '...';
}

export function safeJSONParse<T>(str: string, defaultValue: T): T {
    try {
        return JSON.parse(str) as T;
    } catch {
        return defaultValue;
    }
}

export function maskString(str: string, visibleStart = 4, visibleEnd = 4): string {
    if (str.length <= visibleStart + visibleEnd) return str;
    return str.slice(0, visibleStart) + '****' + str.slice(-visibleEnd);
}

export function hashString(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
    }
    return Math.abs(hash);
}

export function chunkArray<T>(array: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
        chunks.push(array.slice(i, i + size));
    }
    return chunks;
}

export function debounce<T extends (...args: any[]) => void>(
    func: T,
    wait: number
): (...args: Parameters<T>) => void {
    let timeout: NodeJS.Timeout;
    return (...args: Parameters<T>) => {
        clearTimeout(timeout);
        timeout = setTimeout(() => func(...args), wait);
    };
}

export function throttle<T extends (...args: any[]) => void>(
    func: T,
    limit: number
): (...args: Parameters<T>) => void {
    let inThrottle = false;
    return (...args: Parameters<T>) => {
        if (!inThrottle) {
            func(...args);
            inThrottle = true;
            setTimeout(() => inThrottle = false, limit);
        }
    };
}
