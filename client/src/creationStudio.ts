/**
 * Estúdio da seção Criação: monta os prompts de imagem e de vídeo para
 * os sites dos clientes.
 *
 * O prompt sai em inglês porque os modelos de imagem/vídeo entendem
 * melhor assim; nomes próprios e a descrição livre da pessoa entram
 * como foram digitados. Cada nicho tem a sua cena própria (o mesmo
 * dicionário de nichos da seção Prompts), então o prompt já nasce
 * específico do ramo — não é um texto genérico com o nome trocado.
 *
 * Imagem: gerada dentro do painel por fonte gratuita sem chave nem
 * cadastro. O campo livre em pt-BR é a descrição principal; nicho,
 * tipo, estilo e formato são apoio opcional. Vídeo: o Google Flow
 * não tem API para ligar no painel, então aqui só se monta o prompt
 * profissional para colar no Flow/Veo com os créditos grátis do dia.
 */

export type CreationMode = "imagem" | "video";
export type ImageFormat = "16:9" | "4:5" | "1:1" | "9:16";

export interface CreationFormState {
  mode: CreationMode;
  nicheId: string | null;
  customNiche: string;
  imageFreeText: string;
  imageType: string;
  imageStyle: string;
  imageFormat: ImageFormat;
  removeBackground: boolean;
  imagePrompt: string;
  videoScene: string;
  videoCamera: string;
  videoFormat: "16:9" | "9:16";
  videoDescription: string;
  videoPrompt: string;
}

export const DEFAULT_CREATION_FORM: CreationFormState = {
  mode: "imagem",
  nicheId: null,
  customNiche: "",
  imageFreeText: "",
  imageType: "hero",
  imageStyle: "fotografico",
  imageFormat: "16:9",
  removeBackground: false,
  imagePrompt: "",
  videoScene: "hero",
  videoCamera: "dolly-in",
  videoFormat: "16:9",
  videoDescription: "",
  videoPrompt: "",
};

export const IMAGE_TYPES: Array<{ id: string; label: string; detail: string; framing: string }> = [
  {
    id: "hero",
    label: "Hero do site",
    detail: "Primeira tela, impacto total",
    framing:
      "wide hero banner photograph for the homepage of a local business website, main subject positioned on the right third of the frame leaving clean, darker negative space on the left for the headline text, strong first impression that sells the business in two seconds",
  },
  {
    id: "ambiente",
    label: "Ambiente/fachada",
    detail: "O espaço da empresa",
    framing:
      "inviting view of the business space showing the full environment, architecture, lighting and atmosphere, photographed from a welcoming customer point of view at the entrance, people small in the background only, the place itself is the star",
  },
  {
    id: "produto",
    label: "Produto",
    detail: "Destaque do que vende",
    framing:
      "hero product shot for an online catalog, the product large and centered on a clean uncluttered background, crisp details, soft shadow, shallow depth of field, colors true to life, ready to sit on a website product card",
  },
  {
    id: "equipe",
    label: "Equipe/profissional",
    detail: "Quem atende o cliente",
    framing:
      "warm professional portrait of the team at work inside the business, smiling naturally and looking at the camera, real Brazilian professionals in their work uniforms, relaxed confident poses, background softly blurred",
  },
  {
    id: "poster",
    label: "Poster de oferta",
    detail: "Fundo para promoção",
    framing:
      "bold promotional poster background for a special offer, the product or service large and appetizing in the lower half, generous empty space at the top where the offer text will be added later, vibrant commercial energy, absolutely no text in the image",
  },
  {
    id: "fundo",
    label: "Fundo/textura",
    detail: "Base para seções do site",
    framing:
      "atmospheric background image for a website section, subtle and elegant, no single focal subject, gentle depth and texture related to the business, darker and calmer tones so white text placed over it stays perfectly readable",
  },
];

export const IMAGE_STYLES: Array<{ id: string; label: string; detail: string }> = [
  {
    id: "fotografico",
    label: "Fotográfico realista",
    detail:
      "photorealistic photography shot on a full-frame camera with a 35mm lens, natural daylight, sharp fine details, true-to-life colors, looks like a real photo taken inside a real Brazilian business, never an illustration",
  },
  {
    id: "cinematografico",
    label: "Cinematográfico",
    detail:
      "cinematic photography like a premium advertising film still, dramatic directional lighting, rich contrast, shallow depth of field with creamy bokeh, deep shadows and a warm highlight, elegant and expensive looking",
  },
  {
    id: "claro",
    label: "Claro e limpo",
    detail:
      "bright, clean and airy photography, soft daylight flooding the scene, white and light tones, gentle shadows, minimalist elegant composition with lots of breathing room, fresh and trustworthy",
  },
  {
    id: "vibrante",
    label: "Colorido vibrante",
    detail:
      "vivid saturated commercial advertising photography, bold energetic colors with strong contrast, appetizing and impossible to ignore in a feed, polished studio-quality color grading",
  },
];

export const IMAGE_FORMATS: Array<{ id: ImageFormat; label: string; detail: string }> = [
  { id: "16:9", label: "16:9 · Hero", detail: "wide horizontal 16:9 composition" },
  { id: "4:5", label: "4:5 · Post", detail: "vertical 4:5 portrait composition" },
  { id: "1:1", label: "1:1 · Quadrado", detail: "square 1:1 composition" },
  { id: "9:16", label: "9:16 · Stories", detail: "tall vertical 9:16 composition for stories and reels" },
];

export const VIDEO_SCENES: Array<{ id: string; label: string; detail: string; action: string }> = [
  {
    id: "hero",
    label: "Hero cinematográfico",
    detail: "Abertura do site",
    action:
      "cinematic opening shot for a website hero: the business revealed in its best light, people naturally working and smiling in the background, the final frame settling into a clean composition with calm negative space on the left for the headline text",
  },
  {
    id: "tour",
    label: "Tour pelo ambiente",
    detail: "Mostra o espaço todo",
    action:
      "smooth guided tour through the business space, gliding past the entrance, the main area and the details customers love, real customers being served naturally along the way, ending on the most beautiful corner of the place",
  },
  {
    id: "produto",
    label: "Produto em movimento",
    detail: "O produto como estrela",
    action:
      "the signature product in appetizing motion, steam, shine and texture in close-up, hands presenting it to the camera with pride, slow-motion feel on the most delicious moment, ending on a perfect hero shot of the product",
  },
  {
    id: "antes-depois",
    label: "Antes/depois",
    detail: "Transformação",
    action:
      "transformation sequence: begins with the plain, dull starting point, then a smooth seamless transition reveals the finished, vibrant result in the same framing, the contrast between before and after unmistakable, ending holding proudly on the after",
  },
];

export const VIDEO_CAMERAS: Array<{ id: string; label: string; detail: string }> = [
  {
    id: "dolly-in",
    label: "Dolly-in",
    detail: "slow dolly-in push toward the subject, starting wide and ending in an intimate close framing, perfectly smooth and stable",
  },
  {
    id: "orbita",
    label: "Órbita",
    detail: "smooth orbital arc moving around the subject, keeping it centered while the background parallaxes beautifully behind it",
  },
  {
    id: "drone",
    label: "Drone",
    detail: "aerial drone shot descending gracefully toward the entrance of the business, revealing the street, the facade and the neighborhood context",
  },
  {
    id: "panoramica",
    label: "Panorâmica",
    detail: "slow horizontal panoramic pan revealing the full width of the space from one side to the other, steady and elegant",
  },
];

/** Cena característica de cada nicho, em inglês, para imagem e vídeo. */
const NICHE_SCENES: Record<string, string> = {
  farmacia:
    "a modern Brazilian neighborhood pharmacy, bright organized shelves with health and beauty products, a friendly pharmacist in a white coat helping a customer at a clean counter",
  academia:
    "a modern Brazilian gym with rows of new strength machines and free weights, determined people training with good form, a motivating coach encouraging a student",
  hamburgueria:
    "an artisanal burger joint, a towering smash burger with melted cheese dripping on a wooden board, fries and a milkshake beside it, warm industrial decor",
  restaurante:
    "an elegant Brazilian restaurant dining room, beautifully plated signature dishes on a set table, warm ambient lighting and happy diners in the background",
  pizzaria:
    "a cozy Brazilian pizzeria, a wood-fired pizza with bubbling mozzarella being lifted with a long cheese pull, rustic oven glowing behind",
  acaiteria:
    "a Brazilian açaí shop, a generous bowl of deep purple açaí topped with banana, strawberries and granola, fresh tropical fruits around",
  "salao-de-beleza":
    "an elegant Brazilian beauty salon, a stylist finishing a client's glossy hair in front of a large mirror with warm vanity lights",
  barbearia:
    "a classic Brazilian barbershop, a barber giving a precise fade haircut, leather chairs, wood and matte black decor, tools neatly arranged",
  estetica:
    "a serene Brazilian aesthetics clinic, a professional performing a facial treatment in a calm spa-like room with soft light and plants",
  odontologia:
    "a modern Brazilian dental clinic, a dentist in scrubs smiling with a patient in a bright treatment room with a modern dental chair",
  clinica:
    "a clean modern Brazilian medical clinic reception and consultation room, a doctor talking warmly with a patient, calm trustworthy atmosphere",
  pilates:
    "a bright Brazilian pilates studio with reformer machines in a row, an instructor guiding a student through a controlled movement, plants and natural light",
  "pet-shop":
    "a cheerful Brazilian pet shop, a groomer bathing a happy small dog with foam, shelves of pet food and toys, another dog waiting with its owner",
  otica:
    "an elegant Brazilian optical store, a wall display of stylish eyeglass frames, a consultant helping a customer try on new glasses in a mirror",
  cafeteria:
    "a cozy Brazilian coffee shop, a barista pouring latte art into a ceramic cup, croissants in a glass display, warm wood and plants",
  padaria:
    "a Brazilian bakery in the morning, golden pão de queijo and fresh breads coming out of the oven, a display counter full of cakes and pastries",
  imobiliaria:
    "a beautiful modern Brazilian home exterior at golden hour with a manicured garden, warm light in the windows, inviting architecture",
  advocacia:
    "a sophisticated Brazilian law office, dark wood shelves with law books, a lawyer in a suit reviewing documents at a large desk, serious and trustworthy",
  oficina:
    "a clean professional Brazilian auto repair shop, a mechanic in uniform inspecting a car on a lift, organized tools and bright workshop light",
  "loja-de-roupas":
    "a stylish Brazilian clothing store, racks of colorful new collection pieces, a customer trying on an outfit in front of a full-length mirror",
  "energia-solar":
    "solar panels installed on the roof of a Brazilian house under a blue sky, a technician in a helmet finishing the installation, sun shining",
  marcenaria:
    "a Brazilian woodworking workshop, a craftsman sanding a beautiful custom wooden table, warm wood tones, tools and sawdust in shafts of light",
};

function nicheScene(nicheId: string | null, customNiche: string): string {
  if (nicheId && NICHE_SCENES[nicheId]) return NICHE_SCENES[nicheId];
  const custom = customNiche.trim();
  if (custom) return `a Brazilian local business in the ${custom} niche, shown at its best`;
  return "a Brazilian local business shown at its best";
}

export function creationNicheLabel(
  nicheId: string | null,
  customNiche: string,
  labelById: (id: string) => string | null,
): string {
  if (nicheId && nicheId !== "outro") return labelById(nicheId) ?? nicheId;
  return customNiche.trim();
}

/**
 * Trecho acrescentado ao prompt quando "Remover fundo" está ligado:
 * fundo sólido e limpo facilita o recorte e o resultado vira PNG
 * transparente pronto para o site.
 */
export const REMOVE_BG_SUFFIX =
  "Isolated on a plain solid white background, the full subject visible and centered with margin around it, clean studio product photography, sharp edges, nothing else in the frame.";

/**
 * Prompt de imagem profissional. O texto livre da pessoa (pt-BR) é a
 * descrição principal e entra como foi escrito; nicho (opcional),
 * tipo, estilo e formato completam em inglês, que os modelos
 * entendem melhor. Escrever só no campo livre já basta para gerar.
 */
export function buildImagePrompt(form: CreationFormState): string {
  const type = IMAGE_TYPES.find((item) => item.id === form.imageType) ?? IMAGE_TYPES[0];
  const style = IMAGE_STYLES.find((item) => item.id === form.imageStyle) ?? IMAGE_STYLES[0];
  const format = IMAGE_FORMATS.find((item) => item.id === form.imageFormat) ?? IMAGE_FORMATS[0];
  if (!type || !style || !format) return "";
  const freeText = form.imageFreeText.trim();
  const parts: string[] = [];
  if (freeText) {
    parts.push(
      `Main subject, exactly as the business owner described it: ${freeText}${/[.!?]$/.test(freeText) ? "" : "."}`,
    );
  }
  if (form.nicheId) {
    parts.push(
      freeText
        ? `Setting: ${nicheScene(form.nicheId, form.customNiche)}.`
        : `Photograph of ${nicheScene(form.nicheId, form.customNiche)}.`,
    );
  } else if (!freeText) {
    parts.push("Photograph of a Brazilian local business shown at its best.");
  }
  parts.push(`${capitalize(type.framing)}.`);
  parts.push(`${capitalize(style.detail)}.`);
  parts.push(
    `${capitalize(format.detail)}, high resolution, professional advertising quality.`,
  );
  parts.push(
    "Real people, real environment, natural skin and hands. No text, no words, no letters, no numbers, no logo, no watermark, no signage with readable writing.",
  );
  if (form.removeBackground) parts.push(REMOVE_BG_SUFFIX);
  return parts.join(" ");
}

/** Prompt de vídeo profissional, em inglês, para colar no Flow/Veo. */
export function buildVideoPrompt(form: CreationFormState): string {
  const scene = VIDEO_SCENES.find((item) => item.id === form.videoScene) ?? VIDEO_SCENES[0];
  const camera = VIDEO_CAMERAS.find((item) => item.id === form.videoCamera) ?? VIDEO_CAMERAS[0];
  if (!scene || !camera) return "";
  const formatLine =
    form.videoFormat === "9:16"
      ? "8 seconds, vertical 9:16 video for reels and stories"
      : "8 seconds, horizontal 16:9 video for a website hero";
  const parts = [
    `${capitalize(scene.action)} — ${nicheScene(form.nicheId, form.customNiche)}.`,
    `Camera: ${camera.detail}.`,
    "Photorealistic cinematic video, natural daylight mixed with warm interior light, rich colors, shallow depth of field, smooth stable motion with no shake, professional commercial quality for a local business.",
  ];
  const description = form.videoDescription.trim();
  if (description) {
    parts.push(`Specific details from the business owner: ${description}`);
  }
  parts.push(`${capitalize(formatLine)}.`);
  parts.push(
    "No text, no subtitles, no logo, no watermark. Negative prompt: distorted faces, extra fingers, warped hands, unreadable signage, flickering, morphing objects, cartoon look.",
  );
  return parts.join(" ");
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
