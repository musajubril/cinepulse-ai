import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  RawBodyRequest,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/auth.decorators';
import { JwtAuthGuard } from '../common/guards/auth.guards';
import { SimulateWebhookDto } from './billing.dto';
import { BillingService } from './billing.service';

@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('status')
  @UseGuards(JwtAuthGuard)
  getStatus(@CurrentUser() user: AuthenticatedUser) {
    return this.billingService.getStatus(user.id);
  }

  @Post('checkout-session')
  @UseGuards(JwtAuthGuard)
  createCheckoutSession(@CurrentUser() user: AuthenticatedUser) {
    return this.billingService.createCheckoutSession(user.id, user.email);
  }

  @Post('portal-session')
  @UseGuards(JwtAuthGuard)
  createPortalSession(@CurrentUser() user: AuthenticatedUser) {
    return this.billingService.createPortalSession(user.id);
  }

  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  handleStripeWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature?: string,
  ) {
    return this.billingService.handleStripeWebhook(req.rawBody, signature);
  }

  @Post('sandbox/simulate-webhook')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  simulateSandboxWebhook(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SimulateWebhookDto,
  ) {
    return this.billingService.simulateSandboxWebhook(user.id, dto.eventType, dto.eventId);
  }
}
