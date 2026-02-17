import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import { z } from 'zod';
import Stripe from 'stripe';
import { userRepository, usageRepository } from '@aicloud/database';
import { authenticate } from '../middleware/auth';
import { PLAN_LIMITS, getCurrentBillingPeriod } from '@aicloud/shared';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '', {
    apiVersion: '2023-10-16'
});

const checkoutSchema = z.object({
    priceId: z.string(),
    successUrl: z.string(),
    cancelUrl: z.string()
});

export async function billingRoutes(app: FastifyInstance, options: FastifyPluginOptions) {
    app.addHook('preHandler', authenticate);

    // Get current subscription
    app.get('/subscription', async (request, reply) => {
        const user = await userRepository.findById(request.user.userId);
        if (!user) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'User not found' }
            });
        }

        const planLimits = PLAN_LIMITS[user.plan];

        return reply.send({
            success: true,
            data: {
                plan: user.plan,
                status: user.subscription_status,
                currentPeriodEnd: user.subscription_current_period_end,
                limits: planLimits
            }
        });
    });

    // Get usage summary
    app.get('/usage', async (request, reply) => {
        const billingPeriod = getCurrentBillingPeriod();
        const usage = await usageRepository.getUserSummary(request.user.userId, billingPeriod);
        const user = await userRepository.findById(request.user.userId);
        
        if (!user) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'User not found' }
            });
        }

        const planLimits = PLAN_LIMITS[user.plan];

        return reply.send({
            success: true,
            data: {
                billingPeriod,
                usage: {
                    tokens: usage.tokens || 0,
                    storageBytes: usage.storage || 0,
                    toolExecutions: usage.compute || 0,
                    cronRuns: usage.cron || 0
                },
                limits: {
                    tokens: planLimits.max_tokens_monthly,
                    storageBytes: planLimits.max_storage_mb * 1024 * 1024,
                    toolExecutions: Infinity,
                    cronRuns: planLimits.max_cron_jobs
                },
                costCents: usage.cost_cents || 0
            }
        });
    });

    // Create checkout session
    app.post('/checkout', async (request, reply) => {
        const body = checkoutSchema.parse(request.body);

        const user = await userRepository.findById(request.user.userId);
        if (!user) {
            return reply.status(404).send({
                success: false,
                error: { code: 'NOT_FOUND', message: 'User not found' }
            });
        }

        // Create or get Stripe customer
        let customerId = user.stripe_customer_id;
        if (!customerId) {
            const customer = await stripe.customers.create({
                email: user.email,
                name: user.name || undefined,
                metadata: {
                    userId: user.id
                }
            });
            customerId = customer.id;
            await userRepository.update(user.id, { stripe_customer_id: customerId });
        }

        // Create checkout session
        const session = await stripe.checkout.sessions.create({
            customer: customerId,
            payment_method_types: ['card'],
            line_items: [
                {
                    price: body.priceId,
                    quantity: 1
                }
            ],
            mode: 'subscription',
            success_url: body.successUrl,
            cancel_url: body.cancelUrl,
            subscription_data: {
                metadata: {
                    userId: user.id
                }
            }
        });

        return reply.send({
            success: true,
            data: {
                sessionId: session.id,
                url: session.url
            }
        });
    });

    // Get available plans
    app.get('/plans', async (request, reply) => {
        return reply.send({
            success: true,
            data: [
                {
                    id: 'free',
                    name: 'Free',
                    description: 'For hobbyists and experimentation',
                    price: 0,
                    priceId: null,
                    limits: PLAN_LIMITS.free
                },
                {
                    id: 'pro',
                    name: 'Pro',
                    description: 'For professionals and small teams',
                    price: 2900, // $29 in cents
                    priceId: process.env.STRIPE_PRO_PRICE_ID,
                    limits: PLAN_LIMITS.pro
                },
                {
                    id: 'enterprise',
                    name: 'Enterprise',
                    description: 'For large organizations',
                    price: 9900, // $99 in cents
                    priceId: process.env.STRIPE_ENTERPRISE_PRICE_ID,
                    limits: PLAN_LIMITS.enterprise
                }
            ]
        });
    });

    // Customer portal
    app.post('/portal', async (request, reply) => {
        const user = await userRepository.findById(request.user.userId);
        if (!user || !user.stripe_customer_id) {
            return reply.status(400).send({
                success: false,
                error: { code: 'NO_SUBSCRIPTION', message: 'No active subscription' }
            });
        }

        const { returnUrl } = request.body as { returnUrl: string };

        const session = await stripe.billingPortal.sessions.create({
            customer: user.stripe_customer_id,
            return_url: returnUrl
        });

        return reply.send({
            success: true,
            data: { url: session.url }
        });
    });

    // Stripe webhook (no auth required)
    app.post('/webhook', { preHandler: [] }, async (request, reply) => {
        const sig = request.headers['stripe-signature'] as string;
        const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET || '';

        let event: Stripe.Event;

        try {
            event = stripe.webhooks.constructEvent(
                request.body as string,
                sig,
                endpointSecret
            );
        } catch (err: any) {
            return reply.status(400).send({
                success: false,
                error: { code: 'INVALID_SIGNATURE', message: err.message }
            });
        }

        // Handle events
        switch (event.type) {
            case 'checkout.session.completed': {
                const session = event.data.object as Stripe.Checkout.Session;
                const userId = session.metadata?.userId;
                const subscriptionId = session.subscription as string;

                if (userId && subscriptionId) {
                    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
                    const priceId = subscription.items.data[0]?.price.id;
                    
                    let plan = 'free';
                    if (priceId === process.env.STRIPE_PRO_PRICE_ID) plan = 'pro';
                    if (priceId === process.env.STRIPE_ENTERPRISE_PRICE_ID) plan = 'enterprise';

                    await userRepository.update(userId, {
                        plan,
                        stripe_subscription_id: subscriptionId,
                        subscription_status: subscription.status,
                        subscription_current_period_end: new Date(subscription.current_period_end * 1000)
                    });
                }
                break;
            }

            case 'invoice.payment_succeeded': {
                const invoice = event.data.object as Stripe.Invoice;
                const subscriptionId = invoice.subscription as string;
                
                // Update subscription period
                if (subscriptionId) {
                    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
                    const user = await userRepository.findById(
                        subscription.metadata?.userId || ''
                    );
                    
                    if (user) {
                        await userRepository.update(user.id, {
                            subscription_current_period_end: new Date(subscription.current_period_end * 1000)
                        });
                    }
                }
                break;
            }

            case 'customer.subscription.deleted':
            case 'customer.subscription.updated': {
                const subscription = event.data.object as Stripe.Subscription;
                const user = await userRepository.findById(
                    subscription.metadata?.userId || ''
                );

                if (user) {
                    const plan = subscription.status === 'active' ? user.plan : 'free';
                    await userRepository.update(user.id, {
                        plan,
                        subscription_status: subscription.status,
                        subscription_current_period_end: subscription.cancel_at_period_end
                            ? new Date(subscription.current_period_end * 1000)
                            : null
                    });
                }
                break;
            }
        }

        return reply.send({ received: true });
    });
}
