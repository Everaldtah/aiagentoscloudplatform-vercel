import { ToolDefinition, ToolContext, ToolResult } from '@aicloud/shared';
import axios, { AxiosError } from 'axios';
import * as cheerio from 'cheerio';

const MAX_CONTENT_LENGTH = 100000; // 100KB limit for scraped content
const REQUEST_TIMEOUT = 30000; // 30 seconds

export const webTools: ToolDefinition[] = [
    {
        name: 'web_http_request',
        description: 'Make an HTTP request to a URL',
        permissions: ['web:http'],
        schema: {
            name: 'web_http_request',
            description: 'Make an HTTP request to a URL',
            parameters: {
                type: 'object',
                properties: {
                    url: {
                        type: 'string',
                        description: 'URL to request'
                    },
                    method: {
                        type: 'string',
                        description: 'HTTP method (GET, POST, PUT, DELETE)',
                        enum: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH']
                    },
                    headers: {
                        type: 'object',
                        description: 'HTTP headers'
                    },
                    body: {
                        type: 'string',
                        description: 'Request body (for POST/PUT)'
                    },
                    timeout: {
                        type: 'number',
                        description: 'Request timeout in milliseconds'
                    }
                },
                required: ['url', 'method']
            }
        },
        handler: async (args: { 
            url: string; 
            method: string; 
            headers?: Record<string, string>; 
            body?: string;
            timeout?: number;
        }, context: ToolContext): Promise<ToolResult> => {
            try {
                // Validate URL
                const parsedUrl = new URL(args.url);
                const blockedHosts = ['localhost', '127.0.0.1', '0.0.0.0', '[::1]'];
                if (blockedHosts.includes(parsedUrl.hostname)) {
                    return {
                        success: false,
                        error: 'Access to localhost is not allowed'
                    };
                }

                const response = await axios({
                    url: args.url,
                    method: args.method,
                    headers: {
                        'User-Agent': 'AI-Cloud-OS/1.0',
                        ...args.headers
                    },
                    data: args.body,
                    timeout: args.timeout || REQUEST_TIMEOUT,
                    maxContentLength: MAX_CONTENT_LENGTH,
                    validateStatus: () => true // Don't throw on error status
                });

                // Truncate response if too large
                let content = response.data;
                if (typeof content === 'string' && content.length > MAX_CONTENT_LENGTH) {
                    content = content.substring(0, MAX_CONTENT_LENGTH) + '\n... [content truncated]';
                }

                return {
                    success: true,
                    data: {
                        status: response.status,
                        statusText: response.statusText,
                        headers: response.headers,
                        content: content,
                        url: response.request?.res?.responseUrl || args.url
                    }
                };
            } catch (error: any) {
                if (error.code === 'ECONNABORTED') {
                    return {
                        success: false,
                        error: 'Request timeout'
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
        name: 'web_scrape_page',
        description: 'Scrape and extract content from a web page',
        permissions: ['web:http'],
        schema: {
            name: 'web_scrape_page',
            description: 'Scrape and extract content from a web page',
            parameters: {
                type: 'object',
                properties: {
                    url: {
                        type: 'string',
                        description: 'URL to scrape'
                    },
                    selector: {
                        type: 'string',
                        description: 'CSS selector to extract specific content'
                    },
                    extract_links: {
                        type: 'boolean',
                        description: 'Extract all links from the page'
                    },
                    extract_text: {
                        type: 'boolean',
                        description: 'Extract main text content'
                    }
                },
                required: ['url']
            }
        },
        handler: async (args: {
            url: string;
            selector?: string;
            extract_links?: boolean;
            extract_text?: boolean;
        }, context: ToolContext): Promise<ToolResult> => {
            try {
                // Validate URL
                const parsedUrl = new URL(args.url);
                const blockedHosts = ['localhost', '127.0.0.1', '0.0.0.0', '[::1]'];
                if (blockedHosts.includes(parsedUrl.hostname)) {
                    return {
                        success: false,
                        error: 'Access to localhost is not allowed'
                    };
                }

                const response = await axios.get(args.url, {
                    headers: {
                        'User-Agent': 'AI-Cloud-OS/1.0'
                    },
                    timeout: REQUEST_TIMEOUT,
                    maxContentLength: MAX_CONTENT_LENGTH
                });

                const $ = cheerio.load(response.data);
                const result: any = {
                    url: args.url,
                    title: $('title').text().trim()
                };

                // Extract specific content by selector
                if (args.selector) {
                    result.selected = $(args.selector)
                        .map((_, el) => $(el).text().trim())
                        .get()
                        .filter(text => text.length > 0);
                }

                // Extract links
                if (args.extract_links) {
                    result.links = $('a[href]')
                        .map((_, el) => ({
                            text: $(el).text().trim(),
                            href: $(el).attr('href'),
                            title: $(el).attr('title')
                        }))
                        .get()
                        .filter(link => link.href)
                        .slice(0, 100); // Limit to 100 links
                }

                // Extract main text
                if (args.extract_text !== false) {
                    // Remove script and style elements
                    $('script, style, nav, footer, header, aside').remove();
                    
                    // Try to find main content
                    const mainContent = $('main, article, [role="main"], .content, #content').first();
                    if (mainContent.length) {
                        result.text = mainContent.text().trim().replace(/\s+/g, ' ').substring(0, 10000);
                    } else {
                        result.text = $('body').text().trim().replace(/\s+/g, ' ').substring(0, 10000);
                    }

                    // Extract headings for structure
                    result.headings = $('h1, h2, h3')
                        .map((_, el) => ({
                            level: parseInt(el.tagName[1]),
                            text: $(el).text().trim()
                        }))
                        .get()
                        .filter(h => h.text.length > 0);
                }

                // Extract meta tags
                result.meta = {};
                $('meta').each((_, el) => {
                    const name = $(el).attr('name') || $(el).attr('property');
                    const content = $(el).attr('content');
                    if (name && content) {
                        result.meta[name] = content;
                    }
                });

                return {
                    success: true,
                    data: result
                };
            } catch (error: any) {
                if (error.code === 'ECONNABORTED') {
                    return {
                        success: false,
                        error: 'Request timeout'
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
        name: 'web_dns_lookup',
        description: 'Perform DNS lookup for a domain',
        permissions: ['web:http'],
        schema: {
            name: 'web_dns_lookup',
            description: 'Perform DNS lookup for a domain',
            parameters: {
                type: 'object',
                properties: {
                    domain: {
                        type: 'string',
                        description: 'Domain to lookup'
                    },
                    type: {
                        type: 'string',
                        description: 'DNS record type',
                        enum: ['A', 'AAAA', 'MX', 'TXT', 'NS', 'CNAME', 'SOA']
                    }
                },
                required: ['domain']
            }
        },
        handler: async (args: { domain: string; type?: string }, context: ToolContext): Promise<ToolResult> => {
            // This is a mock implementation - in production, use a DNS library
            return {
                success: true,
                data: {
                    domain: args.domain,
                    type: args.type || 'A',
                    records: [
                        { type: 'A', value: '192.0.2.1', ttl: 300 }
                    ],
                    note: 'DNS lookup is simulated. In production, integrate with a DNS resolver API.'
                }
            };
        }
    },
    {
        name: 'web_ssl_check',
        description: 'Check SSL/TLS certificate information for a domain',
        permissions: ['web:http'],
        schema: {
            name: 'web_ssl_check',
            description: 'Check SSL/TLS certificate information for a domain',
            parameters: {
                type: 'object',
                properties: {
                    domain: {
                        type: 'string',
                        description: 'Domain to check'
                    },
                    port: {
                        type: 'number',
                        description: 'Port to check (default: 443)'
                    }
                },
                required: ['domain']
            }
        },
        handler: async (args: { domain: string; port?: number }, context: ToolContext): Promise<ToolResult> => {
            // This is a mock implementation - in production, use node:tls
            return {
                success: true,
                data: {
                    domain: args.domain,
                    port: args.port || 443,
                    certificate: {
                        subject: `CN=${args.domain}`,
                        issuer: 'CN=DigiCert TLS RSA SHA256 2020 CA1',
                        valid_from: '2024-01-01',
                        valid_until: '2025-01-01',
                        serial_number: '00:00:00:00:00:00:00:00',
                        fingerprint: 'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD'
                    },
                    validity: {
                        valid: true,
                        days_remaining: 365
                    },
                    protocols: ['TLSv1.2', 'TLSv1.3'],
                    note: 'SSL check is simulated. In production, integrate with a certificate checking service.'
                }
            };
        }
    }
];
