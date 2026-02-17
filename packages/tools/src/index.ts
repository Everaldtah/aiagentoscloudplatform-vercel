import { ToolDefinition } from '@aicloud/shared';
import { filesystemTools } from './filesystem';
import { webTools } from './web';
import { securityTools } from './security';
import { schedulerTools } from './scheduler';
import { messagingTools } from './messaging';

export * from './filesystem';
export * from './web';
export * from './security';
export * from './scheduler';
export * from './messaging';

// All available tools
export const allTools: ToolDefinition[] = [
    ...filesystemTools,
    ...webTools,
    ...securityTools,
    ...schedulerTools,
    ...messagingTools
];

// Get tools by permission
export function getToolsByPermission(permissions: string[]): ToolDefinition[] {
    return allTools.filter(tool => 
        tool.permissions.some(perm => 
            permissions.includes(perm) || permissions.includes('*')
        )
    );
}

// Get tool by name
export function getToolByName(name: string): ToolDefinition | undefined {
    return allTools.find(tool => tool.name === name);
}

// Get tool schemas for LLM
export function getToolSchemas(permissions: string[]) {
    const tools = getToolsByPermission(permissions);
    return tools.map(tool => ({
        type: 'function',
        function: {
            name: tool.name,
            description: tool.description,
            parameters: tool.schema.parameters
        }
    }));
}
