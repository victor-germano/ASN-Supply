/** Acima disto a foto é reduzida antes do envio: a Vercel recusa corpo acima de ~4 MB. */
const MAX_UPLOAD_BYTES = 1.5 * 1024 * 1024;
const MAX_DIMENSION = 2000;

/**
 * Foto de celular (5–10 MB) nunca chegava à API. Reduz no navegador para
 * JPEG de até 2000px; arquivos já pequenos vão como estão (preserva a
 * transparência de PNG/WEBP, como logos de marca).
 */
export async function shrinkImage(file: File): Promise<File> {
  if (file.size <= MAX_UPLOAD_BYTES) return file;

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  if (!context) return file;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.85),
  );
  if (!blob) return file;
  return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
}
