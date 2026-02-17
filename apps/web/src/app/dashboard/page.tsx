'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useAuth } from '@/components/providers/auth-provider';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { formatDate, getStatusColor } from '@/lib/utils';
import { Server, Plus, Activity, HardDrive, Terminal } from 'lucide-react';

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

export default function DashboardPage() {
  const { user } = useAuth();
  
  const { data: agents, isLoading } = useQuery({
    queryKey: ['agents'],
    queryFn: async () => {
      const response = await api.get('/api/agents');
      return response.data.data as Agent[];
    },
  });

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Dashboard</h1>
            <p className="text-gray-400">
              Welcome back, {user?.name || user?.email}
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

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-blue-500/10 rounded-lg flex items-center justify-center">
                <Server className="w-6 h-6 text-blue-500" />
              </div>
              <div>
                <p className="text-gray-400 text-sm">Total Agents</p>
                <p className="text-2xl font-bold text-white">
                  {agents?.length || 0}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-green-500/10 rounded-lg flex items-center justify-center">
                <Activity className="w-6 h-6 text-green-500" />
              </div>
              <div>
                <p className="text-gray-400 text-sm">Active</p>
                <p className="text-2xl font-bold text-white">
                  {agents?.filter(a => a.status === 'running').length || 0}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-purple-500/10 rounded-lg flex items-center justify-center">
                <HardDrive className="w-6 h-6 text-purple-500" />
              </div>
              <div>
                <p className="text-gray-400 text-sm">Plan</p>
                <p className="text-2xl font-bold text-white capitalize">
                  {user?.plan || 'Free'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Agents List */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-800">
            <h2 className="text-lg font-semibold text-white">Your Agents</h2>
          </div>

          {isLoading ? (
            <div className="p-8 text-center">
              <div className="spinner mx-auto mb-4" />
              <p className="text-gray-400">Loading agents...</p>
            </div>
          ) : agents?.length === 0 ? (
            <div className="p-8 text-center">
              <Server className="w-12 h-12 text-gray-600 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-white mb-2">
                No agents yet
              </h3>
              <p className="text-gray-400 mb-4">
                Create your first AI-powered virtual server
              </p>
              <Link
                href="/dashboard/agents/new"
                className="inline-flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
              >
                <Plus className="w-4 h-4" />
                Create Agent
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-gray-800">
              {agents.map((agent) => (
                <div
                  key={agent.id}
                  className="p-6 hover:bg-gray-800/50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-gray-800 rounded-lg flex items-center justify-center">
                        <Terminal className="w-5 h-5 text-gray-400" />
                      </div>
                      <div>
                        <Link
                          href={`/dashboard/agents/${agent.id}`}
                          className="text-white font-medium hover:text-green-500 transition-colors"
                        >
                          {agent.name}
                        </Link>
                        <p className="text-sm text-gray-500">
                          {agent.model} • Created {formatDate(agent.createdAt)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <span
                          className={`inline-flex items-center gap-1.5 text-sm font-medium ${getStatusColor(
                            agent.status
                          )}`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              agent.status === 'running'
                                ? 'bg-green-500 animate-pulse'
                                : 'bg-gray-500'
                            }`}
                          />
                          {agent.status}
                        </span>
                        <p className="text-xs text-gray-500">
                          {agent.storageUsedMb} MB / {agent.storageQuotaMb} MB
                        </p>
                      </div>
                      <Link
                        href={`/dashboard/terminal/${agent.id}`}
                        className="bg-gray-800 hover:bg-gray-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                      >
                        Open Terminal
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
