/**
 * Tolerant parser for spoken prospecting commands, e.g.
 * "farmácia em Campinas", "farmácia Campinas",
 * "quero farmácia na cidade de Campinas",
 * "nicho farmácia, cidade Campinas", "academia em Franca São Paulo".
 * Accents and pauses (punctuation) don't matter. Returns whichever of
 * segment/city it could understand so the panel can ask only for the
 * missing part instead of failing silently.
 */

export interface VoiceCommand {
  segment: string | null;
  city: string | null;
}

export type VoiceExpect = "both" | "segment" | "city";

/** Spoken niche (accent-free, lowercase) -> display/search term. */
const NICHE_ALIASES: Record<string, string> = {
  farmacia: "Farmácia",
  drogaria: "Drogaria",
  academia: "Academia",
  odontologia: "Odontologia",
  dentista: "Odontologia",
  odonto: "Odontologia",
  hamburgueria: "Hamburgueria",
  "salao de beleza": "Salão de beleza",
  salao: "Salão de beleza",
  "pet shop": "Pet shop",
  petshop: "Pet shop",
  barbearia: "Barbearia",
  otica: "Ótica",
  clinica: "Clínica",
  restaurante: "Restaurante",
  pizzaria: "Pizzaria",
  padaria: "Padaria",
  mercado: "Mercado",
  supermercado: "Supermercado",
  oficina: "Oficina",
  imobiliaria: "Imobiliária",
  escola: "Escola",
  hotel: "Hotel",
  pousada: "Pousada",
  manicure: "Manicure",
  estetica: "Estética",
  veterinaria: "Veterinária",
  autoescola: "Autoescola",
  papelaria: "Papelaria",
  livraria: "Livraria",
  floricultura: "Floricultura",
  sorveteria: "Sorveteria",
  lanchonete: "Lanchonete",
  bar: "Bar",
  loja: "Loja",
};

const STATE_UF: Record<string, string> = {
  acre: "AC",
  alagoas: "AL",
  amapa: "AP",
  amazonas: "AM",
  bahia: "BA",
  ceara: "CE",
  "distrito federal": "DF",
  "espirito santo": "ES",
  goias: "GO",
  maranhao: "MA",
  "mato grosso": "MT",
  "mato grosso do sul": "MS",
  "minas gerais": "MG",
  para: "PA",
  paraiba: "PB",
  parana: "PR",
  pernambuco: "PE",
  piaui: "PI",
  "rio de janeiro": "RJ",
  "rio grande do norte": "RN",
  "rio grande do sul": "RS",
  rondonia: "RO",
  roraima: "RR",
  "santa catarina": "SC",
  "sao paulo": "SP",
  sergipe: "SE",
  tocantins: "TO",
};

const UF_CODES = new Set(Object.values(STATE_UF));

const LEADING_FILLERS = [
  "por favor",
  "quero",
  "queria",
  "procura",
  "procurar",
  "busca",
  "buscar",
  "captura",
  "capturar",
  "prospecta",
  "prospectar",
  "acha",
  "achar",
  "encontra",
  "encontrar",
  "traz",
  "me",
  "chris",
  "oi",
  "entao",
  "tipo",
  "negocios de",
  "empresas de",
];

function stripAccents(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/** Lowercase, accent-free, punctuation-free form used only for matching. */
function normalize(text: string): string {
  return stripAccents(text.toLowerCase())
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Same token count as normalize(), but keeps the spoken accents/casing. */
function spokenTokens(text: string): string[] {
  return text
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function titleCaseCity(city: string): string {
  const small = new Set(["de", "da", "do", "das", "dos", "e"]);
  return city
    .split(/\s+/)
    .map((word, i) =>
      i > 0 && small.has(word.toLowerCase())
        ? word.toLowerCase()
        : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(" ");
}

function cleanSegment(raw: string): string | null {
  const norm = normalize(raw)
    .replace(/^(o|a|os|as|um|uma)\s+/, "")
    .replace(/\s+(em|na|no)$/, "")
    .trim();
  if (!norm) return null;
  const alias = NICHE_ALIASES[norm];
  if (alias) return alias;
  const spoken = raw.trim().replace(/\s+(em|na|no)$/i, "");
  return spoken.charAt(0).toUpperCase() + spoken.slice(1);
}

function cleanCity(raw: string): string | null {
  let norm = normalize(raw)
    .replace(/^(em|na|no)\s+/, "")
    .replace(/^cidade\s+(de\s+)?/, "")
    .replace(/\s+por favor$/, "")
    .trim();
  if (!norm) return null;
  // "Franca São Paulo" / "Campinas, São Paulo" -> "Franca/SP"
  for (const [state, uf] of Object.entries(STATE_UF)) {
    if (norm.endsWith(` ${state}`) && norm.length > state.length + 1) {
      const name = norm.slice(0, -(state.length + 1)).trim();
      return `${titleCaseCity(name)}/${uf}`;
    }
  }
  // "Campinas SP" -> "Campinas/SP"
  const ufMatch = norm.match(/^(.*?)\s+([a-z]{2})$/);
  if (ufMatch?.[1] && ufMatch[2] && UF_CODES.has(ufMatch[2].toUpperCase())) {
    return `${titleCaseCity(ufMatch[1])}/${ufMatch[2].toUpperCase()}`;
  }
  const spoken = raw
    .trim()
    .replace(/^(em|na|no)\s+/i, "")
    .replace(/^cidade\s+(de\s+)?/i, "")
    .replace(/\s+por favor$/i, "");
  return titleCaseCity(spoken);
}

/** Known niche at the start (longest match) plus the remaining words. */
function nichePrefix(norm: string): { segment: string; rest: string } | null {
  const names = Object.keys(NICHE_ALIASES).sort((a, b) => b.length - a.length);
  for (const name of names) {
    if (norm === name) return { segment: NICHE_ALIASES[name] ?? name, rest: "" };
    if (norm.startsWith(`${name} `)) {
      return { segment: NICHE_ALIASES[name] ?? name, rest: norm.slice(name.length + 1).trim() };
    }
  }
  return null;
}

/** Known niche at the end, with the city spoken before it. */
function nicheSuffix(norm: string): { segment: string; rest: string } | null {
  const names = Object.keys(NICHE_ALIASES).sort((a, b) => b.length - a.length);
  for (const name of names) {
    if (norm.endsWith(` ${name}`) && norm.length > name.length + 1) {
      return {
        segment: NICHE_ALIASES[name] ?? name,
        rest: norm.slice(0, -(name.length + 1)).trim(),
      };
    }
  }
  return null;
}

export function parseVoiceCommand(transcript: string, expect: VoiceExpect = "both"): VoiceCommand {
  const spoken = spokenTokens(transcript);
  let norm = normalize(transcript);
  if (!norm) return { segment: null, city: null };

  // Drop leading fillers ("quero", "procura", "por favor"...) word by word,
  // keeping the spoken tokens aligned for display.
  let dropped = 0;
  let changed = true;
  while (changed) {
    changed = false;
    for (const filler of LEADING_FILLERS) {
      if (norm === filler || norm.startsWith(`${filler} `)) {
        const count = filler.split(" ").length;
        dropped += count;
        norm = norm.slice(filler.length).trim();
        changed = true;
        break;
      }
    }
  }
  const words = spoken.slice(dropped);
  const spokenSlice = (from: number, to?: number) => words.slice(from, to).join(" ");
  const normWords = norm.split(" ").filter(Boolean);

  // Follow-up answers: the whole phrase is the missing piece.
  if (expect === "city") {
    const both = parseVoiceCommand(transcript, "both");
    if (both.segment && both.city) return both;
    return { segment: null, city: cleanCity(spokenSlice(0)) };
  }
  if (expect === "segment") {
    const both = parseVoiceCommand(transcript, "both");
    if (both.segment && both.city) return both;
    return { segment: cleanSegment(spokenSlice(0)), city: null };
  }

  // "nicho farmácia, cidade Campinas" / "segmento academia cidade Franca"
  let m = norm.match(/^(?:nicho|segmento)\s+(.+?)\s+cidade\s+(?:de\s+)?(.+)$/);
  if (m?.[1] && m[2]) {
    return { segment: cleanSegment(m[1]), city: cleanCity(m[2]) };
  }

  // "farmácia na cidade de Campinas" / "farmácia cidade de Campinas"
  m = norm.match(/^(.+?)\s+(?:na\s+)?cidade\s+(?:de\s+)?(.+)$/);
  if (m?.[1] && m[2] && !/^(na|em|no)$/.test(m[1])) {
    return { segment: cleanSegment(m[1]), city: cleanCity(m[2]) };
  }
  // Only the city: "na cidade de Campinas" / "cidade Campinas" / "em Campinas"
  m = norm.match(/^(?:na\s+)?cidade\s+(?:de\s+)?(.+)$/) ?? norm.match(/^em\s+(.+)$/);
  if (m?.[1]) return { segment: null, city: cleanCity(m[1]) };

  // "farmácia em Campinas" (first "em" separates; city may contain "de" etc.)
  const emIndex = normWords.indexOf("em");
  if (emIndex > 0 && emIndex < normWords.length - 1) {
    return {
      segment: cleanSegment(spokenSlice(0, emIndex)),
      city: cleanCity(spokenSlice(emIndex + 1)),
    };
  }

  // "farmácia Campinas" — known niche first, the rest is the city.
  const prefix = nichePrefix(norm);
  if (prefix) {
    if (!prefix.rest) return { segment: prefix.segment, city: null };
    return { segment: prefix.segment, city: cleanCity(prefix.rest) };
  }

  // "Campinas farmácia" — city first, known niche last.
  const suffix = nicheSuffix(norm);
  if (suffix && suffix.rest) {
    return { segment: suffix.segment, city: cleanCity(suffix.rest) };
  }

  // Unknown phrase: treat it as the niche and let the panel ask the city.
  return { segment: cleanSegment(spokenSlice(0)), city: null };
}

/** Pick the recognition alternative that yields the most complete command. */
export function bestVoiceCommand(
  alternatives: string[],
  expect: VoiceExpect = "both",
): { transcript: string; command: VoiceCommand } {
  let best: { transcript: string; command: VoiceCommand; score: number } | null = null;
  for (const transcript of alternatives) {
    const command = parseVoiceCommand(transcript, expect);
    const score = (command.segment ? 1 : 0) + (command.city ? 1 : 0);
    if (!best || score > best.score) best = { transcript, command, score };
  }
  return best ?? { transcript: "", command: { segment: null, city: null } };
}
