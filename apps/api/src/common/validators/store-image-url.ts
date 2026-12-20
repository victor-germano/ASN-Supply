import { Matches } from 'class-validator';

/**
 * A loja só carrega imagem do próprio site (caminho `/...`), da Cloudinary ou
 * da S3 (ver `next.config.mjs`: `remotePatterns` e CSP). Uma URL de outro
 * endereço colada no painel quebrava a página que a exibia.
 */
export const STORE_IMAGE_URL =
  /^(\/(?!\/)|https:\/\/res\.cloudinary\.com\/|https:\/\/[a-z0-9.-]+\.amazonaws\.com\/)/i;

export function IsStoreImageUrl(): PropertyDecorator {
  return Matches(STORE_IMAGE_URL, {
    message: 'Imagem de outro site não aparece na loja: use o botão "Enviar arquivo".',
  });
}
