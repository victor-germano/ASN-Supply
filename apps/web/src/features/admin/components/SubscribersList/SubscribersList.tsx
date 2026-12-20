'use client';

import { useState } from 'react';
import type { AdminSubscriber } from '@asn/types';
import { Button, Text } from '@asn/ui';

export function SubscribersList({ subscribers }: { subscribers: AdminSubscriber[] }) {
  const [copied, setCopied] = useState(false);

  async function copyAll() {
    await navigator.clipboard.writeText(subscribers.map((s) => s.email).join(', '));
    setCopied(true);
  }

  function download() {
    const rows = subscribers.map((s) => {
      // Célula iniciada por =, +, - ou @ vira fórmula no Excel.
      const email = /^[=+\-@]/.test(s.email) ? `'${s.email}` : s.email;
      return `"${email.replaceAll('"', '""')}";${new Date(s.subscribedAt).toLocaleDateString('pt-BR')}`;
    });
    // O BOM faz o Excel ler os acentos corretamente.
    const csv = `\uFEFFE-mail;Inscrito em\n${rows.join('\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'newsletter-asn-supply.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  if (subscribers.length === 0) {
    return <Text tone="muted">Ninguém se inscreveu na newsletter ainda.</Text>;
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Text size="sm" tone="muted" className="flex-1">
          {subscribers.length} inscrito(s)
        </Text>
        <Button variant="secondary" size="sm" onClick={copyAll}>
          {copied ? 'Copiado' : 'Copiar e-mails'}
        </Button>
        <Button size="sm" onClick={download}>
          Baixar planilha
        </Button>
      </div>
      <ul className="flex flex-col divide-y divide-ink/10 border-t border-ink/10">
        {subscribers.map((s) => (
          <li key={s.email} className="flex justify-between gap-4 py-3 text-sm">
            <span className="break-all">{s.email}</span>
            <span className="text-ink-muted">
              {new Date(s.subscribedAt).toLocaleDateString('pt-BR')}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
