'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { ArrowLeft, Loader2 } from 'lucide-react';
import Link from 'next/link';

// Comprehensive model list - must match AVAILABLE_MODELS in packages/shared/src/llm-providers.ts
const MODEL_GROUPS = {
  openai: {
    name: 'OpenAI',
    models: [
      { value: 'gpt-4o-mini', label: 'GPT-4o Mini', description: 'Fast, Cost-effective - Best for most tasks' },
      { value: 'gpt-4o', label: 'GPT-4o', description: 'Most Capable - Best for complex tasks' },
    ]
  },
  openrouter: {
    name: 'OpenRouter',
    models: [
      { value: 'anthropic/claude-3.5-sonnet', label: 'Claude 3.5 Sonnet', description: 'High capability reasoning' },
      { value: 'anthropic/claude-3.5-haiku', label: 'Claude 3.5 Haiku', description: 'Fast & efficient' },
      { value: 'anthropic/claude-3-opus', label: 'Claude 3 Opus', description: 'Most capable Claude model' },
      { value: 'anthropic/claude-3-sonnet', label: 'Claude 3 Sonnet', description: 'Balanced performance' },
      { value: 'google/gemini-pro-1.5', label: 'Gemini Pro 1.5', description: "Google's flagship model" },
      { value: 'google/gemini-flash-1.5', label: 'Gemini Flash 1.5', description: 'Fast Gemini variant' },
      { value: 'meta-llama/llama-3.1-405b', label: 'Llama 3.1 405B', description: 'Largest open source model' },
      { value: 'meta-llama/llama-3.1-70b', label: 'Llama 3.1 70B', description: 'Open source, balanced' },
      { value: 'meta-llama/llama-3.1-8b', label: 'Llama 3.1 8B', description: 'Lightweight open source' },
      { value: 'mistralai/mistral-large', label: 'Mistral Large', description: 'Mistral flagship' },
      { value: 'mistralai/mistral-medium', label: 'Mistral Medium', description: 'Balanced Mistral model' },
      { value: 'mistralai/mistral-small', label: 'Mistral Small', description: 'Fast & cost-effective' },
      { value: 'deepseek/deepseek-chat', label: 'DeepSeek Chat', description: 'Chinese AI model' },
      { value: 'qwen/qwen-2.5-72b', label: 'Qwen 2.5 72B', description: "Alibaba's model" },
    ]
  },
  glmai: {
    name: 'GLM.ai (Zhipu AI)',
    models: [
      { value: 'glm-4-plus', label: 'GLM-4 Plus', description: 'Zhipu AI flagship model' },
      { value: 'glm-4', label: 'GLM-4', description: 'Zhipu AI standard model' },
      { value: 'glm-4-air', label: 'GLM-4 Air', description: 'Lightweight GLM model' },
    ]
  }
};

// Flatten models for easier access
const ALL_MODELS = Object.values(MODEL_GROUPS).flatMap(group => group.models);

const TOOL_PERMISSIONS = [
  { value: 'filesystem:read', label: 'Read Files', description: 'Read files from the virtual filesystem' },
  { value: 'filesystem:write', label: 'Write Files', description: 'Create and modify files' },
  { value: 'web:http', label: 'HTTP Requests', description: 'Make web requests and scrape pages' },
  { value: 'scheduler:cron', label: 'Cron Jobs', description: 'Schedule recurring tasks' },
  { value: 'security:scan', label: 'Security Scans', description: 'Run vulnerability scans' },
  { value: 'messaging:webhook', label: 'Webhooks', description: 'Send webhook notifications' },
];

export default function NewAgentPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [systemPrompt, setSystemPrompt] = useState(
    'You are an AI-powered virtual Linux server. Respond to commands as a Linux system would. You have access to tools for file operations, web requests, and scheduled tasks.'
  );
  const [model, setModel] = useState('gpt-4o-mini');
  const [selectedPermissions, setSelectedPermissions] = useState([
    'filesystem:read',
    'filesystem:write',
    'web:http',
    'scheduler:cron',
  ]);

  const createMutation = useMutation({
    mutationFn: async (data: {
      name: string;
      description: string;
      systemPrompt: string;
      model: string;
      toolPermissions: string[];
    }) => {
      const response = await api.post('/api/agents', data);
      return response.data;
    },
    onSuccess: () => {
      router.push('/dashboard/agents');
    },
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate({
      name,
      description,
      systemPrompt,
      model,
      toolPermissions: selectedPermissions,
    });
  };

  const togglePermission = (permission: string) => {
    setSelectedPermissions((prev) =>
      prev.includes(permission)
        ? prev.filter((p) => p !== permission)
        : [...prev, permission]
    );
  };

  return (
    <DashboardLayout>
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="flex items-center gap-4 mb-6">
          <Link
            href="/dashboard/agents"
            className="text-gray-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-white">Create New Agent</h1>
            <p className="text-gray-400">
              Configure your AI-powered virtual server
            </p>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {createMutation.isError && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 px-4 py-3 rounded-lg">
              {(createMutation.error as any)?.response?.data?.error?.message ||
                'Failed to create agent'}
            </div>
          )}

          <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-6">
            {/* Name */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                placeholder="My Virtual Server"
                required
                maxLength={100}
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                placeholder="What will this agent be used for?"
                rows={2}
                maxLength={500}
              />
            </div>

            {/* Model */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                AI Model
              </label>
              {Object.entries(MODEL_GROUPS).map(([providerKey, group]) => (
                <div key={providerKey} className="mb-4">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                    {group.name}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {group.models.map((m) => (
                      <label
                        key={m.value}
                        className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                          model === m.value
                            ? 'border-green-500 bg-green-500/10'
                            : 'border-gray-700 bg-gray-800 hover:border-gray-600'
                        }`}
                      >
                        <input
                          type="radio"
                          name="model"
                          value={m.value}
                          checked={model === m.value}
                          onChange={(e) => setModel(e.target.value)}
                          className="mt-1"
                        />
                        <div>
                          <p className="text-sm font-medium text-white">{m.label}</p>
                          <p className="text-xs text-gray-500">{m.description}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* System Prompt */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                System Prompt
              </label>
              <textarea
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent font-mono text-sm"
                rows={4}
                maxLength={10000}
              />
              <p className="text-xs text-gray-500 mt-1">
                Defines how the AI behaves and responds to commands
              </p>
            </div>

            {/* Tool Permissions */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Tool Permissions
              </label>
              <div className="space-y-2">
                {TOOL_PERMISSIONS.map((permission) => (
                  <label
                    key={permission.value}
                    className="flex items-start gap-3 p-3 rounded-lg border border-gray-700 bg-gray-800 hover:border-gray-600 cursor-pointer transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={selectedPermissions.includes(permission.value)}
                      onChange={() => togglePermission(permission.value)}
                      className="mt-1"
                    />
                    <div>
                      <p className="text-sm font-medium text-white">
                        {permission.label}
                      </p>
                      <p className="text-xs text-gray-500">
                        {permission.description}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-4">
            <Link
              href="/dashboard/agents"
              className="text-gray-400 hover:text-white font-medium transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={createMutation.isPending || !name.trim()}
              className="bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-6 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {createMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Creating...
                </>
              ) : (
                'Create Agent'
              )}
            </button>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
}
