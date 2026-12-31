/**
 * Preparar uma fotografia para guardar.
 *
 * É desenhada de novo, mais pequena. Além de caber, isto deixa para trás o que a
 * câmara escreve no ficheiro sem ninguém ver, como o sítio onde foi tirada.
 */

const MAX_SIDE = 1280;

export async function reducePhoto(file: Blob, maxSide = MAX_SIDE): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('sem canvas');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => { canvas.toBlob(resolve, 'image/jpeg', 0.85); });
    if (!blob) throw new Error('sem imagem');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
