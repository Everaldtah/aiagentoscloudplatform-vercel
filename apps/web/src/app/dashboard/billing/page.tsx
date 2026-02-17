'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { formatNumber, formatBytes } from '@/lib/utils';
import { CreditCard, Check, Loader2 } from 'lucide-react';
import { useState } from 'react';

interface Plan {
  id: string;
  name: string;
  description: string;
  price: number;
  priceId: string | null;
  limits: {
    max_agents: number;
    max_storage_mb: number;
    max_tokens_monthly: number;
    max_cron_jobs: number;
    max_file_size_mb: number;
  };
}

interface Usage {
  billingPeriod: string;
  usage: {
    tokens: number;
    storageBytes: number;
    toolExecutions: number;
    cronRuns: number;
  };
  limits: {
    tokens: number;
    storageBytes: number;
    toolExecutions: number;
    cronRuns: number;
  };
}

export default function BillingPage() {
  const [isLoading, setIsLoading] = useState(false);

  const { data: plans } = useQuery({
    queryKey: ['plans'],
    queryFn: async () => {
      const response = await api.get('/api/billing/plans');
      return response.data.data as Plan[];
    },
  });

  const { data: subscription } = useQuery({
    queryKey: ['subscription'],
    queryFn: async () => {
      const response = await api.get('/api/billing/subscription');
      return response.data.data;
    },
  });

  const { data: usage } = useQuery({
    queryKey: ['usage'],
    queryFn: async () => {
      const response = await api.get('/api/billing/usage');
      return response.data.data as Usage;
    },
  });

  const handleSubscribe = async (priceId: string | null) => {
    if (!priceId) return;
    
    setIsLoading(true);
    try {
      const response = await api.post('/api/billing/checkout', {
        priceId,
        successUrl: `${window.location.origin}/dashboard/billing?success=true`,
        cancelUrl: `${window.location.origin}/dashboard/billing?canceled=true`,
      });
      
      if (response.data.data.url) {
        window.location.href = response.data.data.url;
      }
    } catch (error) {
      console.error('Checkout failed:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const currentPlan = subscription?.plan || 'free';

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-white">Billing</h1>
          <p className="text-gray-400">Manage your subscription and usage</p>
        </div>

        {/* Usage Overview */}
        {usage && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
            <h2 className="text-lg font-semibold text-white mb-4">
              Usage ({usage.billingPeriod})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-gray-800 rounded-lg p-4">
                <p className="text-sm text-gray-500 mb-1">Tokens</p>
                <p className="text-2xl font-bold text-white">
                  {formatNumber(usage.usage.tokens)}
                </p>
                <p className="text-xs text-gray-500">
                  of {formatNumber(usage.limits.tokens)}
                </p>
              </div>
              <div className="bg-gray-800 rounded-lg p-4">
                <p className="text-sm text-gray-500 mb-1">Storage</p>
                <p className="text-2xl font-bold text-white">
                  {formatBytes(usage.usage.storageBytes)}
                </p>
                <p className="text-xs text-gray-500">
                  of {formatBytes(usage.limits.storageBytes)}
                </p>
              </div>
              <div className="bg-gray-800 rounded-lg p-4">
                <p className="text-sm text-gray-500 mb-1">Tool Executions</p>
                <p className="text-2xl font-bold text-white">
                  {formatNumber(usage.usage.toolExecutions)}
                </p>
                <p className="text-xs text-gray-500">
                  {usage.limits.toolExecutions === Infinity ? 'Unlimited' : `of ${usage.limits.toolExecutions}`}
                </p>
              </div>
              <div className="bg-gray-800 rounded-lg p-4">
                <p className="text-sm text-gray-500 mb-1">Cron Jobs</p>
                <p className="text-2xl font-bold text-white">
                  {formatNumber(usage.usage.cronRuns)}
                </p>
                <p className="text-xs text-gray-500">
                  of {usage.limits.cronRuns}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Plans */}
        <div>
          <h2 className="text-lg font-semibold text-white mb-4">Plans</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {plans?.map((plan) => (
              <div
                key={plan.id}
                className={`bg-gray-900 border rounded-xl p-6 ${
                  currentPlan === plan.id
                    ? 'border-green-500'
                    : 'border-gray-800'
                }`}
              >
                {currentPlan === plan.id && (
                  <span className="inline-flex items-center gap-1 bg-green-500/10 text-green-500 text-xs font-medium px-2 py-1 rounded-full mb-4">
                    <Check className="w-3 h-3" />
                    Current Plan
                  </span>
                )}
                
                <h3 className="text-xl font-bold text-white mb-1">
                  {plan.name}
                </h3>
                <p className="text-gray-400 text-sm mb-4">
                  {plan.description}
                </p>
                
                <div className="mb-6">
                  <span className="text-3xl font-bold text-white">
                    ${(plan.price / 100).toFixed(0)}
                  </span>
                  <span className="text-gray-500">/month</span>
                </div>

                <ul className="space-y-2 mb-6">
                  <li className="flex items-center gap-2 text-sm text-gray-300">
                    <Check className="w-4 h-4 text-green-500" />
                    {plan.limits.max_agents} agents
                  </li>
                  <li className="flex items-center gap-2 text-sm text-gray-300">
                    <Check className="w-4 h-4 text-green-500" />
                    {plan.limits.max_storage_mb} MB storage
                  </li>
                  <li className="flex items-center gap-2 text-sm text-gray-300">
                    <Check className="w-4 h-4 text-green-500" />
                    {formatNumber(plan.limits.max_tokens_monthly)} tokens/month
                  </li>
                  <li className="flex items-center gap-2 text-sm text-gray-300">
                    <Check className="w-4 h-4 text-green-500" />
                    {plan.limits.max_cron_jobs} cron jobs
                  </li>
                </ul>

                {currentPlan === plan.id ? (
                  <button
                    disabled
                    className="w-full bg-gray-800 text-gray-400 font-medium py-2 px-4 rounded-lg cursor-default"
                  >
                    Current Plan
                  </button>
                ) : (
                  <button
                    onClick={() => handleSubscribe(plan.priceId)}
                    disabled={isLoading || !plan.priceId}
                    className="w-full bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {isLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : plan.price === 0 ? (
                      'Downgrade'
                    ) : (
                      'Subscribe'
                    )}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Payment Method */}
        {subscription?.status === 'active' && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
            <h2 className="text-lg font-semibold text-white mb-4">
              Payment Method
            </h2>
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gray-800 rounded-lg flex items-center justify-center">
                <CreditCard className="w-6 h-6 text-gray-400" />
              </div>
              <div>
                <p className="text-white font-medium">Manage your subscription</p>
                <p className="text-gray-500 text-sm">
                  Update payment method or cancel subscription
                </p>
              </div>
              <button
                onClick={async () => {
                  const response = await api.post('/api/billing/portal', {
                    returnUrl: window.location.href,
                  });
                  if (response.data.data.url) {
                    window.location.href = response.data.data.url;
                  }
                }}
                className="ml-auto bg-gray-800 hover:bg-gray-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
              >
                Manage
              </button>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
