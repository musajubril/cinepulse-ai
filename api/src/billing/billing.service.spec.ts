import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { SubscriptionGuard } from '../common/guards/auth.guards';
import { PrismaService } from '../prisma/prisma.service';
import { BillingService } from './billing.service';

describe('BillingService & SubscriptionGuard', () => {
  it('enforces idempotency when the same Stripe webhook event ID arrives twice', async () => {
    const eventsStore = new Map<string, Record<string, unknown>>();
    const userState = {
      id: 'user_1',
      plan: 'FREE',
      subscriptionStatus: 'INACTIVE',
      stripeCustomerId: null as string | null,
      stripeSubscriptionId: null as string | null,
      currentPeriodEnd: null as Date | null,
    };

    const mockPrisma = {
      stripeWebhookEvent: {
        findUnique: jest.fn(async ({ where }: { where: { stripeEventId: string } }) =>
          eventsStore.get(where.stripeEventId) ?? null,
        ),
        create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
          eventsStore.set(String(data.stripeEventId), data);
          return data;
        }),
      },
      user: {
        findUniqueOrThrow: jest.fn(async () => userState),
        update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
          Object.assign(userState, data);
          return userState;
        }),
      },
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(mockPrisma)),
    } as unknown as PrismaService;

    const mockConfig = {
      get: jest.fn((key: string) => (key === 'ENABLE_BILLING_SANDBOX' ? true : undefined)),
    } as unknown as ConfigService;

    const service = new BillingService(mockPrisma, mockConfig);

    const first = await service.simulateSandboxWebhook('user_1', 'checkout.session.completed', 'evt_fixed_123');
    expect(first.duplicate).toBe(false);
    expect(userState.plan).toBe('PRO');
    expect(userState.subscriptionStatus).toBe('ACTIVE');

    // Replay exact same event ID — must be ignored idempotently
    const replay = await service.simulateSandboxWebhook('user_1', 'checkout.session.completed', 'evt_fixed_123');
    expect(replay.duplicate).toBe(true);
    expect(mockPrisma.user.update).toHaveBeenCalledTimes(1);

    // Simulate payment failure -> PAST_DUE
    await service.simulateSandboxWebhook('user_1', 'invoice.payment_failed', 'evt_fail_456');
    expect(userState.subscriptionStatus).toBe('PAST_DUE');

    // Simulate cancellation -> FREE
    await service.simulateSandboxWebhook('user_1', 'customer.subscription.deleted', 'evt_del_789');
    expect(userState.plan).toBe('FREE');
    expect(userState.subscriptionStatus).toBe('CANCELED');
  });

  it('SubscriptionGuard blocks FREE and PAST_DUE users and permits ACTIVE PRO users', () => {
    const reflector = {
      getAllAndOverride: jest.fn(() => true),
    } as unknown as Reflector;
    const guard = new SubscriptionGuard(reflector);

    const makeCtx = (user: Record<string, unknown>) =>
      ({
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({ getRequest: () => ({ user }) }),
      }) as never;

    expect(() =>
      guard.canActivate(makeCtx({ plan: 'FREE', subscriptionStatus: 'INACTIVE', currentPeriodEnd: null })),
    ).toThrow(ForbiddenException);

    expect(() =>
      guard.canActivate(
        makeCtx({ plan: 'PRO', subscriptionStatus: 'PAST_DUE', currentPeriodEnd: new Date(Date.now() + 10_000) }),
      ),
    ).toThrow(ForbiddenException);

    expect(
      guard.canActivate(
        makeCtx({ plan: 'PRO', subscriptionStatus: 'ACTIVE', currentPeriodEnd: new Date(Date.now() + 60_000) }),
      ),
    ).toBe(true);
  });
});
