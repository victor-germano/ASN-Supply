import type { Metadata } from 'next';
import { Heading, Text } from '@asn/ui';
import { getAdminSubscribers } from '@/services/adminStore.service';
import { SubscribersList } from '@/features/admin/components/SubscribersList/SubscribersList';

export const metadata: Metadata = {
  title: 'Newsletter — Administração',
  robots: { index: false, follow: false },
};

export default async function Page() {
  const subscribers = await getAdminSubscribers();

  return (
    <div>
      <Heading as="h1" size="lg" className="mb-2">
        Newsletter
      </Heading>
      <Text tone="muted" className="mb-6 text-sm">
        E-mails de quem pediu novidades na página inicial.
      </Text>
      <SubscribersList subscribers={subscribers} />
    </div>
  );
}
