import { bytesToBase64 } from "@hatch/space-sdk/client";

/**
 * Remoção de fundo sem chave e sem cadastro, direto no navegador.
 *
 * Motor principal: @imgly/background-removal (modelo ISNet rodando no
 * aparelho), carregado por CDN só quando a pessoa pede o recorte —
 * a biblioteca não entra no pacote do painel (a versão dela conflita
 * com o zod do painel) e o modelo baixa uma vez e fica em cache do
 * navegador. Sem conta, sem chave, a foto não sai do aparelho.
 *
 * Reserva automática: recorte por inundação a partir das bordas
 * (flood fill) em canvas, que funciona bem quando o fundo é sólido
 * ou quase sólido — é o caso das imagens geradas com "Remover fundo"
 * ligado, cujo prompt pede fundo branco limpo. Se os dois falharem,
 * quem chamou mantém a imagem original e avisa.
 */

export type BgRemovalProgress = (message: string) => void;

interface ImglyModule {
  removeBackground: (
    image: Blob,
    config?: {
      model?: string;
      output?: { format?: string; quality?: number; type?: string };
      progress?: (key: string, current: number, total: number) => void;
    },
  ) => Promise<Blob>;
}

const IMGLY_CDN_URL =
  "https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm";

let imglyModulePromise: Promise<ImglyModule> | null = null;

function loadImgly(): Promise<ImglyModule> {
  if (!imglyModulePromise) {
    // Runtime CDN import on purpose: bundling this library conflicts
    // with the panel's pinned zod, and loading it lazily keeps the
    // panel light for everyone who never removes a background.
    const specifier: string = IMGLY_CDN_URL;
    imglyModulePromise = import(/* @vite-ignore */ specifier) as Promise<ImglyModule>;
    imglyModulePromise.catch(() => {
      imglyModulePromise = null;
    });
  }
  return imglyModulePromise;
}

async function removeWithImgly(
  image: Blob,
  onProgress?: BgRemovalProgress,
): Promise<Blob> {
  onProgress?.("Baixando o motor de recorte (só na primeira vez)…");
  const mod = await loadImgly();
  const result = await mod.removeBackground(image, {
    model: "small",
    output: { format: "image/png", quality: 1, type: "foreground" },
    progress: (key, current, total) => {
      if (!onProgress || total <= 0) return;
      const percent = Math.min(100, Math.round((current / total) * 100));
      onProgress(
        key.startsWith("fetch")
          ? `Baixando o motor de recorte… ${percent}%`
          : `Removendo o fundo… ${percent}%`,
      );
    },
  });
  if (!result || result.size === 0) {
    throw new Error("recorte vazio");
  }
  return result.type === "image/png"
    ? result
    : new Blob([result], { type: "image/png" });
}

/**
 * Flood-fill cutout: starting from every border pixel, eat inward
 * through pixels whose color stays close to the border background
 * (with a local-similarity allowance for gentle gradients), then
 * feather the boundary. Great on solid studio backgrounds; throws
 * when the background is too busy to trust the result.
 */
async function removeWithFloodFill(image: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(image);
  const maxSide = 1280;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("canvas indisponível");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const frame = ctx.getImageData(0, 0, width, height);
  const data = frame.data;
  const total = width * height;

  // Average border color = the background reference.
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let borderCount = 0;
  const sampleBorder = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    rSum += data[i] ?? 0;
    gSum += data[i + 1] ?? 0;
    bSum += data[i + 2] ?? 0;
    borderCount += 1;
  };
  for (let x = 0; x < width; x += 2) {
    sampleBorder(x, 0);
    sampleBorder(x, height - 1);
  }
  for (let y = 0; y < height; y += 2) {
    sampleBorder(0, y);
    sampleBorder(width - 1, y);
  }
  const bgR = rSum / borderCount;
  const bgG = gSum / borderCount;
  const bgB = bSum / borderCount;

  const distToBg = (i: number) => {
    const dr = (data[i] ?? 0) - bgR;
    const dg = (data[i + 1] ?? 0) - bgG;
    const db = (data[i + 2] ?? 0) - bgB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  const background = new Uint8Array(total);
  const queue: number[] = [];
  const pushIfBackground = (index: number, fromIndex: number) => {
    if (background[index]) return;
    const i = index * 4;
    const from = fromIndex * 4;
    const localDist = Math.sqrt(
      ((data[i] ?? 0) - (data[from] ?? 0)) ** 2 +
        ((data[i + 1] ?? 0) - (data[from + 1] ?? 0)) ** 2 +
        ((data[i + 2] ?? 0) - (data[from + 2] ?? 0)) ** 2,
    );
    if (distToBg(i) < 32 || (localDist < 10 && distToBg(i) < 64)) {
      background[index] = 1;
      queue.push(index);
    }
  };
  for (let x = 0; x < width; x += 1) {
    pushIfBackground(x, x);
    pushIfBackground((height - 1) * width + x, (height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    pushIfBackground(y * width, y * width);
    pushIfBackground(y * width + width - 1, y * width + width - 1);
  }
  while (queue.length > 0) {
    const index = queue.pop() as number;
    const x = index % width;
    const y = Math.floor(index / width);
    if (x > 0) pushIfBackground(index - 1, index);
    if (x < width - 1) pushIfBackground(index + 1, index);
    if (y > 0) pushIfBackground(index - width, index);
    if (y < height - 1) pushIfBackground(index + width, index);
  }

  let transparentCount = 0;
  for (let index = 0; index < total; index += 1) {
    if (background[index]) transparentCount += 1;
  }
  const fraction = transparentCount / total;
  if (fraction < 0.02 || fraction > 0.985) {
    throw new Error("fundo complexo demais para o recorte simples");
  }

  for (let index = 0; index < total; index += 1) {
    const i = index * 4;
    if (background[index]) {
      data[i + 3] = 0;
      continue;
    }
    // Feather: foreground pixels touching the background get partial
    // alpha based on how close their color is to the background.
    const x = index % width;
    const y = Math.floor(index / width);
    const touchesBackground =
      (x > 0 && background[index - 1]) ||
      (x < width - 1 && background[index + 1]) ||
      (y > 0 && background[index - width]) ||
      (y < height - 1 && background[index + width]);
    if (touchesBackground) {
      const closeness = Math.max(0, Math.min(1, (80 - distToBg(i)) / 80));
      data[i + 3] = Math.round(255 * (1 - closeness * 0.75));
    }
  }
  ctx.putImageData(frame, 0, 0);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob || blob.size === 0) throw new Error("recorte vazio");
  return blob;
}

/**
 * Removes the background and returns a transparent PNG. Tries the
 * on-device AI model first, then the flood-fill cutout. Throws only
 * when both fail — the caller keeps the original image and warns.
 */
export async function removeBackgroundSmart(
  image: Blob,
  onProgress?: BgRemovalProgress,
): Promise<{ blob: Blob; engine: "ia" | "recorte" }> {
  try {
    // Timeout: if the CDN/model download hangs, fall back to the
    // flood-fill cutout instead of spinning forever.
    const blob = await Promise.race([
      removeWithImgly(image, onProgress),
      new Promise<never>((_resolve, reject) =>
        setTimeout(() => reject(new Error("motor de recorte demorou demais")), 180_000),
      ),
    ]);
    return { blob, engine: "ia" };
  } catch {
    onProgress?.("Removendo o fundo com o recorte simples…");
    const blob = await removeWithFloodFill(image);
    return { blob, engine: "recorte" };
  }
}

/** Blob -> base64 (without the data: prefix) for the save action. */
export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return bytesToBase64(bytes);
}
