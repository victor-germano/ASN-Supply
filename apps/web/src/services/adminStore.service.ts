import type {
  AdminCoupon,
  AdminQuestion,
  AdminReview,
  AdminSubscriber,
  AuthResponse,
  CreateCouponInput,
  SaveCouponInput,
} from '@asn/types';
import { authenticatedFetch } from './authenticatedFetch';

const send = <T>(path: string, method: string, body?: unknown) =>
  authenticatedFetch<T>(path, {
    init: { method, body: body === undefined ? undefined : JSON.stringify(body) },
  });

const item = (...parts: string[]) => parts.map(encodeURIComponent).join('/');

export const getAdminCoupons = () => authenticatedFetch<AdminCoupon[]>('/admin/coupons');
export const createAdminCoupon = (input: CreateCouponInput) =>
  send<AdminCoupon>('/admin/coupons', 'POST', input);
export const updateAdminCoupon = (code: string, input: SaveCouponInput) =>
  send<AdminCoupon>(`/admin/coupons/${item(code)}`, 'PATCH', input);
export const deleteAdminCoupon = (code: string) =>
  send<void>(`/admin/coupons/${item(code)}`, 'DELETE');

export const getAdminQuestions = () => authenticatedFetch<AdminQuestion[]>('/admin/questions');
export const answerAdminQuestion = (productId: string, id: string, answer: string) =>
  send<void>(`/admin/questions/${item(productId, id)}`, 'PATCH', { answer });
export const deleteAdminQuestion = (productId: string, id: string) =>
  send<void>(`/admin/questions/${item(productId, id)}`, 'DELETE');

export const getAdminReviews = () => authenticatedFetch<AdminReview[]>('/admin/reviews');
export const deleteAdminReview = (productId: string, id: string) =>
  send<void>(`/admin/reviews/${item(productId, id)}`, 'DELETE');

export const getAdminSubscribers = () =>
  authenticatedFetch<AdminSubscriber[]>('/admin/subscribers');

export const changePassword = (currentPassword: string, newPassword: string) =>
  send<AuthResponse>('/auth/change-password', 'POST', { currentPassword, newPassword });
