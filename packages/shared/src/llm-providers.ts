// LLM Provider Configuration and Model Registry
// Supports OpenAI, OpenRouter, and GLM.ai (Zhipu AI)

export type LLMProvider = 'openai' | 'openrouter' | 'glmai';

export interface LLMModelConfig {
  id: string;
  provider: LLMProvider;
  displayName: string;
  description: string;
}

// Comprehensive list of available models across all providers
export const AVAILABLE_MODELS: LLMModelConfig[] = [
  // ==================== OpenAI Models ====================
  {
    id: 'gpt-4o-mini',
    provider: 'openai',
    displayName: 'GPT-4o Mini',
    description: 'Fast, Cost-effective - Best for most tasks'
  },
  {
    id: 'gpt-4o',
    provider: 'openai',
    displayName: 'GPT-4o',
    description: 'Most Capable - Best for complex tasks'
  },

  // ==================== OpenRouter Models ====================
  // Claude Models
  {
    id: 'anthropic/claude-3.5-sonnet',
    provider: 'openrouter',
    displayName: 'Claude 3.5 Sonnet (via OpenRouter)',
    description: 'High capability reasoning'
  },
  {
    id: 'anthropic/claude-3.5-haiku',
    provider: 'openrouter',
    displayName: 'Claude 3.5 Haiku (via OpenRouter)',
    description: 'Fast & efficient'
  },
  {
    id: 'anthropic/claude-3-opus',
    provider: 'openrouter',
    displayName: 'Claude 3 Opus (via OpenRouter)',
    description: 'Most capable Claude model'
  },
  {
    id: 'anthropic/claude-3-sonnet',
    provider: 'openrouter',
    displayName: 'Claude 3 Sonnet (via OpenRouter)',
    description: 'Balanced performance'
  },

  // Google Models
  {
    id: 'google/gemini-pro-1.5',
    provider: 'openrouter',
    displayName: 'Gemini Pro 1.5 (via OpenRouter)',
    description: "Google's flagship model"
  },
  {
    id: 'google/gemini-flash-1.5',
    provider: 'openrouter',
    displayName: 'Gemini Flash 1.5 (via OpenRouter)',
    description: 'Fast Gemini variant'
  },

  // Meta Llama Models
  {
    id: 'meta-llama/llama-3.1-405b',
    provider: 'openrouter',
    displayName: 'Llama 3.1 405B (via OpenRouter)',
    description: 'Largest open source model'
  },
  {
    id: 'meta-llama/llama-3.1-70b',
    provider: 'openrouter',
    displayName: 'Llama 3.1 70B (via OpenRouter)',
    description: 'Open source, balanced'
  },
  {
    id: 'meta-llama/llama-3.1-8b',
    provider: 'openrouter',
    displayName: 'Llama 3.1 8B (via OpenRouter)',
    description: 'Lightweight open source'
  },

  // Mistral Models
  {
    id: 'mistralai/mistral-large',
    provider: 'openrouter',
    displayName: 'Mistral Large (via OpenRouter)',
    description: 'Mistral flagship'
  },
  {
    id: 'mistralai/mistral-medium',
    provider: 'openrouter',
    displayName: 'Mistral Medium (via OpenRouter)',
    description: 'Balanced Mistral model'
  },
  {
    id: 'mistralai/mistral-small',
    provider: 'openrouter',
    displayName: 'Mistral Small (via OpenRouter)',
    description: 'Fast & cost-effective'
  },

  // OpenAI via OpenRouter
  {
    id: 'openai/gpt-4o',
    provider: 'openrouter',
    displayName: 'GPT-4o (via OpenRouter)',
    description: 'OpenAI through OpenRouter'
  },
  {
    id: 'openai/gpt-4o-mini',
    provider: 'openrouter',
    displayName: 'GPT-4o Mini (via OpenRouter)',
    description: 'Fast via OpenRouter'
  },

  // Other Popular Models
  {
    id: 'deepseek/deepseek-chat',
    provider: 'openrouter',
    displayName: 'DeepSeek Chat (via OpenRouter)',
    description: 'Chinese AI model'
  },
  {
    id: 'qwen/qwen-2.5-72b',
    provider: 'openrouter',
    displayName: 'Qwen 2.5 72B (via OpenRouter)',
    description: "Alibaba's model"
  },

  // ==================== GLM.ai / Zhipu AI Models ====================
  {
    id: 'glm-4-plus',
    provider: 'glmai',
    displayName: 'GLM-4 Plus',
    description: 'Zhipu AI flagship model'
  },
  {
    id: 'glm-4',
    provider: 'glmai',
    displayName: 'GLM-4',
    description: 'Zhipu AI standard model'
  },
  {
    id: 'glm-4-air',
    provider: 'glmai',
    displayName: 'GLM-4 Air',
    description: 'Lightweight GLM model'
  },
];

// Pricing per 1M tokens (in USD cents)
// Format: { input: cents_per_1m_input, output: cents_per_1m_output }
export const PRICING: Record<string, { input: number; output: number }> = {
  // ==================== OpenAI Pricing ====================
  'gpt-4o': { input: 250, output: 500 },       // $2.50/$5.00 per 1M
  'gpt-4o-mini': { input: 15, output: 60 },    // $0.15/$0.60 per 1M

  // ==================== OpenRouter Pricing ====================
  // Claude Pricing (approximate)
  'anthropic/claude-3.5-sonnet': { input: 300, output: 1500 },
  'anthropic/claude-3.5-haiku': { input: 10, output: 50 },
  'anthropic/claude-3-opus': { input: 1500, output: 7500 },
  'anthropic/claude-3-sonnet': { input: 300, output: 1500 },

  // Google Pricing
  'google/gemini-pro-1.5': { input: 70, output: 210 },
  'google/gemini-flash-1.5': { input: 8, output: 24 },

  // Llama Pricing
  'meta-llama/llama-3.1-405b': { input: 80, output: 80 },
  'meta-llama/llama-3.1-70b': { input: 40, output: 40 },
  'meta-llama/llama-3.1-8b': { input: 10, output: 10 },

  // Mistral Pricing
  'mistralai/mistral-large': { input: 200, output: 600 },
  'mistralai/mistral-medium': { input: 125, output: 375 },
  'mistralai/mistral-small': { input: 20, output: 60 },

  // OpenAI via OpenRouter
  'openai/gpt-4o': { input: 250, output: 500 },
  'openai/gpt-4o-mini': { input: 15, output: 60 },

  // Other Models
  'deepseek/deepseek-chat': { input: 14, output: 28 },
  'qwen/qwen-2.5-72b': { input: 10, output: 10 },

  // ==================== GLM.ai Pricing ====================
  'glm-4-plus': { input: 100, output: 100 },
  'glm-4': { input: 70, output: 70 },
  'glm-4-air': { input: 10, output: 10 },
};

// Get model configuration by ID
export function getModelConfig(modelId: string): LLMModelConfig | undefined {
  return AVAILABLE_MODELS.find((m) => m.id === modelId);
}

// Get provider for a specific model
export function getProviderForModel(modelId: string): LLMProvider {
  const config = getModelConfig(modelId);
  return config?.provider || 'openai';
}

// Get base URL for a provider
export function getBaseURLForProvider(provider: LLMProvider): string | undefined {
  switch (provider) {
    case 'openrouter':
      return 'https://openrouter.ai/api/v1';
    case 'glmai':
      return 'https://open.bigmodel.cn/api/paas/v4';
    default:
      return undefined; // OpenAI uses default
  }
}

// Get pricing for a specific model
export function getPricingForModel(modelId: string): { input: number; output: number } {
  return PRICING[modelId] || { input: 10, output: 30 }; // Default pricing
}

// Get API key environment variable name for a provider
export function getAPIKeyEnvVar(provider: LLMProvider): string {
  switch (provider) {
    case 'openai':
      return 'OPENAI_API_KEY';
    case 'openrouter':
      return 'OPENROUTER_API_KEY';
    case 'glmai':
      return 'GLM_API_KEY';
    default:
      return 'OPENAI_API_KEY';
  }
}

// Get all models for a specific provider
export function getModelsByProvider(provider: LLMProvider): LLMModelConfig[] {
  return AVAILABLE_MODELS.filter((m) => m.provider === provider);
}
