import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Timestamp } from 'firebase-admin/firestore';
import type { AdminCoupon, AdminQuestion, AdminReview, AdminSubscriber } from '@asn/types';
import { FirestoreService } from '../firestore/firestore.service';
import { AlgoliaService } from '../algolia/algolia.service';
import { couponDocToRecord, type CouponDoc } from '../orders/coupon';
import type { CreateCouponDto, SaveCouponDto } from './coupon.dto';

interface QuestionDoc {
  askerName: string;
  question: string;
  answer: string | null;
  answeredAt: Timestamp | null;
  createdAt: Timestamp;
}

interface ReviewDoc {
  authorName: string;
  rating: 1 | 2 | 3 | 4 | 5;
  title: string;
  comment: string;
  imageUrls: string[];
  videoUrls: string[];
  isVerifiedPurchase: boolean;
  helpfulCount: number;
  createdAt: Timestamp;
}

interface ProductRatingDoc {
  ratingSum?: number;
  reviewCount?: number;
  ratingHistogram?: Partial<Record<string, number>>;
}

@Injectable()
export class AdminStoreRepository {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly algolia: AlgoliaService,
  ) {}

  private coupons() {
    return this.firestore.db.collection('coupons');
  }

  // ---- Cupons ---------------------------------------------------------

  async findCoupons(): Promise<AdminCoupon[]> {
    const snapshot = await this.coupons().get();
    return snapshot.docs
      .map((doc) => toCoupon(doc.data() as CouponDoc))
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  async createCoupon(dto: CreateCouponDto): Promise<AdminCoupon> {
    const code = dto.code.trim().toUpperCase();
    const doc: CouponDoc = { code, redemptionCount: 0, ...couponFields(dto) };
    const ref = this.coupons().doc(code);
    await this.firestore.db.runTransaction(async (tx) => {
      if ((await tx.get(ref)).exists) {
        throw new ConflictException({
          errorCode: 'COUPON_EXISTS',
          message: 'Já existe um cupom com este código.',
        });
      }
      tx.set(ref, doc);
    });
    return toCoupon(doc);
  }

  async updateCoupon(code: string, dto: SaveCouponDto): Promise<AdminCoupon> {
    const ref = this.coupons().doc(code);
    if (!(await ref.get()).exists) throw notFound('Cupom não encontrado.');
    // `update` (não `set`): `redemptionCount` continua valendo.
    await ref.update(couponFields(dto));
    return toCoupon((await ref.get()).data() as CouponDoc);
  }

  async deleteCoupon(code: string): Promise<void> {
    await this.coupons().doc(code).delete();
  }

  // ---- Perguntas ------------------------------------------------------

  async findQuestions(): Promise<AdminQuestion[]> {
    const snapshot = await this.firestore.db.collectionGroup('questions').get();
    const names = await this.productNames(snapshot.docs.map((doc) => doc.ref.parent.parent!.id));
    return snapshot.docs
      .map((doc) => {
        const data = doc.data() as QuestionDoc;
        const productId = doc.ref.parent.parent!.id;
        return {
          id: doc.id,
          productId,
          productName: names.get(productId) ?? productId,
          askerName: data.askerName,
          question: data.question,
          answer: data.answer,
          answeredAt: data.answeredAt?.toDate().toISOString() ?? null,
          createdAt: data.createdAt.toDate().toISOString(),
        };
      })
      .sort(
        // Sem resposta primeiro: é o que precisa de ação.
        (a, b) =>
          Number(a.answer !== null) - Number(b.answer !== null) ||
          b.createdAt.localeCompare(a.createdAt),
      );
  }

  private question(productId: string, id: string) {
    return this.firestore.db.collection('products').doc(productId).collection('questions').doc(id);
  }

  async answerQuestion(productId: string, id: string, answer: string): Promise<void> {
    const ref = this.question(productId, id);
    if (!(await ref.get()).exists) throw notFound('Pergunta não encontrada.');
    await ref.update({ answer: answer.trim(), answeredAt: Timestamp.now() });
  }

  async deleteQuestion(productId: string, id: string): Promise<void> {
    await this.question(productId, id).delete();
  }

  // ---- Avaliações -----------------------------------------------------

  async findReviews(): Promise<AdminReview[]> {
    const snapshot = await this.firestore.db.collectionGroup('reviews').get();
    const names = await this.productNames(snapshot.docs.map((doc) => doc.ref.parent.parent!.id));
    return snapshot.docs
      .map((doc) => {
        const data = doc.data() as ReviewDoc;
        const productId = doc.ref.parent.parent!.id;
        return {
          id: doc.id,
          productId,
          productName: names.get(productId) ?? productId,
          authorName: data.authorName,
          rating: data.rating,
          title: data.title,
          comment: data.comment,
          imageUrls: data.imageUrls,
          videoUrls: data.videoUrls,
          isVerifiedPurchase: data.isVerifiedPurchase,
          helpfulCount: data.helpfulCount,
          createdAt: data.createdAt.toDate().toISOString(),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /** Apaga a avaliação e desconta a nota dos contadores do produto, na mesma transação. */
  async deleteReview(productId: string, id: string): Promise<void> {
    const productRef = this.firestore.db.collection('products').doc(productId);
    const reviewRef = productRef.collection('reviews').doc(id);

    const rating = await this.firestore.db.runTransaction(async (tx) => {
      const [reviewSnap, productSnap] = await Promise.all([tx.get(reviewRef), tx.get(productRef)]);
      if (!reviewSnap.exists) throw notFound('Avaliação não encontrada.');
      const removed = (reviewSnap.data() as ReviewDoc).rating;
      tx.delete(reviewRef);
      if (!productSnap.exists) return null;

      const product = productSnap.data() as ProductRatingDoc;
      const reviewCount = Math.max(0, (product.reviewCount ?? 0) - 1);
      const ratingSum = Math.max(0, (product.ratingSum ?? 0) - removed);
      const averageRating = reviewCount > 0 ? ratingSum / reviewCount : null;
      const key = String(removed);
      tx.update(productRef, {
        reviewCount,
        ratingSum,
        averageRating,
        [`ratingHistogram.${key}`]: Math.max(0, (product.ratingHistogram?.[key] ?? 0) - 1),
      });
      return { averageRating, reviewCount };
    });

    if (rating) {
      await this.algolia.updateRating(productId, rating.averageRating, rating.reviewCount);
    }
  }

  // ---- Newsletter -----------------------------------------------------

  async findSubscribers(): Promise<AdminSubscriber[]> {
    const snapshot = await this.firestore.db.collection('newsletterSubscribers').get();
    return snapshot.docs
      .map(
        (doc) =>
          doc.data() as {
            email: string;
            subscribedAt: Timestamp;
            unsubscribedAt: Timestamp | null;
          },
      )
      .filter((data) => !data.unsubscribedAt)
      .map((data) => ({
        email: data.email,
        subscribedAt: data.subscribedAt.toDate().toISOString(),
      }))
      .sort((a, b) => b.subscribedAt.localeCompare(a.subscribedAt));
  }

  private async productNames(ids: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];
    const snaps = await Promise.all(
      unique.map((id) => this.firestore.db.collection('products').doc(id).get()),
    );
    return new Map(
      snaps.filter((s) => s.exists).map((s) => [s.id, (s.data() as { name: string }).name]),
    );
  }
}

function notFound(message: string): NotFoundException {
  return new NotFoundException({ errorCode: 'NOT_FOUND', message });
}

/** Um cupom é percentual OU de valor fixo — nunca os dois, nunca nenhum. */
function couponFields(dto: SaveCouponDto) {
  const percentageOff = dto.percentageOff ?? null;
  const amountOffInCents = dto.amountOffInCents ?? null;
  if ((percentageOff === null) === (amountOffInCents === null)) {
    throw new BadRequestException({
      errorCode: 'INVALID_DISCOUNT',
      message: 'Informe o desconto em porcentagem ou em reais (apenas um dos dois).',
    });
  }
  return {
    percentageOff,
    amountOffInCents,
    minOrderInCents: dto.minOrderInCents ?? null,
    expiresAt: dto.expiresAt ? Timestamp.fromDate(new Date(dto.expiresAt)) : null,
    maxRedemptions: dto.maxRedemptions ?? null,
    isActive: dto.isActive,
  };
}

function toCoupon(doc: CouponDoc): AdminCoupon {
  const record = couponDocToRecord(doc);
  return { ...record, expiresAt: record.expiresAt?.toISOString() ?? null };
}
