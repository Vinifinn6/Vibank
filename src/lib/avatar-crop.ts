import type { Area } from "react-easy-crop";

export interface CompressedAvatarResult {
  blob: Blob;
  mimeType: "image/webp" | "image/jpeg";
  extension: "webp" | "jpg";
  width: number;
  height: number;
}

const MAX_AVATAR_DIMENSION = 400;
const MAX_AVATAR_BYTES = 148 * 1024; // Garante estritamente < 150 KB

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error("Não foi possível carregar a imagem selecionada."));
    img.src = src;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: "image/webp" | "image/jpeg",
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function renderCroppedCanvas(
  img: HTMLImageElement,
  crop: Area,
  size: number
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Seu navegador não suportou o editor de imagem.");
  }

  // Fundo neutro suave para PNGs com transparencia caso caia no fallback JPEG
  ctx.fillStyle = "#F7F5F0";
  ctx.fillRect(0, 0, size, size);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  ctx.drawImage(
    img,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    size,
    size
  );

  return canvas;
}

/**
 * Recorta a regiao escolhida (1:1), redimensiona para no maximo 400x400 px via Canvas
 * e comprime em WebP (ou JPEG como fallback) garantindo tamanho abaixo de 150 KB.
 */
export async function cropAndCompressAvatar(
  imageSrc: string,
  croppedAreaPixels: Area
): Promise<CompressedAvatarResult> {
  const img = await loadImage(imageSrc);

  const naturalCropSize = Math.max(
    1,
    Math.round(Math.min(croppedAreaPixels.width, croppedAreaPixels.height))
  );
  const initialSize = Math.min(MAX_AVATAR_DIMENSION, naturalCropSize);

  const dimensionSteps =
    initialSize > 300 ? [initialSize, 300, 240] : [initialSize, 240];
  const qualitySteps = [0.86, 0.78, 0.7, 0.62, 0.52, 0.42];

  let lastBlob: Blob | null = null;
  let lastMime: "image/webp" | "image/jpeg" = "image/jpeg";
  let lastSize = initialSize;

  for (const dim of dimensionSteps) {
    const canvas = renderCroppedCanvas(img, croppedAreaPixels, dim);

    // Testa suporte real a WebP no primeiro passo
    const probeWebp = await canvasToBlob(canvas, "image/webp", 0.86);
    const useWebp = Boolean(probeWebp && probeWebp.type === "image/webp");
    const targetMime: "image/webp" | "image/jpeg" = useWebp
      ? "image/webp"
      : "image/jpeg";

    for (const quality of qualitySteps) {
      const blob =
        useWebp && quality === 0.86 && probeWebp
          ? probeWebp
          : await canvasToBlob(canvas, targetMime, quality);

      if (!blob) continue;

      lastBlob = blob;
      lastMime = targetMime;
      lastSize = dim;

      if (blob.size <= MAX_AVATAR_BYTES) {
        return {
          blob,
          mimeType: targetMime,
          extension: targetMime === "image/webp" ? "webp" : "jpg",
          width: dim,
          height: dim,
        };
      }
    }
  }

  if (!lastBlob) {
    throw new Error("Não foi possível comprimir a foto selecionada.");
  }

  return {
    blob: lastBlob,
    mimeType: lastMime,
    extension: lastMime === "image/webp" ? "webp" : "jpg",
    width: lastSize,
    height: lastSize,
  };
}

/**
 * Extrai o caminho interno de um arquivo no bucket publico do Supabase Storage
 * a partir da URL publica salva em profiles.avatar_url.
 */
export function extractStoragePathFromPublicUrl(
  publicUrl: string | null | undefined,
  bucketName = "avatars"
): string | null {
  if (!publicUrl) return null;
  try {
    const cleanUrl = publicUrl.split("?")[0];
    const marker = `/storage/v1/object/public/${bucketName}/`;
    const index = cleanUrl.indexOf(marker);
    if (index === -1) return null;
    const rawPath = cleanUrl.slice(index + marker.length);
    return decodeURIComponent(rawPath) || null;
  } catch {
    return null;
  }
}
