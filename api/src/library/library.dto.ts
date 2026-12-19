import {
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class UpsertLibraryItemDto {
  @IsInt()
  tmdbId!: number;

  @IsIn(['movie', 'tv'])
  mediaType!: 'movie' | 'tv';

  @IsString()
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  posterPath?: string | null;

  @IsOptional()
  @IsString()
  releaseYear?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  genres?: string[];

  @IsOptional()
  @IsNumber()
  voteAverage?: number;

  @IsOptional()
  @IsIn(['WATCHLIST', 'WATCHED'])
  status?: 'WATCHLIST' | 'WATCHED';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  userRating?: number | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  moodTags?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpdateLibraryItemDto {
  @IsOptional()
  @IsIn(['WATCHLIST', 'WATCHED'])
  status?: 'WATCHLIST' | 'WATCHED';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  userRating?: number | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  moodTags?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
