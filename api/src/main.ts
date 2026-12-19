import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { GlobalHttpExceptionFilter } from './common/filters/http-exception.filter';
import { ObservabilityInterceptor } from './common/interceptors/observability.interceptor';

async function bootstrap() {
  const logger = new Logger('CinePulseBootstrap');

  // rawBody: true is mandatory so Stripe webhooks verify exact raw bytes against stripe-signature
  const app = await NestFactory.create(AppModule, { rawBody: true });

  const config = app.get(ConfigService);
  const port = config.get<number>('PORT') ?? 4001;
  const frontendUrl = config.get<string>('FRONTEND_URL') ?? 'http://localhost:3001';

  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: [frontendUrl, 'http://localhost:3001'],
    credentials: true,
    exposedHeaders: ['X-Cache', 'X-Upstream-Latency-Ms', 'X-Data-Source', 'X-Request-Id', 'X-Response-Time-Ms', 'X-Degraded-Mode'],
  });

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new GlobalHttpExceptionFilter());
  app.useGlobalInterceptors(new ObservabilityInterceptor());

  await app.listen(port);
  logger.log(`CinePulse AI NestJS API listening on http://localhost:${port}/api/v1`);
}

bootstrap();
