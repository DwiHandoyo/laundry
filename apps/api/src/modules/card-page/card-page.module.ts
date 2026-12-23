import { Module } from '@nestjs/common'
import { LoyaltyModule } from '../loyalty/loyalty.module'
import { CardPageController } from './card-page.controller'
import { CardPageService } from './card-page.service'
import { CardRateLimiter } from './card-rate-limiter'

@Module({
  imports: [LoyaltyModule],
  controllers: [CardPageController],
  providers: [CardPageService, CardRateLimiter],
})
export class CardPageModule {}
