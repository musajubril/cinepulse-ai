import { IsArray, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class GenerateRecommendationsDto {
  @IsString()
  @MaxLength(160)
  mood!: string;

  @IsOptional()
  @IsIn(['all', 'movie', 'tv'])
  mediaType?: 'all' | 'movie' | 'tv';

  @IsOptional()
  @IsInt()
  @Min(45)
  @Max(240)
  maxRuntimeMinutes?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  preferredGenres?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(240)
  extraPrompt?: string;
}

export class GenerateWatchPlanDto {
  @IsString()
  @MaxLength(120)
  vibe!: string;

  @IsIn(['solo', 'date-night', 'friends', 'family'])
  companions!: 'solo' | 'date-night' | 'friends' | 'family';

  @IsInt()
  @Min(2)
  @Max(8)
  totalHours!: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  notes?: string;
}

export class RefineGenerationDto {
  @IsString()
  generationId!: string;

  @IsString()
  @MaxLength(280)
  instruction!: string;
}
