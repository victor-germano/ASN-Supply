import type { Metadata } from 'next';
import { Heading, Text } from '@asn/ui';
import { getAdminCoupons } from '@/services/adminStore.service';
import { CouponManager } from '@/features/admin/components/CouponManager/CouponManager';

export const metadata: Metadata = {
  title: 'Cupons — Administração',
  robots: { index: false, follow: false },
};

export default async function Page() {
  const coupons = await getAdminCoupons();

  return (
    <div>
      <Heading as="h1" size="lg" className="mb-2">
        Cupons
      </Heading>
      <Text tone="muted" className="mb-6 text-sm">
        Códigos de desconto que o cliente digita no carrinho.
      </Text>
      <CouponManager coupons={coupons} />
    </div>
  );
}
