import type { Metadata } from 'next';
import { Heading, Text } from '@asn/ui';
import { getAdminReviews } from '@/services/adminStore.service';
import { ReviewsModeration } from '@/features/admin/components/ReviewsModeration/ReviewsModeration';

export const metadata: Metadata = {
  title: 'Avaliações — Administração',
  robots: { index: false, follow: false },
};

export default async function Page() {
  const reviews = await getAdminReviews();

  return (
    <div>
      <Heading as="h1" size="lg" className="mb-2">
        Avaliações
      </Heading>
      <Text tone="muted" className="mb-6 text-sm">
        Exclua apenas avaliações ofensivas ou indevidas: a nota do produto é recalculada.
      </Text>
      <ReviewsModeration reviews={reviews} />
    </div>
  );
}
