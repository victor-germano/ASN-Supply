// ---------------------------------------------------------------------------
// Painel Administrativo — cupons, perguntas, avaliações e newsletter
// ---------------------------------------------------------------------------

import type { ProductQuestion } from './reviews';
import type { Review } from './user';

export interface AdminCoupon {
  code: string;
  percentageOff: number | null;
  amountOffInCents: number | null;
  minOrderInCents: number | null;
  expiresAt: string | null;
  maxRedemptions: number | null;
  redemptionCount: number;
  isActive: boolean;
}

export interface SaveCouponInput {
  percentageOff: number | null;
  amountOffInCents: number | null;
  minOrderInCents: number | null;
  expiresAt: string | null;
  maxRedemptions: number | null;
  isActive: boolean;
}

export type CreateCouponInput = SaveCouponInput & { code: string };

export type AdminQuestion = ProductQuestion & { productName: string };

export type AdminReview = Review & { productName: string };

export interface AdminSubscriber {
  email: string;
  subscribedAt: string;
}
