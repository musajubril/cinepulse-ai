import { IsIn, IsOptional, IsString } from 'class-validator';

export class SimulateWebhookDto {
  @IsIn([
    'checkout.session.completed',
    'customer.subscription.updated',
    'invoice.payment_failed',
    'customer.subscription.deleted',
  ])
  eventType!:
    | 'checkout.session.completed'
    | 'customer.subscription.updated'
    | 'invoice.payment_failed'
    | 'customer.subscription.deleted';

  @IsOptional()
  @IsString()
  eventId?: string;
}
