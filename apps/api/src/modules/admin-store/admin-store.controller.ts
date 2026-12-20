import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AdminCoupon, AdminQuestion, AdminReview, AdminSubscriber } from '@asn/types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { AdminStoreRepository } from './admin-store.repository';
import { CreateCouponDto, SaveCouponDto } from './coupon.dto';
import { AnswerQuestionDto } from './answer.dto';

@Controller({ path: 'admin', version: '1' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminStoreController {
  constructor(private readonly repository: AdminStoreRepository) {}

  @Get('coupons')
  coupons(): Promise<AdminCoupon[]> {
    return this.repository.findCoupons();
  }

  @Post('coupons')
  createCoupon(@Body() dto: CreateCouponDto): Promise<AdminCoupon> {
    return this.repository.createCoupon(dto);
  }

  @Patch('coupons/:code')
  updateCoupon(@Param('code') code: string, @Body() dto: SaveCouponDto): Promise<AdminCoupon> {
    return this.repository.updateCoupon(code, dto);
  }

  @Delete('coupons/:code')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteCoupon(@Param('code') code: string): Promise<void> {
    return this.repository.deleteCoupon(code);
  }

  @Get('questions')
  questions(): Promise<AdminQuestion[]> {
    return this.repository.findQuestions();
  }

  @Patch('questions/:productId/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  answer(
    @Param('productId') productId: string,
    @Param('id') id: string,
    @Body() dto: AnswerQuestionDto,
  ): Promise<void> {
    return this.repository.answerQuestion(productId, id, dto.answer);
  }

  @Delete('questions/:productId/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteQuestion(@Param('productId') productId: string, @Param('id') id: string): Promise<void> {
    return this.repository.deleteQuestion(productId, id);
  }

  @Get('reviews')
  reviews(): Promise<AdminReview[]> {
    return this.repository.findReviews();
  }

  @Delete('reviews/:productId/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteReview(@Param('productId') productId: string, @Param('id') id: string): Promise<void> {
    return this.repository.deleteReview(productId, id);
  }

  @Get('subscribers')
  subscribers(): Promise<AdminSubscriber[]> {
    return this.repository.findSubscribers();
  }
}
