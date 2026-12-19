import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { AuthenticatedUser, CurrentUser, RequirePro } from '../common/decorators/auth.decorators';
import { JwtAuthGuard, SubscriptionGuard } from '../common/guards/auth.guards';
import {
  GenerateRecommendationsDto,
  GenerateWatchPlanDto,
  RefineGenerationDto,
} from './ai.dto';
import { GeminiCuratorService } from './gemini.service';

@Controller('ai')
@UseGuards(JwtAuthGuard, SubscriptionGuard)
export class AiController {
  constructor(private readonly gemini: GeminiCuratorService) {}

  @Post('recommendations')
  @RequirePro()
  generateRecommendations(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: GenerateRecommendationsDto,
  ) {
    return this.gemini.generateRecommendations(user.id, dto);
  }

  @Post('watch-plan')
  @RequirePro()
  generateWatchPlan(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: GenerateWatchPlanDto,
  ) {
    return this.gemini.generateWatchPlan(user.id, dto);
  }

  @Post('refine')
  @RequirePro()
  refine(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RefineGenerationDto,
  ) {
    return this.gemini.refineGeneration(user.id, dto);
  }

  @Get('history')
  getHistory(@CurrentUser() user: AuthenticatedUser) {
    return this.gemini.getHistory(user.id);
  }
}
