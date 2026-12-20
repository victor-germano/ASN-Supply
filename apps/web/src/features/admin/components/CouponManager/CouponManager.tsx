'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { AdminCoupon, SaveCouponInput } from '@asn/types';
import { Badge, Button, Heading, Text } from '@asn/ui';
import { inputClassName, labelClassName } from '@/components/form/formStyles';
import { centsToReais, formatMoney, reaisToCents } from '@/lib/formatMoney';
import { createCouponAction, deleteCouponAction, updateCouponAction } from '@/actions/adminStore';

const money = (cents: number) => formatMoney({ amountInCents: cents, currency: 'BRL' });
const optional = (value: FormDataEntryValue | null) => {
  const text = String(value ?? '').trim();
  return text === '' ? null : Number(text.replace(',', '.'));
};

export function CouponManager({ coupons }: { coupons: AdminCoupon[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<AdminCoupon | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  // Muda a cada salvamento para o formulário (não controlado) limpar.
  const [version, setVersion] = useState(0);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = optional(form.get('value'));
    const minOrder = optional(form.get('minOrder'));
    const expires = String(form.get('expiresAt') ?? '');
    const isPercent = form.get('type') === 'percent';
    const input: SaveCouponInput = {
      percentageOff: isPercent && value !== null ? Math.round(value) : null,
      amountOffInCents: !isPercent && value !== null ? reaisToCents(value) : null,
      minOrderInCents: minOrder ? reaisToCents(minOrder) : null,
      // Vale até o fim do dia escolhido, no horário de Brasília.
      expiresAt: expires ? `${expires}T23:59:59-03:00` : null,
      maxRedemptions: optional(form.get('maxRedemptions')) || null,
      isActive: form.get('isActive') === 'on',
    };

    setError(null);
    setIsPending(true);
    const result = editing
      ? await updateCouponAction(editing.code, input)
      : await createCouponAction({ ...input, code: String(form.get('code') ?? '').trim() });
    setIsPending(false);
    if (!result.success) {
      setError(result.message);
      return;
    }
    setEditing(null);
    setVersion((v) => v + 1);
    router.refresh();
  }

  async function handleDelete(coupon: AdminCoupon) {
    if (!window.confirm(`Excluir o cupom ${coupon.code}?`)) return;
    const result = await deleteCouponAction(coupon.code);
    if (!result.success) setError(result.message);
    else router.refresh();
  }

  return (
    <div className="flex flex-col gap-10">
      {coupons.length === 0 ? (
        <Text tone="muted">Nenhum cupom cadastrado.</Text>
      ) : (
        <ul className="flex flex-col divide-y divide-ink/10 border-t border-ink/10">
          {coupons.map((coupon) => (
            <li key={coupon.code} className="flex flex-wrap items-center gap-3 py-3 text-sm">
              <span className="min-w-32 font-medium">{coupon.code}</span>
              <span className="flex-1 text-ink-muted">
                {coupon.percentageOff !== null
                  ? `${coupon.percentageOff}% de desconto`
                  : `${money(coupon.amountOffInCents ?? 0)} de desconto`}
                {coupon.minOrderInCents !== null && ` · mínimo ${money(coupon.minOrderInCents)}`}
                {coupon.expiresAt &&
                  ` · até ${new Date(coupon.expiresAt).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`}
                {` · ${coupon.redemptionCount}${coupon.maxRedemptions ? `/${coupon.maxRedemptions}` : ''} uso(s)`}
              </span>
              <Badge tone={coupon.isActive ? 'olive' : 'outline'}>
                {coupon.isActive ? 'Ativo' : 'Desativado'}
              </Badge>
              <Button variant="secondary" size="sm" onClick={() => setEditing(coupon)}>
                Editar
              </Button>
              <Button variant="ghost" size="sm" onClick={() => handleDelete(coupon)}>
                Excluir
              </Button>
            </li>
          ))}
        </ul>
      )}

      <form
        key={`${editing?.code ?? 'novo'}-${version}`}
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-4 border border-ink/10 p-4 sm:grid-cols-2"
      >
        <Heading as="h2" size="sm" className="sm:col-span-2">
          {editing ? `Editar ${editing.code}` : 'Novo cupom'}
        </Heading>
        {!editing && (
          <div className="sm:col-span-2">
            <label className={labelClassName} htmlFor="code">
              Código
            </label>
            <input
              id="code"
              name="code"
              required
              placeholder="BEMVINDO10"
              className={`${inputClassName} uppercase`}
            />
          </div>
        )}
        <div>
          <label className={labelClassName} htmlFor="type">
            Tipo de desconto
          </label>
          <select
            id="type"
            name="type"
            className={inputClassName}
            defaultValue={typeof editing?.amountOffInCents === 'number' ? 'amount' : 'percent'}
          >
            <option value="percent">Porcentagem (%)</option>
            <option value="amount">Valor em reais (R$)</option>
          </select>
        </div>
        <Field
          name="value"
          label="Desconto"
          required
          defaultValue={
            editing?.percentageOff ??
            (typeof editing?.amountOffInCents === 'number'
              ? centsToReais(editing.amountOffInCents)
              : '')
          }
        />
        <Field
          name="minOrder"
          label="Compra mínima em R$ (opcional)"
          defaultValue={
            typeof editing?.minOrderInCents === 'number'
              ? centsToReais(editing.minOrderInCents)
              : ''
          }
        />
        <Field
          name="maxRedemptions"
          label="Limite de usos (opcional)"
          defaultValue={editing?.maxRedemptions ?? ''}
        />
        <div>
          <label className={labelClassName} htmlFor="expiresAt">
            Válido até (opcional)
          </label>
          <input
            id="expiresAt"
            name="expiresAt"
            type="date"
            className={inputClassName}
            defaultValue={
              editing?.expiresAt
                ? new Date(editing.expiresAt).toLocaleDateString('sv-SE', {
                    timeZone: 'America/Sao_Paulo',
                  })
                : ''
            }
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isActive" defaultChecked={editing?.isActive ?? true} />
          Cupom ativo
        </label>
        {error && (
          <Text size="sm" className="text-error sm:col-span-2" role="alert">
            {error}
          </Text>
        )}
        <div className="flex gap-3 sm:col-span-2">
          <Button type="submit" isLoading={isPending}>
            {editing ? 'Salvar cupom' : 'Criar cupom'}
          </Button>
          {editing && (
            <Button type="button" variant="secondary" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}

function Field({
  name,
  label,
  required,
  defaultValue,
}: {
  name: string;
  label: string;
  required?: boolean;
  defaultValue: string | number;
}) {
  return (
    <div>
      <label className={labelClassName} htmlFor={name}>
        {label}
      </label>
      <input
        id={name}
        name={name}
        type="number"
        min={0}
        step="0.01"
        required={required}
        defaultValue={defaultValue}
        className={inputClassName}
      />
    </div>
  );
}
