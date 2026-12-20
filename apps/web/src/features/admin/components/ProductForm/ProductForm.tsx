'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import type { AdminProductDetail, Brand, Category, Collection, ProductGender } from '@asn/types';
import { Button, Heading, Text } from '@asn/ui';
import { inputClassName, labelClassName } from '@/components/form/formStyles';
import { FieldErrorText } from '@/components/form/FieldErrorText';
import { centsToReais, reaisToCents } from '@/lib/formatMoney';
import { ImageUploadField } from '@/components/form/ImageUploadField';
import type { AdminProductFormInput } from '@/services/adminProducts.service';
import { createAdminProductAction, updateAdminProductAction } from '@/actions/adminProducts';

interface ProductFormValues {
  name: string;
  description: string;
  materialsText: string;
  technologiesText: string;
  gender: ProductGender;
  // Em reais (o que o admin digita) — convertido de/para centavos só nas
  // bordas (`toFormValues` e `onSubmit`).
  priceInReais: number;
  compareAtPriceInReais: number | null;
  brandId: string;
  categoryId: string;
  collectionId: string;
  isPublished: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  images: { url: string; alt: string; width: number; height: number; position: number }[];
  variants: {
    size: string;
    colorName: string;
    colorHex: string;
    stockQuantity: number;
    priceOverrideInReais: number | null;
  }[];
}

const GENDERS: { value: ProductGender; label: string }[] = [
  { value: 'UNISSEX', label: 'Unissex' },
  { value: 'MASCULINO', label: 'Masculino' },
  { value: 'FEMININO', label: 'Feminino' },
  { value: 'INFANTIL', label: 'Infantil' },
];

function toFormValues(product?: AdminProductDetail): ProductFormValues {
  if (!product) {
    return {
      name: '',
      description: '',
      materialsText: '',
      technologiesText: '',
      gender: 'UNISSEX',
      priceInReais: 0,
      compareAtPriceInReais: null,
      brandId: '',
      categoryId: '',
      collectionId: '',
      isPublished: true,
      isNewArrival: true,
      isBestSeller: false,
      images: [{ url: '', alt: '', width: 1200, height: 1500, position: 0 }],
      variants: [
        {
          size: '',
          colorName: '',
          colorHex: '#16160F',
          stockQuantity: 0,
          priceOverrideInReais: null,
        },
      ],
    };
  }
  return {
    name: product.name,
    description: product.description,
    materialsText: product.materials.join(', '),
    technologiesText: product.technologies.join(', '),
    gender: product.gender,
    priceInReais: centsToReais(product.priceInCents),
    compareAtPriceInReais:
      product.compareAtPriceInCents === null ? null : centsToReais(product.compareAtPriceInCents),
    brandId: product.brandId,
    categoryId: product.categoryId,
    collectionId: product.collectionId ?? '',
    isPublished: product.isPublished,
    isNewArrival: product.isNewArrival,
    isBestSeller: product.isBestSeller,
    images: product.images.map(({ url, alt, width, height, position }) => ({
      url,
      alt,
      width,
      height,
      position,
    })),
    variants: product.variants.map(
      ({ size, colorName, colorHex, stockQuantity, priceOverrideInCents }) => ({
        size,
        colorName,
        colorHex,
        stockQuantity,
        priceOverrideInReais:
          priceOverrideInCents === null ? null : centsToReais(priceOverrideInCents),
      }),
    ),
  };
}

/**
 * Um único formulário serve criação e edição — `product` presente = edição
 * (PATCH), ausente = criação (POST). Preço em reais na tela, convertido
 * pra centavos só no submit (`reaisToCents`) — mesma UX de
 * digitar dinheiro que o resto do site, o contrato com a API continua em
 * centavos.
 */
export function ProductForm({
  product,
  copyFrom,
  brands,
  categories,
  collections,
}: {
  product?: AdminProductDetail;
  /** "Duplicar": preenche o formulário de um produto novo a partir deste. */
  copyFrom?: AdminProductDetail;
  brands: Brand[];
  categories: Pick<Category, 'id' | 'name'>[];
  collections: Pick<Collection, 'id' | 'name'>[];
}) {
  const router = useRouter();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<ProductFormValues>({
    defaultValues: copyFrom
      ? { ...toFormValues(copyFrom), name: `${copyFrom.name} (cópia)`, isPublished: false }
      : toFormValues(product),
  });

  const imagesArray = useFieldArray({ control, name: 'images' });
  const variantsArray = useFieldArray({ control, name: 'variants' });
  const watchedImages = useWatch({ control, name: 'images' });

  /** Cria de uma vez todos os tamanhos de uma cor (ex: 37 ao 44). */
  function addSizeGrid({ colorName, colorHex, from, to, stock }: SizeGridValues) {
    const key = (v: { colorName: string; size: string }) =>
      `${v.colorName.trim().toLowerCase()}|${v.size.trim()}`;
    // A linha em branco inicial sai; as preenchidas ficam.
    const current = getValues('variants').filter((v) => v.size.trim() || v.colorName.trim());
    const existing = new Set(current.map(key));
    const added = [];
    for (let size = from; size <= to; size += 1) {
      const variant = {
        size: String(size),
        colorName,
        colorHex,
        stockQuantity: stock,
        priceOverrideInReais: null,
      };
      if (!existing.has(key(variant))) added.push(variant);
    }
    variantsArray.replace([...current, ...added]);
  }

  async function onSubmit(values: ProductFormValues) {
    setSubmitError(null);
    setIsSubmitting(true);
    try {
      const input: AdminProductFormInput = {
        name: values.name,
        description: values.description,
        materials: values.materialsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        technologies: values.technologiesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        gender: values.gender,
        priceInCents: reaisToCents(Number(values.priceInReais)),
        // `valueAsNumber` num campo vazio produz `NaN`, não `null`/`undefined`
        // — `Number.isFinite` cobre os dois casos de "sem valor" de uma vez.
        compareAtPriceInCents: Number.isFinite(values.compareAtPriceInReais)
          ? reaisToCents(Number(values.compareAtPriceInReais))
          : null,
        brandId: values.brandId,
        categoryId: values.categoryId,
        collectionId: values.collectionId || null,
        isPublished: values.isPublished,
        isNewArrival: values.isNewArrival,
        isBestSeller: values.isBestSeller,
        images: values.images.map((image, index) => ({
          ...image,
          alt: image.alt.trim() || values.name,
          position: index,
        })),
        variants: values.variants.map(({ priceOverrideInReais, ...variant }) => ({
          ...variant,
          size: variant.size.trim(),
          colorName: variant.colorName.trim(),
          stockQuantity: Number(variant.stockQuantity),
          priceOverrideInCents:
            priceOverrideInReais !== null && Number.isFinite(priceOverrideInReais)
              ? reaisToCents(Number(priceOverrideInReais))
              : null,
        })),
      };

      const result = product
        ? await updateAdminProductAction(product.id, input)
        : await createAdminProductAction(input);

      if (!result.success) {
        setSubmitError(result.message);
        return;
      }
      router.push('/admin/produtos');
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  // Campos dentro de `images[]`/`variants[]` são `required` no `register`
  // mas não têm `FieldErrorText` individual (tabela ficaria poluída) — se
  // a falha de validação for lá dentro (não nos campos de topo, que já
  // mostram erro inline), isto é o único feedback que o usuário vê.
  function onInvalid() {
    setSubmitError('Preencha todos os campos obrigatórios, inclusive nas fotos e nos tamanhos.');
  }

  return (
    <form onSubmit={handleSubmit(onSubmit, onInvalid)} className="flex flex-col gap-10" noValidate>
      <section className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className={labelClassName} htmlFor="name">
            Nome
          </label>
          <input
            id="name"
            className={inputClassName}
            {...register('name', {
              required: 'Informe o nome.',
              minLength: { value: 2, message: 'Nome muito curto.' },
            })}
          />
          <FieldErrorText error={errors.name} />
        </div>

        <div className="sm:col-span-2">
          <label className={labelClassName} htmlFor="description">
            Descrição
          </label>
          <textarea
            id="description"
            rows={4}
            className={inputClassName}
            {...register('description', { required: 'Informe a descrição.' })}
          />
          <FieldErrorText error={errors.description} />
        </div>

        <div>
          <label className={labelClassName} htmlFor="brandId">
            Marca
          </label>
          <select
            id="brandId"
            className={inputClassName}
            {...register('brandId', { required: 'Escolha a marca.' })}
          >
            <option value="">Selecione...</option>
            {brands.map((brand) => (
              <option key={brand.id} value={brand.id}>
                {brand.name}
              </option>
            ))}
          </select>
          <FieldErrorText error={errors.brandId} />
        </div>

        <div>
          <label className={labelClassName} htmlFor="categoryId">
            Categoria
          </label>
          <select
            id="categoryId"
            className={inputClassName}
            {...register('categoryId', { required: 'Escolha a categoria.' })}
          >
            <option value="">Selecione...</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
          <FieldErrorText error={errors.categoryId} />
        </div>

        <div>
          <label className={labelClassName} htmlFor="collectionId">
            Coleção (opcional)
          </label>
          <select id="collectionId" className={inputClassName} {...register('collectionId')}>
            <option value="">Nenhuma</option>
            {collections.map((collection) => (
              <option key={collection.id} value={collection.id}>
                {collection.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelClassName} htmlFor="gender">
            Gênero
          </label>
          <select id="gender" className={inputClassName} {...register('gender')}>
            {GENDERS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelClassName} htmlFor="priceInReais">
            Preço (R$)
          </label>
          <input
            id="priceInReais"
            type="number"
            step="0.01"
            min={0}
            className={inputClassName}
            {...register('priceInReais', { required: true, valueAsNumber: true, min: 0.01 })}
          />
          <FieldErrorText error={errors.priceInReais} />
        </div>

        <div>
          <label className={labelClassName} htmlFor="compareAtPriceInReais">
            Preço &ldquo;de&rdquo; (opcional, riscado)
          </label>
          <input
            id="compareAtPriceInReais"
            type="number"
            step="0.01"
            min={0}
            className={inputClassName}
            {...register('compareAtPriceInReais', { valueAsNumber: true })}
          />
        </div>

        <div>
          <label className={labelClassName} htmlFor="materialsText">
            Materiais (separados por vírgula)
          </label>
          <input id="materialsText" className={inputClassName} {...register('materialsText')} />
        </div>

        <div>
          <label className={labelClassName} htmlFor="technologiesText">
            Tecnologias (separadas por vírgula)
          </label>
          <input
            id="technologiesText"
            className={inputClassName}
            {...register('technologiesText')}
          />
        </div>

        <div className="flex flex-col gap-2 sm:col-span-2">
          <label className="flex items-center gap-2">
            <input type="checkbox" {...register('isPublished')} />
            <Text size="sm">Publicado (visível na loja)</Text>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" {...register('isNewArrival')} />
            <Text size="sm">Mostrar em &ldquo;Lançamentos&rdquo; na página inicial</Text>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" {...register('isBestSeller')} />
            <Text size="sm">Mostrar em &ldquo;Mais Vendidos&rdquo; na página inicial</Text>
          </label>
        </div>
      </section>

      <section>
        <div className="mb-1 flex items-center justify-between">
          <Heading as="h2" size="sm">
            Fotos
          </Heading>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() =>
              imagesArray.append({
                url: '',
                alt: '',
                width: 1200,
                height: 1500,
                position: imagesArray.fields.length,
              })
            }
          >
            Adicionar foto
          </Button>
        </div>
        <Text size="xs" tone="muted" className="mb-4">
          A primeira foto é a capa do produto na loja.
        </Text>
        <div className="flex flex-col gap-4">
          {imagesArray.fields.map((field, index) => (
            <div
              key={field.id}
              className="flex flex-col gap-3 border border-ink/10 p-4 sm:flex-row"
            >
              <div className="flex h-28 w-24 shrink-0 items-center justify-center overflow-hidden border border-ink/10 text-center text-xs text-ink-muted">
                {watchedImages?.[index]?.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={watchedImages[index].url}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  'Sem foto'
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                <ImageUploadField
                  id={`images-${index}-url`}
                  label={index === 0 ? 'Foto de capa' : `Foto ${index + 1}`}
                  registration={register(`images.${index}.url`, { required: true })}
                  onUploaded={({ url, width, height }) => {
                    setValue(`images.${index}.url`, url);
                    setValue(`images.${index}.width`, width);
                    setValue(`images.${index}.height`, height);
                  }}
                />
                <div>
                  <label className={labelClassName} htmlFor={`images-${index}-alt`}>
                    Descrição da foto (opcional)
                  </label>
                  <input
                    id={`images-${index}-alt`}
                    className={inputClassName}
                    placeholder="Se vazio, usa o nome do produto"
                    {...register(`images.${index}.alt`)}
                  />
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={index === 0}
                    onClick={() => imagesArray.move(index, 0)}
                  >
                    Usar como capa
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={imagesArray.fields.length <= 1}
                    onClick={() => imagesArray.remove(index)}
                  >
                    Remover
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between">
          <Heading as="h2" size="sm">
            Tamanhos, cores e estoque
          </Heading>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() =>
              variantsArray.append({
                size: '',
                colorName: '',
                colorHex: '#16160F',
                stockQuantity: 0,
                priceOverrideInReais: null,
              })
            }
          >
            Adicionar um tamanho
          </Button>
        </div>
        <SizeGridAdder onAdd={addSizeGrid} />
        <div className="flex flex-col gap-4">
          {variantsArray.fields.map((field, index) => (
            <div
              key={field.id}
              className="grid grid-cols-2 gap-3 border border-ink/10 p-4 sm:grid-cols-[1fr_1fr_80px_1fr_1fr_auto]"
            >
              <div>
                <label className={labelClassName}>Tamanho</label>
                <input
                  className={inputClassName}
                  {...register(`variants.${index}.size`, { required: true })}
                />
              </div>
              <div>
                <label className={labelClassName}>Cor</label>
                <input
                  className={inputClassName}
                  placeholder="Preto"
                  {...register(`variants.${index}.colorName`, { required: true })}
                />
              </div>
              <div>
                <label className={labelClassName}>Tom</label>
                <input
                  type="color"
                  aria-label="Tom da cor"
                  className="h-12 w-full border border-ink/15 bg-transparent p-1"
                  {...register(`variants.${index}.colorHex`, { required: true })}
                />
              </div>
              <div>
                <label className={labelClassName}>Estoque</label>
                <input
                  type="number"
                  min={0}
                  className={inputClassName}
                  {...register(`variants.${index}.stockQuantity`, {
                    valueAsNumber: true,
                    required: true,
                    min: 0,
                  })}
                />
              </div>
              <div>
                <label className={labelClassName}>Preço próprio</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  placeholder="Opcional"
                  className={inputClassName}
                  {...register(`variants.${index}.priceOverrideInReais`, { valueAsNumber: true })}
                />
              </div>
              <div className="flex items-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={variantsArray.fields.length <= 1}
                  onClick={() => variantsArray.remove(index)}
                >
                  Remover
                </Button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {submitError && (
        <Text size="sm" className="text-error" role="alert">
          {submitError}
        </Text>
      )}

      <div className="flex gap-4">
        <Button type="submit" size="lg" isLoading={isSubmitting}>
          {product ? 'Salvar alterações' : 'Criar produto'}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="lg"
          onClick={() => router.push('/admin/produtos')}
        >
          Cancelar
        </Button>
      </div>
    </form>
  );
}

interface SizeGridValues {
  colorName: string;
  colorHex: string;
  from: number;
  to: number;
  stock: number;
}

/** Campos soltos (fora do formulário do produto) só para gerar as linhas. */
function SizeGridAdder({ onAdd }: { onAdd: (values: SizeGridValues) => void }) {
  const [colorName, setColorName] = useState('');
  const [colorHex, setColorHex] = useState('#16160F');
  const [from, setFrom] = useState('37');
  const [to, setTo] = useState('44');
  const [stock, setStock] = useState('1');
  const [error, setError] = useState<string | null>(null);

  function handleAdd() {
    const values = {
      colorName: colorName.trim(),
      colorHex,
      from: Number(from),
      to: Number(to),
      stock: Math.max(0, Math.floor(Number(stock) || 0)),
    };
    if (
      !values.colorName ||
      !values.from ||
      values.to < values.from ||
      values.to - values.from > 30
    ) {
      setError('Informe a cor e um intervalo de tamanhos válido (ex: 37 a 44).');
      return;
    }
    setError(null);
    onAdd(values);
  }

  const fields = [
    { id: 'grid-from', label: 'Do tamanho', value: from, set: setFrom },
    { id: 'grid-to', label: 'Até', value: to, set: setTo },
    { id: 'grid-stock', label: 'Estoque de cada', value: stock, set: setStock },
  ];

  return (
    <div className="mb-4 bg-ink/5 p-4">
      <Text size="sm" weight="medium" className="mb-3">
        Adicionar grade de tamanhos de uma cor
      </Text>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_80px_1fr_1fr_1fr_auto]">
        <div>
          <label className={labelClassName} htmlFor="grid-color">
            Cor
          </label>
          <input
            id="grid-color"
            className={inputClassName}
            placeholder="Preto"
            value={colorName}
            onChange={(e) => setColorName(e.target.value)}
          />
        </div>
        <div>
          <label className={labelClassName} htmlFor="grid-hex">
            Tom
          </label>
          <input
            id="grid-hex"
            type="color"
            className="h-12 w-full border border-ink/15 bg-transparent p-1"
            value={colorHex}
            onChange={(e) => setColorHex(e.target.value)}
          />
        </div>
        {fields.map((field) => (
          <div key={field.id}>
            <label className={labelClassName} htmlFor={field.id}>
              {field.label}
            </label>
            <input
              id={field.id}
              type="number"
              min={0}
              className={inputClassName}
              value={field.value}
              onChange={(e) => field.set(e.target.value)}
            />
          </div>
        ))}
        <div className="flex items-end">
          <Button type="button" variant="secondary" size="sm" onClick={handleAdd}>
            Gerar
          </Button>
        </div>
      </div>
      {error && (
        <Text size="xs" className="mt-2 text-error" role="alert">
          {error}
        </Text>
      )}
    </div>
  );
}
