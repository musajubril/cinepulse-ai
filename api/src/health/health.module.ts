import { Controller, Get, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CacheService } from '../common/cache/cache.service';
import { ResilientHttpService } from '../common/http/resilient-http.service';
import { PrismaService } from '../prisma/prisma.service';

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly http: ResilientHttpService,
    private readonly config: ConfigService,
  ) {}

  @Get()
  async check() {
    let database = 'up';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      database = 'down';
    }

    return {
      status: database === 'up' ? 'ok' : 'degraded',
      service: 'cinepulse-api',
      timestamp: new Date().toISOString(),
      dependencies: {
        database,
        cacheBackend: this.cache.getTelemetry().backend,
      },
    };
  }

  @Get('telemetry')
  telemetry() {
    return {
      service: 'cinepulse-api',
      timestamp: new Date().toISOString(),
      modes: {
        tmdb: this.config.get<string>('TMDB_API_KEY') ? 'live' : 'sandbox',
        gemini: this.config.get<string>('GEMINI_API_KEY') ? 'live' : 'sandbox',
        geminiModel: this.config.get<string>('GEMINI_MODEL') ?? 'gemini-3.8-flash',
        stripe:
          this.config.get<string>('STRIPE_SECRET_KEY') && this.config.get<string>('STRIPE_PRICE_ID')
            ? 'stripe_test'
            : 'sandbox',
      },
      cache: this.cache.getTelemetry(),
      circuits: this.http.getCircuitReport(),
    };
  }
}

@Module({
  controllers: [HealthController],
})
export class HealthModule {}
