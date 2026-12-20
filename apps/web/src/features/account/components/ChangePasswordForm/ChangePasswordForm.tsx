'use client';

import { useState, type FormEvent } from 'react';
import { Button, Text } from '@asn/ui';
import { inputClassName, labelClassName } from '@/components/form/formStyles';
import { changePasswordAction } from '@/actions/adminStore';

const FIELDS = [
  { name: 'current', label: 'Senha atual', autoComplete: 'current-password' },
  { name: 'next', label: 'Nova senha (mínimo 8 caracteres)', autoComplete: 'new-password' },
  { name: 'confirm', label: 'Repita a nova senha', autoComplete: 'new-password' },
];

export function ChangePasswordForm() {
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const next = String(form.get('next'));
    if (next !== form.get('confirm')) {
      setMessage({ ok: false, text: 'As duas senhas novas não são iguais.' });
      return;
    }
    setMessage(null);
    setIsPending(true);
    const result = await changePasswordAction(String(form.get('current')), next);
    setIsPending(false);
    if (!result.success) {
      setMessage({ ok: false, text: result.message });
      return;
    }
    element.reset();
    setMessage({ ok: true, text: 'Senha alterada.' });
  }

  return (
    <form onSubmit={handleSubmit} className="flex max-w-sm flex-col gap-4">
      {FIELDS.map((field) => (
        <div key={field.name}>
          <label className={labelClassName} htmlFor={field.name}>
            {field.label}
          </label>
          <input
            id={field.name}
            name={field.name}
            type="password"
            required
            minLength={field.name === 'current' ? undefined : 8}
            maxLength={72}
            autoComplete={field.autoComplete}
            className={inputClassName}
          />
        </div>
      ))}
      {message && (
        <Text size="sm" className={message.ok ? '' : 'text-error'} role="status">
          {message.text}
        </Text>
      )}
      <Button type="submit" isLoading={isPending}>
        Alterar senha
      </Button>
    </form>
  );
}
