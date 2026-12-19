import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto, RegisterDto } from './auth.dto';

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  plan: string;
  subscriptionStatus: string;
  currentPeriodEnd: string | null;
  createdAt: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  private toPublicUser(user: {
    id: string;
    email: string;
    name: string;
    plan: string;
    subscriptionStatus: string;
    currentPeriodEnd: Date | null;
    createdAt: Date;
  }): PublicUser {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      plan: user.plan,
      subscriptionStatus: user.subscriptionStatus,
      currentPeriodEnd: user.currentPeriodEnd ? user.currentPeriodEnd.toISOString() : null,
      createdAt: user.createdAt.toISOString(),
    };
  }

  private async signToken(userId: string, email: string): Promise<string> {
    return this.jwtService.signAsync({ sub: userId, email });
  }

  async register(dto: RegisterDto): Promise<{ user: PublicUser; accessToken: string }> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_EXISTS',
        message: 'An account with this email already exists.',
      });
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        email,
        name: dto.name.trim(),
        passwordHash,
      },
    });

    const accessToken = await this.signToken(user.id, user.email);
    return { user: this.toPublicUser(user), accessToken };
  }

  async login(dto: LoginDto): Promise<{ user: PublicUser; accessToken: string }> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    const accessToken = await this.signToken(user.id, user.email);
    return { user: this.toPublicUser(user), accessToken };
  }

  async demoLogin(tier: 'free' | 'pro' = 'free'): Promise<{ user: PublicUser; accessToken: string }> {
    const email = tier === 'pro' ? 'pro@cinepulse.dev' : 'demo@cinepulse.dev';
    let user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      const passwordHash = await bcrypt.hash('DemoPass123!', 10);
      user = await this.prisma.user.create({
        data: {
          email,
          name: tier === 'pro' ? 'Maya Chen (Pro)' : 'Alex Rivera',
          passwordHash,
          plan: tier === 'pro' ? 'PRO' : 'FREE',
          subscriptionStatus: tier === 'pro' ? 'ACTIVE' : 'INACTIVE',
          stripeCustomerId: tier === 'pro' ? 'cus_sandbox_cinepulse_pro' : null,
          stripeSubscriptionId: tier === 'pro' ? 'sub_sandbox_cinepulse_pro' : null,
          currentPeriodEnd: tier === 'pro' ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) : null,
        },
      });
    }
    const accessToken = await this.signToken(user.id, user.email);
    return { user: this.toPublicUser(user), accessToken };
  }

  async getProfile(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException({ code: 'USER_NOT_FOUND', message: 'Account not found.' });
    }
    return this.toPublicUser(user);
  }
}
