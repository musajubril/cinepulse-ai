import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { CacheService } from './cache/cache.service';
import { ResilientHttpService } from './http/resilient-http.service';
import { JwtAuthGuard, SubscriptionGuard } from './guards/auth.guards';

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        signOptions: { expiresIn: (config.get<string>('JWT_EXPIRES_IN') ?? '7d') as '7d' },
      }),
    }),
  ],
  providers: [CacheService, ResilientHttpService, JwtAuthGuard, SubscriptionGuard],
  exports: [JwtModule, CacheService, ResilientHttpService, JwtAuthGuard, SubscriptionGuard],
})
export class CommonModule {}
