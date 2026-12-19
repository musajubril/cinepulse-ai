import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('DemoPass123!', 10);

  const demoFree = await prisma.user.upsert({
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

  const demoPro = await prisma.user.upsert({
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

  const seedLibrary = [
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
      moodTags: JSON.stringify(['Epic', 'Atmospheric', 'Sound Design']),
      notes: 'Masterpiece cinematography and tension.',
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
      moodTags: JSON.stringify(['Razor-Sharp', 'Social Satire', 'Twisty']),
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
    for (const item of seedLibrary) {
      await prisma.libraryItem.upsert({
        where: {
          userId_tmdbId_mediaType: {
            userId: user.id,
            tmdbId: item.tmdbId,
            mediaType: item.mediaType,
          },
        },
        update: {},
        create: {
          userId: user.id,
          ...item,
        },
      });
    }
  }

  console.log('Seeded CinePulse AI demo users (demo@cinepulse.dev / pro@cinepulse.dev, password: DemoPass123!)');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
