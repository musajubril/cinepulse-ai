import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser, REQUIRE_PRO_KEY } from '../decorators/auth.decorators';

export const AUTH_COOKIE_NAME = 'cinepulse_token';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const token = this.extractToken(req);
    if (!token) {
      throw new UnauthorizedException({
        code: 'AUTH_REQUIRED',
        message: 'Sign in to access this endpoint.',
        retryable: false,
      });
    }

    try {
      const payload = await this.jwtService.verifyAsync<{ sub: string }>(token);
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: {
          id: true,
          email: true,
          name: true,
          plan: true,
          subscriptionStatus: true,
          currentPeriodEnd: true,
          stripeCustomerId: true,
        },
      });
      if (!user) {
        throw new UnauthorizedException({
          code: 'USER_NOT_FOUND',
          message: 'Session user no longer exists.',
          retryable: false,
        });
      }
      req.user = user;
      return true;
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      throw new UnauthorizedException({
        code: 'INVALID_TOKEN',
        message: 'Your session has expired. Please sign in again.',
        retryable: false,
      });
    }
  }

  private extractToken(req: Request): string | undefined {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }
    const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
    if (typeof cookieToken === 'string' && cookieToken.length > 0) {
      return cookieToken;
    }
    return undefined;
  }
}

@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requirePro = this.reflector.getAllAndOverride<boolean>(REQUIRE_PRO_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requirePro) return true;

    const req = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    const user = req.user;
    if (!user) {
      throw new UnauthorizedException({
        code: 'AUTH_REQUIRED',
        message: 'Authentication required before verifying subscription.',
      });
    }

    const activeStatus = user.subscriptionStatus === 'ACTIVE' || user.subscriptionStatus === 'TRIALING';
    const notExpired = !user.currentPeriodEnd || user.currentPeriodEnd.getTime() > Date.now();

    if (user.plan !== 'PRO' || !activeStatus || !notExpired) {
      throw new ForbiddenException({
        code: 'PRO_SUBSCRIPTION_REQUIRED',
        message:
          'CinePulse Pro subscription required to use Gemini AI Curation & Watch-Night Planning. Upgrade in Billing to unlock.',
        retryable: false,
        details: {
          currentPlan: user.plan,
          subscriptionStatus: user.subscriptionStatus,
          upgradeUrl: '/billing',
        },
      });
    }

    return true;
  }
}
