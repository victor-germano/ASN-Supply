import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/services/auth.service';

/**
 * Ponto de entrada neutro para o link do header (`AccountButton`): quem
 * chega aqui já passou pelo `conta/layout.tsx` (autenticado, senão já foi
 * redirecionado para /entrar) — só falta escolher a primeira sub-página.
 */
export default async function ContaIndexPage() {
  // Quem administra a loja cai direto no painel pelo ícone de conta.
  const user = await getCurrentUser();
  redirect(user?.role === 'ADMIN' ? '/admin' : '/conta/pedidos');
}
