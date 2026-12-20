'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { AdminReview } from '@asn/types';
import { Button, Text } from '@asn/ui';
import { deleteReviewAction } from '@/actions/adminStore';

export function ReviewsModeration({ reviews }: { reviews: AdminReview[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function handleDelete(review: AdminReview) {
    if (!window.confirm(`Excluir a avaliação de ${review.authorName}?`)) return;
    const result = await deleteReviewAction(review.productId, review.id);
    if (!result.success) setError(result.message);
    else router.refresh();
  }

  if (reviews.length === 0) {
    return <Text tone="muted">Nenhuma avaliação ainda.</Text>;
  }

  return (
    <div>
      {error && (
        <Text size="sm" className="mb-4 text-error" role="alert">
          {error}
        </Text>
      )}
      <ul className="flex flex-col gap-4">
        {reviews.map((review) => (
          <li key={`${review.productId}/${review.id}`} className="border border-ink/10 p-4">
            <Link
              href={`/produtos/${review.productId}`}
              className="text-xs uppercase tracking-wider underline underline-offset-4"
            >
              {review.productName}
            </Link>
            <Text size="sm" weight="medium" className="mt-2">
              {'★'.repeat(review.rating)}
              {'☆'.repeat(5 - review.rating)} {review.title}
            </Text>
            <Text size="sm">{review.comment}</Text>
            <div className="mt-2 flex items-center justify-between gap-3">
              <Text size="xs" tone="muted">
                {review.authorName} · {new Date(review.createdAt).toLocaleDateString('pt-BR')}
                {review.isVerifiedPurchase && ' · compra confirmada'}
              </Text>
              <Button variant="ghost" size="sm" onClick={() => handleDelete(review)}>
                Excluir
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
