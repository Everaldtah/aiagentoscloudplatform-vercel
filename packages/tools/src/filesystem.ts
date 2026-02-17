import { ToolDefinition, ToolContext, ToolResult, VirtualFile } from '@aicloud/shared';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const s3Client = new S3Client({
    region: process.env.AWS_REGION || 'us-east-1',
    endpoint: process.env.S3_ENDPOINT,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || ''
    },
    forcePathStyle: true
});

const BUCKET_NAME = process.env.S3_BUCKET_NAME || 'aicloud-storage';

function getAgentPrefix(agentId: string): string {
    return `agents/${agentId}/`;
}

function getS3Key(agentId: string, filePath: string): string {
    const sanitized = filePath.replace(/^\/+/, '');
    return `${getAgentPrefix(agentId)}${sanitized}`;
}

// In-memory filesystem cache for fast operations
const fileCache = new Map<string, VirtualFile>();

export const filesystemTools: ToolDefinition[] = [
    {
        name: 'fs_read',
        description: 'Read the contents of a file',
        permissions: ['filesystem:read'],
        schema: {
            name: 'fs_read',
            description: 'Read the contents of a file',
            parameters: {
                type: 'object',
                properties: {
                    path: {
                        type: 'string',
                        description: 'Path to the file to read'
                    }
                },
                required: ['path']
            }
        },
        handler: async (args: { path: string }, context: ToolContext): Promise<ToolResult> => {
            try {
                const key = getS3Key(context.agentId, args.path);
                
                const command = new GetObjectCommand({
                    Bucket: BUCKET_NAME,
                    Key: key
                });
                
                const response = await s3Client.send(command);
                const content = await response.Body?.transformToString() || '';
                
                return {
                    success: true,
                    data: { content, path: args.path }
                };
            } catch (error: any) {
                if (error.name === 'NoSuchKey') {
                    return {
                        success: false,
                        error: `File not found: ${args.path}`
                    };
                }
                return {
                    success: false,
                    error: error.message
                };
            }
        }
    },
    {
        name: 'fs_write',
        description: 'Write content to a file',
        permissions: ['filesystem:write'],
        schema: {
            name: 'fs_write',
            description: 'Write content to a file',
            parameters: {
                type: 'object',
                properties: {
                    path: {
                        type: 'string',
                        description: 'Path to the file to write'
                    },
                    content: {
                        type: 'string',
                        description: 'Content to write'
                    }
                },
                required: ['path', 'content']
            }
        },
        handler: async (args: { path: string; content: string }, context: ToolContext): Promise<ToolResult> => {
            try {
                const key = getS3Key(context.agentId, args.path);
                
                const command = new PutObjectCommand({
                    Bucket: BUCKET_NAME,
                    Key: key,
                    Body: args.content,
                    ContentType: 'text/plain',
                    Metadata: {
                        'agent-id': context.agentId,
                        'created-by': context.userId
                    }
                });
                
                await s3Client.send(command);
                
                // Update cache
                const file: VirtualFile = {
                    path: args.path,
                    name: args.path.split('/').pop() || '',
                    size: Buffer.byteLength(args.content),
                    isDirectory: false,
                    mimeType: 'text/plain',
                    modifiedAt: new Date()
                };
                fileCache.set(`${context.agentId}:${args.path}`, file);
                
                return {
                    success: true,
                    data: { path: args.path, bytesWritten: Buffer.byteLength(args.content) }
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
        name: 'fs_list',
        description: 'List files and directories in a path',
        permissions: ['filesystem:read'],
        schema: {
            name: 'fs_list',
            description: 'List files and directories in a path',
            parameters: {
                type: 'object',
                properties: {
                    path: {
                        type: 'string',
                        description: 'Path to list (default: /)'
                    }
                },
                required: ['path']
            }
        },
        handler: async (args: { path: string }, context: ToolContext): Promise<ToolResult> => {
            try {
                const prefix = getS3Key(context.agentId, args.path);
                const normalizedPrefix = prefix.endsWith('/') ? prefix : prefix + '/';
                
                const command = new ListObjectsV2Command({
                    Bucket: BUCKET_NAME,
                    Prefix: normalizedPrefix,
                    Delimiter: '/'
                });
                
                const response = await s3Client.send(command);
                
                const files: VirtualFile[] = [];
                
                // Process common prefixes (directories)
                response.CommonPrefixes?.forEach(prefix => {
                    const dirName = prefix.Prefix?.replace(normalizedPrefix, '').replace(/\/$/, '') || '';
                    if (dirName) {
                        files.push({
                            path: `${args.path}/${dirName}`.replace(/\/+/g, '/'),
                            name: dirName,
                            size: 0,
                            isDirectory: true,
                            mimeType: 'directory',
                            modifiedAt: new Date()
                        });
                    }
                });
                
                // Process files
                response.Contents?.forEach(obj => {
                    const fileName = obj.Key?.replace(normalizedPrefix, '') || '';
                    if (fileName && fileName !== '/') {
                        files.push({
                            path: `${args.path}/${fileName}`.replace(/\/+/g, '/'),
                            name: fileName,
                            size: obj.Size || 0,
                            isDirectory: false,
                            mimeType: 'application/octet-stream',
                            modifiedAt: obj.LastModified || new Date()
                        });
                    }
                });
                
                return {
                    success: true,
                    data: { path: args.path, files }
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
        name: 'fs_delete',
        description: 'Delete a file or directory',
        permissions: ['filesystem:write'],
        schema: {
            name: 'fs_delete',
            description: 'Delete a file or directory',
            parameters: {
                type: 'object',
                properties: {
                    path: {
                        type: 'string',
                        description: 'Path to delete'
                    },
                    recursive: {
                        type: 'boolean',
                        description: 'Delete recursively if directory'
                    }
                },
                required: ['path']
            }
        },
        handler: async (args: { path: string; recursive?: boolean }, context: ToolContext): Promise<ToolResult> => {
            try {
                const key = getS3Key(context.agentId, args.path);
                
                const command = new DeleteObjectCommand({
                    Bucket: BUCKET_NAME,
                    Key: key
                });
                
                await s3Client.send(command);
                
                // Remove from cache
                fileCache.delete(`${context.agentId}:${args.path}`);
                
                return {
                    success: true,
                    data: { deleted: args.path }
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
        name: 'fs_mkdir',
        description: 'Create a directory',
        permissions: ['filesystem:write'],
        schema: {
            name: 'fs_mkdir',
            description: 'Create a directory',
            parameters: {
                type: 'object',
                properties: {
                    path: {
                        type: 'string',
                        description: 'Path to create'
                    }
                },
                required: ['path']
            }
        },
        handler: async (args: { path: string }, context: ToolContext): Promise<ToolResult> => {
            try {
                // S3 doesn't have real directories, create a placeholder
                const key = getS3Key(context.agentId, args.path);
                const normalizedKey = key.endsWith('/') ? key : key + '/';
                
                const command = new PutObjectCommand({
                    Bucket: BUCKET_NAME,
                    Key: normalizedKey + '.keep',
                    Body: '',
                    ContentType: 'application/x-directory',
                    Metadata: {
                        'agent-id': context.agentId,
                        'created-by': context.userId,
                        'type': 'directory'
                    }
                });
                
                await s3Client.send(command);
                
                return {
                    success: true,
                    data: { created: args.path }
                };
            } catch (error: any) {
                return {
                    success: false,
                    error: error.message
                };
            }
        }
    }
];

export async function getFileUrl(agentId: string, filePath: string, expiresIn: number = 3600): Promise<string> {
    const key = getS3Key(agentId, filePath);
    const command = new GetObjectCommand({
        Bucket: BUCKET_NAME,
        Key: key
    });
    return getSignedUrl(s3Client, command, { expiresIn });
}

export async function uploadFile(agentId: string, filePath: string, content: Buffer, mimeType: string): Promise<void> {
    const key = getS3Key(agentId, filePath);
    const command = new PutObjectCommand({
        Bucket: BUCKET_NAME,
        Key: key,
        Body: content,
        ContentType: mimeType,
        Metadata: {
            'agent-id': agentId
        }
    });
    await s3Client.send(command);
}
