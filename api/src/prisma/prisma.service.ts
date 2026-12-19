import { Global, Injectable, Logger, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

function resolveDatabaseUrl(): string | undefined {
  const configured = process.env.DATABASE_URL ?? '';
  if (process.env.VERCEL === '1' && !configured.startsWith('postgres')) {
    const tmpUrl = 'file:/tmp/cinepulse.db';
    process.env.DATABASE_URL = tmpUrl;
    return tmpUrl;
  }
  return configured || undefined;
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private readonly isVercelSqlite: boolean;

  constructor() {
    const url = resolveDatabaseUrl();
    super(url ? { datasources: { db: { url } } } : undefined);
    this.isVercelSqlite = process.env.VERCEL === '1' && !(url ?? '').startsWith('postgres');
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    if (this.isVercelSqlite) {
      await this.bootstrapEphemeralSqlite();
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  private async bootstrapEphemeralSqlite(): Promise<void> {
    await this.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "User" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "email" TEXT NOT NULL UNIQUE,
        "name" TEXT NOT NULL,
        "passwordHash" TEXT NOT NULL,
        "plan" TEXT NOT NULL DEFAULT 'FREE',
        "subscriptionStatus" TEXT NOT NULL DEFAULT 'INACTIVE',
        "stripeCustomerId" TEXT UNIQUE,
        "stripeSubscriptionId" TEXT UNIQUE,
        "currentPeriodEnd" DATETIME,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await this.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "LibraryItem" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "userId" TEXT NOT NULL,
        "tmdbId" INTEGER NOT NULL,
        "mediaType" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "posterPath" TEXT,
        "releaseYear" TEXT,
        "genresJson" TEXT NOT NULL DEFAULT '[]',
        "voteAverage" REAL NOT NULL DEFAULT 0,
        "status" TEXT NOT NULL DEFAULT 'WATCHLIST',
        "userRating" INTEGER,
        "moodTags" TEXT NOT NULL DEFAULT '[]',
        "notes" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE
      );
    `);
    await this.$executeRawUnsafe(
      `CREATE UNIQUE INDEX IF NOT EXISTS "LibraryItem_userId_tmdbId_mediaType_key" ON "LibraryItem"("userId", "tmdbId", "mediaType");`,
    );

    await this.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "AiGeneration" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "userId" TEXT NOT NULL,
        "kind" TEXT NOT NULL,
        "promptSummary" TEXT NOT NULL,
        "interactionId" TEXT,
        "previousInteractionId" TEXT,
        "aiMode" TEXT NOT NULL DEFAULT 'live',
        "modelUsed" TEXT NOT NULL,
        "resultJson" TEXT NOT NULL,
        "latencyMs" INTEGER NOT NULL DEFAULT 0,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE
      );
    `);

    await this.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "StripeWebhookEvent" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "stripeEventId" TEXT NOT NULL UNIQUE,
        "eventType" TEXT NOT NULL,
        "userId" TEXT,
        "source" TEXT NOT NULL DEFAULT 'stripe',
        "status" TEXT NOT NULL DEFAULT 'PROCESSED',
        "summary" TEXT NOT NULL,
        "payloadJson" TEXT NOT NULL,
        "processedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL
      );
    `);

    const count = await this.user.count();
    if (count > 0) return;

    const passwordHash = await bcrypt.hash('DemoPass123!', 10);
    const demoFree = await this.user.upsert({
      where: { email: 'demo@cinepulse.dev' },
      update: {},
      create: {
        email: 'demo@cinepulse.dev',
        name: 'Alex Rivera',
        passwordHash,
        plan: 'FREE',
        subscriptionStatus: 'INACTIVE',
      },
    });
    const demoPro = await this.user.upsert({
      where: { email: 'pro@cinepulse.dev' },
      update: {},
      create: {
        email: 'pro@cinepulse.dev',
        name: 'Maya Chen (Pro)',
        passwordHash,
        plan: 'PRO',
        subscriptionStatus: 'ACTIVE',
        stripeCustomerId: 'cus_sandbox_cinepulse_pro',
        stripeSubscriptionId: 'sub_sandbox_cinepulse_pro',
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    const starterItems = [
      {
        tmdbId: 693134,
        mediaType: 'movie',
        title: 'Dune: Part Two',
        posterPath: '/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg',
        releaseYear: '2024',
        genresJson: JSON.stringify(['Science Fiction', 'Adventure']),
        voteAverage: 8.2,
        status: 'WATCHED',
        userRating: 5,
        moodTags: JSON.stringify(['Epic', 'Atmospheric']),
        notes: 'Masterpiece cinematography and sound design.',
      },
      {
        tmdbId: 496243,
        mediaType: 'movie',
        title: 'Parasite',
        posterPath: '/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg',
        releaseYear: '2019',
        genresJson: JSON.stringify(['Thriller', 'Drama', 'Comedy']),
        voteAverage: 8.5,
        status: 'WATCHED',
        userRating: 5,
        moodTags: JSON.stringify(['Razor-Sharp', 'Twisty']),
        notes: 'Zero wasted frames.',
      },
      {
        tmdbId: 95396,
        mediaType: 'tv',
        title: 'Severance',
        posterPath: '/pPHpeI2X1qEd1CS1SeyrdhZ4qnT.jpg',
        releaseYear: '2022',
        genresJson: JSON.stringify(['Drama', 'Mystery', 'Sci-Fi & Fantasy']),
        voteAverage: 8.4,
        status: 'WATCHLIST',
        userRating: null,
        moodTags: JSON.stringify(['Cerebral', 'Slow Burn']),
        notes: 'Up next for weekend binge.',
      },
    ];

    for (const user of [demoFree, demoPro]) {
      for (const item of starterItems) {
        await this.libraryItem.upsert({
          where: { userId_tmdbId_mediaType: { userId: user.id, tmdbId: item.tmdbId, mediaType: item.mediaType } },
          update: {},
          create: { userId: user.id, ...item },
        });
      }
    }

    this.logger.log('Bootstrapped writable Vercel /tmp SQLite database with Free & Pro demo accounts');
  }
}

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
