import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { toTmdbImageUrl } from '../tmdb/tmdb.schemas';
import { UpdateLibraryItemDto, UpsertLibraryItemDto } from './library.dto';

@Injectable()
export class LibraryService {
  constructor(private readonly prisma: PrismaService) {}

  private format(item: {
    id: string;
    tmdbId: number;
    mediaType: string;
    title: string;
    posterPath: string | null;
    releaseYear: string | null;
    genresJson: string;
    voteAverage: number;
    status: string;
    userRating: number | null;
    moodTags: string;
    notes: string | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: item.id,
      tmdbId: item.tmdbId,
      mediaType: item.mediaType as 'movie' | 'tv',
      title: item.title,
      posterPath: item.posterPath,
      posterUrl: toTmdbImageUrl(item.posterPath, 'w500'),
      releaseYear: item.releaseYear ?? 'TBA',
      genres: this.safeParseArray(item.genresJson),
      voteAverage: item.voteAverage,
      status: item.status as 'WATCHLIST' | 'WATCHED',
      userRating: item.userRating,
      moodTags: this.safeParseArray(item.moodTags),
      notes: item.notes ?? '',
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    };
  }

  private safeParseArray(raw: string): string[] {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
    } catch {
      return [];
    }
  }

  async list(userId: string) {
    const rows = await this.prisma.libraryItem.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
    });
    const items = rows.map((r) => this.format(r));

    const genreCounts = new Map<string, number>();
    for (const item of items) {
      for (const g of item.genres) {
        genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
      }
    }

    const topGenres = [...genreCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([genre, count]) => ({ genre, count }));

    const rated = items.filter((i) => i.userRating !== null);
    const averageRating =
      rated.length > 0
        ? Math.round((rated.reduce((sum, i) => sum + (i.userRating ?? 0), 0) / rated.length) * 10) / 10
        : null;

    return {
      items,
      stats: {
        total: items.length,
        watchlistCount: items.filter((i) => i.status === 'WATCHLIST').length,
        watchedCount: items.filter((i) => i.status === 'WATCHED').length,
        averageRating,
        topGenres,
      },
    };
  }

  async upsert(userId: string, dto: UpsertLibraryItemDto) {
    const row = await this.prisma.libraryItem.upsert({
      where: {
        userId_tmdbId_mediaType: {
          userId,
          tmdbId: dto.tmdbId,
          mediaType: dto.mediaType,
        },
      },
      update: {
        status: dto.status ?? undefined,
        userRating: dto.userRating !== undefined ? dto.userRating : undefined,
        moodTags: dto.moodTags ? JSON.stringify(dto.moodTags) : undefined,
        notes: dto.notes !== undefined ? dto.notes : undefined,
      },
      create: {
        userId,
        tmdbId: dto.tmdbId,
        mediaType: dto.mediaType,
        title: dto.title,
        posterPath: dto.posterPath ?? null,
        releaseYear: dto.releaseYear ?? null,
        genresJson: JSON.stringify(dto.genres ?? []),
        voteAverage: dto.voteAverage ?? 0,
        status: dto.status ?? 'WATCHLIST',
        userRating: dto.userRating ?? null,
        moodTags: JSON.stringify(dto.moodTags ?? []),
        notes: dto.notes ?? null,
      },
    });
    return { item: this.format(row) };
  }

  async update(userId: string, id: string, dto: UpdateLibraryItemDto) {
    const existing = await this.prisma.libraryItem.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new NotFoundException({ code: 'LIBRARY_ITEM_NOT_FOUND', message: 'Library item not found.' });
    }
    const row = await this.prisma.libraryItem.update({
      where: { id },
      data: {
        status: dto.status ?? existing.status,
        userRating: dto.userRating !== undefined ? dto.userRating : existing.userRating,
        moodTags: dto.moodTags ? JSON.stringify(dto.moodTags) : existing.moodTags,
        notes: dto.notes !== undefined ? dto.notes : existing.notes,
      },
    });
    return { item: this.format(row) };
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.libraryItem.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new NotFoundException({ code: 'LIBRARY_ITEM_NOT_FOUND', message: 'Library item not found.' });
    }
    await this.prisma.libraryItem.delete({ where: { id } });
    return { deleted: true, id };
  }
}
