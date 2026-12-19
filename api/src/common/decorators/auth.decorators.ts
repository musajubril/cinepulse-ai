import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  plan: string;
  subscriptionStatus: string;
  currentPeriodEnd: Date | null;
  stripeCustomerId: string | null;
}

export const REQUIRE_PRO_KEY = 'require_pro_subscription';
export const RequirePro = () => SetMetadata(REQUIRE_PRO_KEY, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest<{ user: AuthenticatedUser }>();
    return request.user;
  },
);
