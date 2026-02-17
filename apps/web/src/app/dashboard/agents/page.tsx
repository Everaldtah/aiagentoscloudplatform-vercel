'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { api } from '@/lib/api';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { formatDate, getStatusColor } from '@/lib/utils';
import { Server, Plus, Terminal, MoreVertical, Trash2, Edit } from 'lucide-react';
import { useState } from 'react';

interface Agent {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  model: string;
  status: string;
  storageUsedMb: number;
  storageQuotaMb: number;
  createdAt: string;
  lastActiveAt: string | null;
}

export default function AgentsPage() {
  const { data: agents, isLoading, refetch } = useQuery({
    queryKey: ['agents'],
    queryFn: async () => {
      const response = await api.get('/api/agents');
      return response.data.data as Agent[];
    },
  });

  const [deleting, setDeleting] = useState<string | null>(null);

  const handleDelete = async (agentId: string) => {
    if (!confirm('Are you sure you want to delete this agent?')) return;
    
    setDeleting(agentId);
    try {
      await api.delete(`/api/agents/${agentId}`);
      refetch();
    } catch (error) {
      console.error('Failed to delete agent:', error);
    } finally {
      setDeleting(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Agents</h1>
            <p className="text-gray-400">
              Manage your AI-powered virtual servers
            </p>
          </div>
          <Link
            href="/dashboard/agents/new"
            className="bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-lg transition-colors flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            New Agent
          </Link>
        </div>

        {/* Agents Grid */}
        {isLoading ? (
          <div className="text-center py-12">
            <div className="spinner mx-auto mb-4" />
            <p className="text-gray-400">Loading agents...</p>
          </div>
        ) : agents?.length === 0 ? (
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-12 text-center">
            <Server className="w-16 h-16 text-gray-600 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-white mb-2">
              No agents yet
            </h3>
            <p className="text-gray-400 mb-6 max-w-md mx-auto">
              Create your first AI-powered virtual server to start running commands,
              scheduling jobs, and automating tasks.
            </p>
            <Link
              href="/dashboard/agents/new"
              className="inline-flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-6 rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" />
              Create Your First Agent
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {agents.map((agent) => (
              <div
                key={agent.id}
                className="bg-gray-900 border border-gray-800 rounded-xl p-6 hover:border-gray-700 transition-colors"
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="w-12 h-12 bg-gray-800 rounded-lg flex items-center justify-center">
                    <Terminal className="w-6 h-6 text-gray-400" />
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${getStatusColor(
                        agent.status
                      )}`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          agent.status === 'running'
                            ? 'bg-green-500 animate-pulse'
                            : 'bg-gray-500'
                        }`}
                      />
                      {agent.status}
                    </span>
                  </div>
                </div>

                <h3 className="text-lg font-semibold text-white mb-1">
                  {agent.name}
                </h3>
                <p className="text-sm text-gray-500 mb-4">
                  {agent.model}
                </p>

                <div className="space-y-2 mb-4">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">Storage</span>
                    <span className="text-gray-300">
                      {agent.storageUsedMb} / {agent.storageQuotaMb} MB
                    </span>
                  </div>
                  <div className="w-full bg-gray-800 rounded-full h-1.5">
                    <div
                      className="bg-green-600 h-1.5 rounded-full"
                      style={{
                        width: `${Math.min(
                          (agent.storageUsedMb / agent.storageQuotaMb) * 100,
                          100
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-gray-800">
                  <span className="text-xs text-gray-500">
                    Created {formatDate(agent.createdAt)}
                  </span>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/dashboard/terminal/${agent.id}`}
                      className="text-sm bg-green-600/10 hover:bg-green-600/20 text-green-500 px-3 py-1.5 rounded-lg transition-colors"
                    >
                      Open
                    </Link>
                    <button
                      onClick={() => handleDelete(agent.id)}
                      disabled={deleting === agent.id}
                      className="text-gray-500 hover:text-red-500 p-1.5 rounded-lg hover:bg-red-500/10 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
