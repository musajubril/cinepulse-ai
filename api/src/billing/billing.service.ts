import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import Stripe from 'stripe';
import { PrismaService } from '../prisma/prisma.service';

export interface NormalizedBillingEvent {
  stripeEventId: string;
  eventType: string;
  userId: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  plan: 'FREE' | 'PRO';
  subscriptionStatus: 'ACTIVE' | 'TRIALING' | 'PAST_DUE' | 'CANCELED' | 'INACTIVE';
  currentPeriodEnd: Date | null;
  source: 'stripe' | 'sandbox';
  summary: string;
  rawPayload: unknown;
}

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);
  private readonly stripe: Stripe | null;
  private readonly webhookSecret?: string;
  private readonly priceId?: string;
  private readonly frontendUrl: string;
  private readonly sandboxEnabled: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    const secretKey = this.config.get<string>('STRIPE_SECRET_KEY');
    this.webhookSecret = this.config.get<string>('STRIPE_WEBHOOK_SECRET');
    this.priceId = this.config.get<string>('STRIPE_PRICE_ID');
    this.frontendUrl = this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3001';
    this.sandboxEnabled = this.config.get<boolean>('ENABLE_BILLING_SANDBOX') ?? true;

    this.stripe = secretKey ? new Stripe(secretKey) : null;
    if (this.stripe) {
      this.logger.log('Stripe Test-Mode SDK initialized');
    } else {
      this.logger.log('STRIPE_SECRET_KEY not set — Stripe Sandbox Simulator enabled for portfolio preview');
    }
  }

  getBillingMode(): 'stripe_test' | 'sandbox' {
    return this.stripe && this.priceId ? 'stripe_test' : 'sandbox';
  }

  async getStatus(userId: string) {
    const [user, events] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          plan: true,
          subscriptionStatus: true,
          stripeCustomerId: true,
          stripeSubscriptionId: true,
          currentPeriodEnd: true,
        },
      }),
      this.prisma.stripeWebhookEvent.findMany({
        where: { userId },
        orderBy: { processedAt: 'desc' },
        take: 15,
        select: {
          id: true,
          stripeEventId: true,
          eventType: true,
          source: true,
          status: true,
          summary: true,
          processedAt: true,
        },
      }),
    ]);

    return {
      billingMode: this.getBillingMode(),
      sandboxAllowed: this.sandboxEnabled || this.getBillingMode() === 'sandbox',
      plan: user.plan,
      subscriptionStatus: user.subscriptionStatus,
      isProActive:
        user.plan === 'PRO' &&
        (user.subscriptionStatus === 'ACTIVE' || user.subscriptionStatus === 'TRIALING') &&
        (!user.currentPeriodEnd || user.currentPeriodEnd.getTime() > Date.now()),
      currentPeriodEnd: user.currentPeriodEnd?.toISOString() ?? null,
      stripeCustomerId: user.stripeCustomerId,
      stripeSubscriptionId: user.stripeSubscriptionId,
      proPriceMonthlyUsd: 12,
      webhookEvents: events.map((e) => ({
        ...e,
        processedAt: e.processedAt.toISOString(),
      })),
    };
  }

  async createCheckoutSession(userId: string, email: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });

    if (this.stripe && this.priceId) {
      let customerId = user.stripeCustomerId;
      if (!customerId) {
        const customer = await this.stripe.customers.create({
          email,
          name: user.name,
          metadata: { userId },
        });
        customerId = customer.id;
        await this.prisma.user.update({
          where: { id: userId },
          data: { stripeCustomerId: customerId },
        });
      }

      const session = await this.stripe.checkout.sessions.create({
        mode: 'subscription',
        customer: customerId,
        client_reference_id: userId,
        line_items: [{ price: this.priceId, quantity: 1 }],
        metadata: { userId },
        subscription_data: { metadata: { userId } },
        success_url: `${this.frontendUrl}/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${this.frontendUrl}/billing?checkout=canceled`,
      });

      return {
        mode: 'stripe_test' as const,
        sessionId: session.id,
        checkoutUrl: session.url,
      };
    }

    if (!this.sandboxEnabled) {
      throw new BadRequestException({
        code: 'STRIPE_NOT_CONFIGURED',
        message: 'Configure STRIPE_SECRET_KEY and STRIPE_PRICE_ID to create live Stripe test sessions.',
      });
    }

    return {
      mode: 'sandbox' as const,
      sessionId: `cs_test_sandbox_${randomUUID().slice(0, 12)}`,
      checkoutUrl: null,
      priceMonthlyUsd: 12,
      planName: 'CinePulse Pro (Test Mode Sandbox)',
    };
  }

  async createPortalSession(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });

    if (this.stripe && user.stripeCustomerId && !user.stripeCustomerId.startsWith('cus_sandbox_')) {
      const portal = await this.stripe.billingPortal.sessions.create({
        customer: user.stripeCustomerId,
        return_url: `${this.frontendUrl}/billing`,
      });
      return { mode: 'stripe_test' as const, portalUrl: portal.url };
    }

    return {
      mode: 'sandbox' as const,
      portalUrl: null,
      message: 'Use the Sandbox Webhook Controls on /billing to simulate renewal, payment failure, or cancellation.',
    };
  }

  async handleStripeWebhook(rawBody: Buffer | undefined, signature: string | undefined) {
    if (!this.stripe || !this.webhookSecret) {
      throw new BadRequestException({
        code: 'WEBHOOK_NOT_CONFIGURED',
        message: 'STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET must be configured for live Stripe webhooks.',
      });
    }
    if (!rawBody || !signature) {
      throw new BadRequestException({
        code: 'INVALID_WEBHOOK_REQUEST',
        message: 'Missing raw payload or stripe-signature header.',
      });
    }

    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(rawBody, signature, this.webhookSecret);
    } catch (err) {
      this.logger.warn(`Stripe signature verification failed: ${(err as Error).message}`);
      throw new BadRequestException({
        code: 'INVALID_STRIPE_SIGNATURE',
        message: 'Stripe webhook signature verification failed.',
      });
    }

    const normalized = await this.mapStripeEvent(event);
    if (!normalized) {
      return { received: true, ignored: true, eventType: event.type };
    }

    return this.applyNormalizedWebhookEvent(normalized);
  }

  async simulateSandboxWebhook(
    userId: string,
    eventType:
      | 'checkout.session.completed'
      | 'customer.subscription.updated'
      | 'invoice.payment_failed'
      | 'customer.subscription.deleted',
    customEventId?: string,
  ) {
    if (!this.sandboxEnabled && this.getBillingMode() === 'stripe_test') {
      throw new ForbiddenException({
        code: 'SANDBOX_DISABLED',
        message: 'Sandbox webhook simulator is disabled in live Stripe mode.',
      });
    }

    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const customerId = user.stripeCustomerId ?? `cus_sandbox_${user.id.slice(-8)}`;
    const subscriptionId = user.stripeSubscriptionId ?? `sub_sandbox_${user.id.slice(-8)}`;
    const stripeEventId = customEventId?.trim() || `evt_sandbox_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const thirtyDaysOut = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    let normalized: NormalizedBillingEvent;
    switch (eventType) {
      case 'checkout.session.completed':
        normalized = {
          stripeEventId,
          eventType,
          userId: user.id,
          stripeCustomerId: customerId,
          stripeSubscriptionId: subscriptionId,
          plan: 'PRO',
          subscriptionStatus: 'ACTIVE',
          currentPeriodEnd: thirtyDaysOut,
          source: 'sandbox',
          summary: 'Checkout completed — upgraded account to CinePulse Pro (30-day cycle)',
          rawPayload: { id: stripeEventId, type: eventType, data: { userId: user.id, customerId, subscriptionId } },
        };
        break;
      case 'customer.subscription.updated':
        normalized = {
          stripeEventId,
          eventType,
          userId: user.id,
          stripeCustomerId: customerId,
          stripeSubscriptionId: subscriptionId,
          plan: 'PRO',
          subscriptionStatus: 'ACTIVE',
          currentPeriodEnd: thirtyDaysOut,
          source: 'sandbox',
          summary: 'Subscription renewed — extended CinePulse Pro period by 30 days',
          rawPayload: { id: stripeEventId, type: eventType, data: { userId: user.id, status: 'active' } },
        };
        break;
      case 'invoice.payment_failed':
        normalized = {
          stripeEventId,
          eventType,
          userId: user.id,
          stripeCustomerId: customerId,
          stripeSubscriptionId: subscriptionId,
          plan: 'PRO',
          subscriptionStatus: 'PAST_DUE',
          currentPeriodEnd: user.currentPeriodEnd,
          source: 'sandbox',
          summary: 'Invoice payment failed — subscription marked PAST_DUE and AI Pro endpoints gated',
          rawPayload: { id: stripeEventId, type: eventType, data: { userId: user.id, status: 'past_due' } },
        };
        break;
      case 'customer.subscription.deleted':
        normalized = {
          stripeEventId,
          eventType,
          userId: user.id,
          stripeCustomerId: customerId,
          stripeSubscriptionId: null,
          plan: 'FREE',
          subscriptionStatus: 'CANCELED',
          currentPeriodEnd: null,
          source: 'sandbox',
          summary: 'Subscription canceled — downgraded account to Free tier',
          rawPayload: { id: stripeEventId, type: eventType, data: { userId: user.id, status: 'canceled' } },
        };
        break;
    }

    return this.applyNormalizedWebhookEvent(normalized);
  }

  /**
   * Idempotent webhook processor:
   * Checks StripeWebhookEvent.stripeEventId before mutating User subscription state,
   * ensuring safe at-most-once execution even when Stripe retries delivery.
   */
  async applyNormalizedWebhookEvent(event: NormalizedBillingEvent) {
    const existing = await this.prisma.stripeWebhookEvent.findUnique({
      where: { stripeEventId: event.stripeEventId },
    });

    if (existing) {
      this.logger.log(`Duplicate webhook ignored idempotently: ${event.stripeEventId}`);
      return {
        received: true,
        duplicate: true,
        stripeEventId: event.stripeEventId,
        eventType: event.eventType,
      };
    }

    let resolvedUserId = event.userId;
    if (!resolvedUserId && event.stripeCustomerId) {
      const byCustomer = await this.prisma.user.findUnique({
        where: { stripeCustomerId: event.stripeCustomerId },
        select: { id: true },
      });
      resolvedUserId = byCustomer?.id ?? null;
    }

    await this.prisma.$transaction(async (tx) => {
      if (resolvedUserId) {
        await tx.user.update({
          where: { id: resolvedUserId },
          data: {
            plan: event.plan,
            subscriptionStatus: event.subscriptionStatus,
            stripeCustomerId: event.stripeCustomerId ?? undefined,
            stripeSubscriptionId: event.stripeSubscriptionId,
            currentPeriodEnd: event.currentPeriodEnd,
          },
        });
      }

      await tx.stripeWebhookEvent.create({
        data: {
          stripeEventId: event.stripeEventId,
          eventType: event.eventType,
          userId: resolvedUserId,
          source: event.source,
          status: resolvedUserId ? 'PROCESSED' : 'IGNORED',
          summary: resolvedUserId ? event.summary : `No matching local user for ${event.eventType}`,
          payloadJson: JSON.stringify(event.rawPayload),
        },
      });
    });

    this.logger.log(`Processed webhook ${event.stripeEventId} (${event.eventType}) for user ${resolvedUserId ?? 'unknown'}`);
    return {
      received: true,
      duplicate: false,
      stripeEventId: event.stripeEventId,
      eventType: event.eventType,
      plan: event.plan,
      subscriptionStatus: event.subscriptionStatus,
    };
  }

  private async mapStripeEvent(event: Stripe.Event): Promise<NormalizedBillingEvent | null> {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.client_reference_id ?? session.metadata?.userId ?? null;
        const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id ?? null;
        const subscriptionId =
          typeof session.subscription === 'string' ? session.subscription : session.subscription?.id ?? null;
        return {
          stripeEventId: event.id,
          eventType: event.type,
          userId,
          stripeCustomerId: customerId,
          stripeSubscriptionId: subscriptionId,
          plan: 'PRO',
          subscriptionStatus: 'ACTIVE',
          currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          source: 'stripe',
          summary: 'Stripe Checkout completed — activated CinePulse Pro',
          rawPayload: event,
        };
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated': {
        const sub = event.data.object as Stripe.Subscription & { current_period_end?: number };
        const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
        const statusMap: Record<string, NormalizedBillingEvent['subscriptionStatus']> = {
          active: 'ACTIVE',
          trialing: 'TRIALING',
          past_due: 'PAST_DUE',
          canceled: 'CANCELED',
          unpaid: 'PAST_DUE',
        };
        const mappedStatus = statusMap[sub.status] ?? 'INACTIVE';
        const periodEndTs = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
        return {
          stripeEventId: event.id,
          eventType: event.type,
          userId: sub.metadata?.userId ?? null,
          stripeCustomerId: customerId,
          stripeSubscriptionId: sub.id,
          plan: mappedStatus === 'ACTIVE' || mappedStatus === 'TRIALING' ? 'PRO' : 'FREE',
          subscriptionStatus: mappedStatus,
          currentPeriodEnd: periodEndTs ? new Date(periodEndTs * 1000) : null,
          source: 'stripe',
          summary: `Stripe subscription updated (${sub.status})`,
          rawPayload: event,
        };
      }
      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription;
        const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
        return {
          stripeEventId: event.id,
          eventType: event.type,
          userId: sub.metadata?.userId ?? null,
          stripeCustomerId: customerId,
          stripeSubscriptionId: null,
          plan: 'FREE',
          subscriptionStatus: 'CANCELED',
          currentPeriodEnd: null,
          source: 'stripe',
          summary: 'Stripe subscription canceled — reverted to Free plan',
          rawPayload: event,
        };
      }
      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id ?? null;
        return {
          stripeEventId: event.id,
          eventType: event.type,
          userId: null,
          stripeCustomerId: customerId,
          stripeSubscriptionId: null,
          plan: 'PRO',
          subscriptionStatus: 'PAST_DUE',
          currentPeriodEnd: null,
          source: 'stripe',
          summary: 'Stripe invoice payment failed — subscription marked PAST_DUE',
          rawPayload: event,
        };
      }
      default:
        return null;
    }
  }
}
