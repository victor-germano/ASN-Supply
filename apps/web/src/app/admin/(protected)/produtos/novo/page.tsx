import type { Metadata } from 'next';
import { Heading } from '@asn/ui';
import {
  getAdminBrands,
  getAdminCategories,
  getAdminCollections,
} from '@/services/adminCatalog.service';
import { getAdminProduct } from '@/services/adminProducts.service';
import { ProductForm } from '@/features/admin/components/ProductForm/ProductForm';

export const metadata: Metadata = {
  title: 'Novo produto — Administração',
  robots: { index: false, follow: false },
};

export default async function NovoProdutoPage({
  searchParams,
}: {
  searchParams: Promise<{ copiar?: string }>;
}) {
  const { copiar } = await searchParams;
  const copyFrom = copiar ? await getAdminProduct(copiar).catch(() => undefined) : undefined;
  const [brands, categories, collections] = await Promise.all([
    getAdminBrands(),
    getAdminCategories(),
    getAdminCollections(),
  ]);

  return (
    <div>
      <Heading as="h1" size="lg" className="mb-6">
        Novo produto
      </Heading>
      <ProductForm
        copyFrom={copyFrom}
        brands={brands}
        categories={categories}
        collections={collections}
      />
    </div>
  );
}
