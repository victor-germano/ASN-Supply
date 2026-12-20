import type { Metadata } from 'next';
import { Heading, Text } from '@asn/ui';
import { getAdminQuestions } from '@/services/adminStore.service';
import { QuestionsManager } from '@/features/admin/components/QuestionsManager/QuestionsManager';

export const metadata: Metadata = {
  title: 'Perguntas — Administração',
  robots: { index: false, follow: false },
};

export default async function Page() {
  const questions = await getAdminQuestions();

  return (
    <div>
      <Heading as="h1" size="lg" className="mb-2">
        Perguntas
      </Heading>
      <Text tone="muted" className="mb-6 text-sm">
        A resposta aparece na página do produto.
      </Text>
      <QuestionsManager questions={questions} />
    </div>
  );
}
