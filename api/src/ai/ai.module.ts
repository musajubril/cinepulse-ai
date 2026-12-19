import { Module } from '@nestjs/common';
import { LibraryModule } from '../library/library.module';
import { TmdbModule } from '../tmdb/tmdb.module';
import { AiController } from './ai.controller';
import { GeminiCuratorService } from './gemini.service';

@Module({
  imports: [LibraryModule, TmdbModule],
  controllers: [AiController],
  providers: [GeminiCuratorService],
})
export class AiModule {}
