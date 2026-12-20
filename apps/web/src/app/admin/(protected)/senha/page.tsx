import type { Metadata } from 'next';
import { Heading } from '@asn/ui';
import { ChangePasswordForm } from '@/features/account/components/ChangePasswordForm/ChangePasswordForm';

export const metadata: Metadata = {
  title: 'Minha senha — Administração',
  robots: { index: false, follow: false },
};

export default function AdminSenhaPage() {
  return (
    <div>
      <Heading as="h1" size="lg" className="mb-6">
        Minha senha
      </Heading>
      <ChangePasswordForm />
    </div>
  );
}
