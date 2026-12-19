import { BadRequestException, Controller, Get, Param, ParseIntPipe, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { MediaResponseMeta, TmdbService } from './tmdb.service';

@Controller('media')
export class TmdbController {
  constructor(private readonly tmdb: TmdbService) {}

  private attachHeaders(res: Response, meta: MediaResponseMeta): void {
    res.setHeader('X-Cache', meta.cacheStatus);
    res.setHeader('X-Upstream-Latency-Ms', String(meta.latencyMs));
    res.setHeader('X-Data-Source', meta.dataSource);
    if (meta.degraded) {
      res.setHeader('X-Degraded-Mode', 'true');
    }
  }

  @Get('genres')
  getGenres() {
    return { genres: this.tmdb.getGenres() };
  }

  @Get('trending')
  async getTrending(
    @Query('type') type: string = 'all',
    @Res({ passthrough: true }) res: Response,
  ) {
    const safeType = type === 'movie' || type === 'tv' ? type : 'all';
    const result = await this.tmdb.getTrending(safeType);
    this.attachHeaders(res, result.meta);
    return result;
  }

  @Get('search')
  async search(
    @Query('q') q: string = '',
    @Query('type') type: string = 'all',
    @Query('genre') genre: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const safeType = type === 'movie' || type === 'tv' ? type : 'all';
    const result = await this.tmdb.searchMedia(q, safeType, genre);
    this.attachHeaders(res, result.meta);
    return result;
  }

  @Get(':mediaType/:id')
  async getDetail(
    @Param('mediaType') mediaType: string,
    @Param('id', ParseIntPipe) id: number,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (mediaType !== 'movie' && mediaType !== 'tv') {
      throw new BadRequestException({
        code: 'INVALID_MEDIA_TYPE',
        message: 'mediaType must be "movie" or "tv".',
      });
    }
    const result = await this.tmdb.getDetail(mediaType, id);
    this.attachHeaders(res, result.meta);
    return result;
  }
}
