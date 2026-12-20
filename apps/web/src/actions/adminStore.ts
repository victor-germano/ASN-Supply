'use server';

import { cookies } from 'next/headers';
import type { CreateCouponInput, SaveCouponInput } from '@asn/types';
import { ApiError } from '@/services/apiClient';
import * as api from '@/services/adminStore.service';
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  ACCESS_TOKEN_MAX_AGE_SECONDS,
  REFRESH_TOKEN_MAX_AGE_SECONDS,
  authCookieOptions,
} from '@/lib/authCookies';
import { revalidateStorefront } from './revalidateStorefront';

export type StoreActionResult = { success: true } | { success: false; message: string };

async function run(task: () => Promise<unknown>): Promise<StoreActionResult> {
  try {
    await task();
    revalidateStorefront();
    return { success: true };
  } catch (error) {
    const message =
      error instanceof ApiError && error.statusCode !== 429
        ? error.message
        : 'Não foi possível concluir agora. Tente novamente em instantes.';
    return { success: false, message };
  }
}

export async function createCouponAction(input: CreateCouponInput) {
  return run(() => api.createAdminCoupon(input));
}
export async function updateCouponAction(code: string, input: SaveCouponInput) {
  return run(() => api.updateAdminCoupon(code, input));
}
export async function deleteCouponAction(code: string) {
  return run(() => api.deleteAdminCoupon(code));
}
export async function answerQuestionAction(productId: string, id: string, answer: string) {
  return run(() => api.answerAdminQuestion(productId, id, answer));
}
export async function deleteQuestionAction(productId: string, id: string) {
  return run(() => api.deleteAdminQuestion(productId, id));
}
export async function deleteReviewAction(productId: string, id: string) {
  return run(() => api.deleteAdminReview(productId, id));
}

/** A troca derruba as sessões antigas; grava os tokens novos pra quem trocou continuar logado. */
export async function changePasswordAction(currentPassword: string, newPassword: string) {
  return run(async () => {
    const result = await api.changePassword(currentPassword, newPassword);
    const store = await cookies();
    store.set(
      ACCESS_TOKEN_COOKIE,
      result.accessToken,
      authCookieOptions(ACCESS_TOKEN_MAX_AGE_SECONDS),
    );
    store.set(
      REFRESH_TOKEN_COOKIE,
      result.refreshToken,
      authCookieOptions(REFRESH_TOKEN_MAX_AGE_SECONDS),
    );
  });
}
