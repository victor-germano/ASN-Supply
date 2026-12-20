import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Container } from '@asn/ui';
import { getCurrentUser } from '@/services/auth.service';
import { LogoutButton } from '@/features/auth/components/LogoutButton/LogoutButton';

/**
 * Mesmo padrão de `conta/layout.tsx`: o middleware (`/admin/:path*`) já
 * exige `Role.ADMIN` antes desta camada rodar — isto aqui é defesa em
 * profundidade (cookie válido mas não corresponde a ninguém, ou papel
 * mudou entre o token ser emitido e agora). Diferença de propósito: quem
 * cai aqui sem ser ADMIN (inclusive um CUSTOMER autenticado) volta pra `/`
 * em silêncio, não pra `/admin/entrar` — não faz sentido "convidar" um
 * cliente comum a tentar logar numa área administrativa que não é dele.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

const ADMIN_LINKS = [
  { href: '/admin', label: 'Painel' },
  { href: '/admin/produtos', label: 'Produtos' },
  { href: '/admin/catalogo', label: 'Marcas e categorias' },
  { href: '/admin/pedidos', label: 'Pedidos' },
  { href: '/admin/cupons', label: 'Cupons' },
  { href: '/admin/divulgacao', label: 'Banners e posts' },
  { href: '/admin/perguntas', label: 'Perguntas' },
  { href: '/admin/avaliacoes', label: 'Avaliações' },
  { href: '/admin/newsletter', label: 'Newsletter' },
  { href: '/admin/clientes', label: 'Clientes' },
  { href: '/admin/senha', label: 'Minha senha' },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/admin/entrar');
  }
  if (user.role !== 'ADMIN') {
    redirect('/');
  }

  return (
    <main className="bg-bone-100">
      <Container className="grid grid-cols-1 gap-10 py-section lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav
          aria-label="Administração"
          className="flex flex-row flex-wrap gap-x-5 gap-y-3 lg:flex-col lg:gap-4"
        >
          {ADMIN_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm text-ink hover:text-olive-600"
            >
              {link.label}
            </Link>
          ))}
          <Link href="/" className="text-sm text-ink-muted hover:text-olive-600">
            Ver a loja
          </Link>
          <LogoutButton className="text-left text-sm text-ink-muted hover:text-error" />
        </nav>
        <div>{children}</div>
      </Container>
    </main>
  );
}
