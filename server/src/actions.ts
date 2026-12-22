import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, desc, eq, sql } from "drizzle-orm";
import * as schema from "./schema";

const SOCIAL_HOSTS = [
  "instagram.com",
  "facebook.com",
  "linktr.ee",
  "wa.me",
  "api.whatsapp.com",
  "beacons.ai",
  "linkin.bio",
  "tiktok.com",
];

type SiteType = "sem_site" | "rede_social" | "site_proprio";
type PhoneType = "celular" | "fixo" | "desconhecido";
type Source = "osm" | "google";

const USER_AGENT =
  "ProspectaChris/1.0 (painel pessoal de prospeccao de negocios locais; OpenStreetMap)";

function classifySite(uri: string | null | undefined): SiteType {
  if (!uri) return "sem_site";
  try {
    const host = new URL(uri).hostname.replace(/^www\./, "").toLowerCase();
    if (SOCIAL_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
      return "rede_social";
    }
    return "site_proprio";
  } catch {
    return "site_proprio";
  }
}

/** Digits with country code 55 when recognizable; null when no phone. */
function phoneDigits(
  national: string | null | undefined,
  international: string | null | undefined,
): string | null {
  const intl = (international ?? "").replace(/\D/g, "");
  if (intl.length >= 12) return intl;
  const nat = (national ?? "").replace(/\D/g, "");
  if (nat.length === 10 || nat.length === 11) return `55${nat}`;
  if (nat.length > 0) return nat;
  return intl.length > 0 ? intl : null;
}

function classifyPhone(digits: string | null): PhoneType {
  if (!digits) return "desconhecido";
  const local = digits.startsWith("55") ? digits.slice(2) : digits;
  if (local.length === 11 && local[2] === "9") return "celular";
  if (local.length === 10) return "fixo";
  return "desconhecido";
}

function formatPhoneNational(digits: string | null, raw: string | null): string | null {
  if (digits?.startsWith("55")) {
    const local = digits.slice(2);
    if (local.length === 11) {
      return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
    }
    if (local.length === 10) {
      return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
    }
  }
  return raw;
}

function scoreLead(input: {
  siteType: SiteType;
  phoneType: PhoneType;
  rating: number | null;
  ratingCount: number | null;
}): number {
  let score = 0;
  if (input.siteType === "sem_site") score += 40;
  else if (input.siteType === "rede_social") score += 30;
  if (input.phoneType === "celular") score += 25;
  else if (input.phoneType === "fixo") score += 5;
  const count = input.ratingCount ?? 0;
  if (count === 0) score += 10;
  else if (count < 30) score += 15;
  if ((input.rating ?? 0) >= 4.5) score += 10;
  return score;
}

const leadSchema = z.object({
  id: z.number(),
  placeId: z.string(),
  name: z.string(),
  address: z.string().nullable(),
  phoneNational: z.string().nullable(),
  phoneDigits: z.string().nullable(),
  phoneType: z.enum(["celular", "fixo", "desconhecido"]),
  websiteUri: z.string().nullable(),
  siteType: z.enum(["sem_site", "rede_social", "site_proprio"]),
  rating: z.number().nullable(),
  ratingCount: z.number().nullable(),
  mapsUri: z.string().nullable(),
  segment: z.string().nullable(),
  city: z.string().nullable(),
  openingHours: z.string().nullable(),
  instagramUri: z.string().nullable(),
  score: z.number(),
  approached: z.boolean(),
  collectedAt: z.string(),
});

type LeadRow = typeof schema.leads.$inferSelect;

function toLead(row: LeadRow): z.infer<typeof leadSchema> {
  return {
    id: row.id,
    placeId: row.placeId,
    name: row.name,
    address: row.address,
    phoneNational: row.phoneNational,
    phoneDigits: row.phoneDigits,
    phoneType: row.phoneType,
    websiteUri: row.websiteUri,
    siteType: row.siteType,
    rating: row.rating,
    ratingCount: row.ratingCount,
    mapsUri: row.mapsUri,
    segment: row.segment,
    city: row.city,
    openingHours: row.openingHours,
    instagramUri: row.instagramUri,
    score: row.score,
    approached: row.approached === 1,
    collectedAt: row.collectedAt.toISOString(),
  };
}

const stateResponse = z.object({
  leads: z.array(leadSchema),
  totalLeads: z.number(),
  approachedCount: z.number(),
  noSiteCount: z.number(),
});

async function loadState(ctx: Ctx): Promise<z.infer<typeof stateResponse>> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.leads)
    .orderBy(desc(schema.leads.score), desc(schema.leads.collectedAt))
    .limit(500);
  // Approached leads sink below unapproached; inside each group,
  // leads with a mobile number come first, then score order.
  const sorted = [...rows].sort((a, b) => {
    if (a.approached !== b.approached) return a.approached - b.approached;
    const mobileRank = (row: LeadRow) => (row.phoneType === "celular" ? 0 : 1);
    if (mobileRank(a) !== mobileRank(b)) return mobileRank(a) - mobileRank(b);
    return b.score - a.score;
  });
  return {
    leads: sorted.map(toLead),
    totalLeads: rows.length,
    approachedCount: rows.filter((r) => r.approached === 1).length,
    noSiteCount: rows.filter((r) => r.siteType !== "site_proprio").length,
  };
}

const savedPromptSchema = z.object({
  id: z.number(),
  title: z.string(),
  niche: z.string(),
  companyName: z.string().nullable(),
  category: z.enum(["Sites", "Imagens", "Vídeos"]),
  body: z.string(),
  createdAt: z.string(),
});

type SavedPromptRow = typeof schema.savedPrompts.$inferSelect;

function toSavedPrompt(row: SavedPromptRow): z.infer<typeof savedPromptSchema> {
  return {
    id: row.id,
    title: row.title,
    niche: row.niche,
    companyName: row.companyName,
    category: row.category,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
  };
}

/** One normalized business, whichever source it came from. */
interface NormalizedLead {
  placeId: string;
  name: string;
  address: string | null;
  phoneRaw: string | null;
  phoneDigits: string | null;
  websiteUri: string | null;
  rating: number | null;
  ratingCount: number | null;
  mapsUri: string | null;
  openingHours: string | null;
  instagramUri: string | null;
  latitude: number | null;
  longitude: number | null;
}

/**
 * Persists the leads of the current capture, deduping by place id and by
 * phone within the batch. Callers wipe the previous capture first (page
 * open/reload, or a successful new capture replacing the list), so old
 * leads never block a fresh capture through dedupe.
 */
async function saveLeads(
  ctx: Ctx,
  incoming: NormalizedLead[],
  segment: string,
  city: string,
  source: Source,
): Promise<{ kept: number; newLeads: number; noSite: number; withMobile: number }> {
  const db = ctx.db<typeof schema>();
  const existing = await db.select().from(schema.leads);
  const byPlaceId = new Map(existing.map((r) => [r.placeId, r]));
  const byPhone = new Map(
    existing.filter((r) => r.phoneDigits).map((r) => [r.phoneDigits as string, r]),
  );

  const now = new Date();
  let newLeads = 0;
  let noSite = 0;
  let withMobile = 0;
  let kept = 0;
  const seenPlace = new Set<string>();
  const seenPhone = new Set<string>();

  for (const lead of incoming) {
    if (seenPlace.has(lead.placeId)) continue;
    if (lead.phoneDigits && seenPhone.has(lead.phoneDigits)) continue;
    seenPlace.add(lead.placeId);
    if (lead.phoneDigits) seenPhone.add(lead.phoneDigits);
    kept += 1;

    const match =
      byPlaceId.get(lead.placeId) ??
      (lead.phoneDigits ? byPhone.get(lead.phoneDigits) : undefined);

    const websiteUri = lead.websiteUri ?? match?.websiteUri ?? null;
    const digits = lead.phoneDigits ?? match?.phoneDigits ?? null;
    const siteType = classifySite(websiteUri);
    const phoneType = classifyPhone(digits);
    const rating = lead.rating ?? match?.rating ?? null;
    const ratingCount = lead.ratingCount ?? match?.ratingCount ?? null;
    if (siteType !== "site_proprio") noSite += 1;
    if (phoneType === "celular") withMobile += 1;

    const values = {
      name: lead.name,
      address: lead.address ?? match?.address ?? null,
      phoneNational: formatPhoneNational(digits, lead.phoneRaw ?? match?.phoneNational ?? null),
      phoneDigits: digits,
      phoneType,
      websiteUri,
      siteType,
      rating,
      ratingCount,
      mapsUri: lead.mapsUri ?? match?.mapsUri ?? null,
      segment,
      city,
      source,
      openingHours: lead.openingHours ?? match?.openingHours ?? null,
      instagramUri: lead.instagramUri ?? match?.instagramUri ?? null,
      latitude: lead.latitude ?? match?.latitude ?? null,
      longitude: lead.longitude ?? match?.longitude ?? null,
      score: scoreLead({ siteType, phoneType, rating, ratingCount }),
      updatedAt: now,
    };

    if (match) {
      await db.update(schema.leads).set(values).where(eq(schema.leads.id, match.id));
      const merged = { ...match, ...values };
      byPlaceId.set(lead.placeId, merged);
      if (digits) byPhone.set(digits, merged);
    } else {
      const [inserted] = await db
        .insert(schema.leads)
        .values({ placeId: lead.placeId, ...values, collectedAt: now })
        .returning();
      if (inserted) {
        newLeads += 1;
        byPlaceId.set(lead.placeId, inserted);
        if (digits) byPhone.set(digits, inserted);
      }
    }
  }

  return { kept, newLeads, noSite, withMobile };
}

function normalizeSegment(segment: string): string {
  return segment
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

/**
 * Portuguese segment -> OpenStreetMap tag selectors. Each selector is a
 * list of [key, value] tag filters plus an optional name regex, rendered
 * as one Overpass `nwr[...](area.a)` clause.
 */
interface OsmSelector {
  tags: Array<[string, string]>;
  nameRegex?: string;
}

const SEGMENT_MAP: Array<{ keys: string[]; selectors: OsmSelector[] }> = [
  {
    keys: ["odontologia", "dentista", "odonto", "clinica odontologica", "ortodontia"],
    selectors: [
      { tags: [["amenity", "dentist"]] },
      { tags: [["healthcare", "dentist"]] },
    ],
  },
  {
    keys: ["farmacia", "drogaria", "farmacia de manipulacao", "manipulacao"],
    selectors: [{ tags: [["amenity", "pharmacy"]] }],
  },
  {
    keys: ["pilates"],
    selectors: [
      { tags: [["leisure", "fitness_centre"]], nameRegex: "pilates" },
      { tags: [["shop", "sports"]], nameRegex: "pilates" },
    ],
  },
  {
    keys: ["academia", "musculacao", "crossfit", "ginastica", "fitness"],
    selectors: [{ tags: [["leisure", "fitness_centre"]] }],
  },
  {
    keys: ["hamburgueria", "hamburguer", "burger", "lanchonete"],
    selectors: [
      { tags: [["amenity", "fast_food"], ["cuisine", "burger"]] },
      { tags: [["amenity", "restaurant"], ["cuisine", "burger"]] },
      { tags: [["amenity", "fast_food"]], nameRegex: "hamburg|burger" },
      { tags: [["amenity", "restaurant"]], nameRegex: "hamburg|burger" },
    ],
  },
  {
    keys: ["restaurante", "comida", "pizzaria", "pizza"],
    selectors: [{ tags: [["amenity", "restaurant"]] }],
  },
  {
    keys: ["barbearia", "barbeiro", "barber"],
    selectors: [
      { tags: [["shop", "hairdresser"]], nameRegex: "barb" },
      { tags: [["shop", "barber"]] },
    ],
  },
  {
    keys: ["salao de beleza", "salao", "cabeleireiro", "manicure", "beleza"],
    selectors: [
      { tags: [["shop", "hairdresser"]] },
      { tags: [["shop", "beauty"]] },
    ],
  },
  {
    keys: ["estetica", "clinica de estetica", "spa", "harmonizacao"],
    selectors: [
      { tags: [["shop", "beauty"]] },
      { tags: [["healthcare", "clinic"]], nameRegex: "est.t|spa|harmon" },
    ],
  },
  {
    keys: ["pet shop", "petshop", "pet", "veterinaria", "veterinario"],
    selectors: [
      { tags: [["shop", "pet"]] },
      { tags: [["amenity", "veterinary"]] },
    ],
  },
  {
    keys: ["otica", "oculos"],
    selectors: [{ tags: [["shop", "optician"]] }],
  },
  {
    keys: ["arquiteto", "arquitetura"],
    selectors: [{ tags: [["office", "architect"]] }],
  },
  {
    keys: ["advogado", "advocacia", "juridico"],
    selectors: [{ tags: [["office", "lawyer"]] }],
  },
  {
    keys: ["clinica", "clinica medica", "medico", "saude"],
    selectors: [
      { tags: [["healthcare", "clinic"]] },
      { tags: [["amenity", "clinic"]] },
    ],
  },
  {
    keys: ["acai", "sorveteria", "sorvete", "gelateria"],
    selectors: [
      { tags: [["amenity", "ice_cream"]] },
      { tags: [["shop", "ice_cream"]] },
      { tags: [["amenity", "cafe"]], nameRegex: "a[çc]a[íi]" },
      { tags: [["amenity", "fast_food"]], nameRegex: "a[çc]a[íi]" },
    ],
  },
  {
    keys: ["cafeteria", "cafe", "coffee"],
    selectors: [{ tags: [["amenity", "cafe"]] }],
  },
  {
    keys: ["padaria", "panificadora", "confeitaria"],
    selectors: [{ tags: [["shop", "bakery"]] }],
  },
  {
    keys: ["oficina", "mecanica", "auto center", "autocenter"],
    selectors: [{ tags: [["shop", "car_repair"]] }],
  },
  {
    keys: ["imobiliaria", "imoveis", "corretor"],
    selectors: [{ tags: [["office", "estate_agent"]] }],
  },
];

function selectorsForSegment(segment: string): { selectors: OsmSelector[]; known: boolean } {
  const normalized = normalizeSegment(segment);
  for (const entry of SEGMENT_MAP) {
    if (entry.keys.some((k) => normalized === k || normalized.includes(k))) {
      return { selectors: entry.selectors, known: true };
    }
  }
  // Unknown segment: search businesses whose name contains the term.
  const escaped = segment.replace(/[.*+?^${}()|[\]\\"]/g, "\\$&").trim();
  return { selectors: [{ tags: [], nameRegex: escaped }], known: false };
}

const UF_CODES = new Set([
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS",
  "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC",
  "SP", "SE", "TO",
]);

/** Splits "Guarulhos/SP", "Guarulhos, SP", "Guarulhos - SP" into name + UF. */
function parseCity(input: string): { name: string; uf: string | null } {
  const trimmed = input.trim().replace(/\s+/g, " ");
  const match = trimmed.match(/^(.*?)[\s,/|-]+([A-Za-z]{2})$/);
  if (match?.[1] && match[2] && UF_CODES.has(match[2].toUpperCase())) {
    return { name: match[1].trim(), uf: match[2].toUpperCase() };
  }
  return { name: trimmed, uf: null };
}

interface NominatimResult {
  osm_type?: string;
  osm_id?: number;
  display_name?: string;
  class?: string;
  type?: string;
  address?: Record<string, string>;
}

async function resolveCityArea(
  cityName: string,
  uf: string | null,
): Promise<{ areaId: number; displayName: string } | null> {
  const query = uf ? `${cityName}, ${uf}, Brasil` : `${cityName}, Brasil`;
  const url =
    "https://nominatim.openstreetmap.org/search?" +
    new URLSearchParams({
      q: query,
      format: "json",
      limit: "5",
      addressdetails: "1",
      countrycodes: "br",
    }).toString();
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, "Accept-Language": "pt-BR" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`nominatim ${res.status}`);
  const results = (await res.json()) as NominatimResult[];
  const relations = results.filter(
    (r) => r.osm_type === "relation" && typeof r.osm_id === "number",
  );
  const byUf = uf
    ? relations.filter((r) =>
        Object.values(r.address ?? {}).some((v) => v === `BR-${uf}`),
      )
    : relations;
  const chosen = (byUf.length > 0 ? byUf : relations)[0];
  if (!chosen?.osm_id) return null;
  // Guard against a misspelled city resolving to the whole state (or a
  // different place): the first part of the display name must be the
  // city that was asked for, otherwise report "not found" instead of
  // collecting an entire state and timing out.
  const normalizePlace = (value: string) =>
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
  const displayFirst = normalizePlace(
    (chosen.display_name ?? "").split(",")[0] ?? "",
  );
  if (displayFirst && displayFirst !== normalizePlace(cityName)) return null;
  return {
    areaId: 3_600_000_000 + chosen.osm_id,
    displayName: chosen.display_name ?? cityName,
  };
}

interface OsmElement {
  type?: string;
  id?: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
}

async function fetchOverpass(query: string): Promise<OsmElement[]> {
  // The public Overpass server answers 502 instantly when its queue is
  // full and asks clients to retry with backoff; a slow timeout, on the
  // other hand, is not retried so the panel never hangs for minutes.
  const waitsMs = [0, 4_000, 9_000, 15_000];
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < waitsMs.length; attempt += 1) {
    const wait = waitsMs[attempt] ?? 0;
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    const startedAt = Date.now();
    try {
      const res = await fetch("https://overpass-api.de/api/interpreter", {
        method: "POST",
        headers: {
          "User-Agent": USER_AGENT,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ data: query }).toString(),
        signal: AbortSignal.timeout(55_000),
      });
      if (res.ok) {
        const data = (await res.json()) as { elements?: OsmElement[] };
        return data.elements ?? [];
      }
      lastError = new Error(`overpass ${res.status}`);
      if (![429, 502, 503, 504].includes(res.status)) break;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error("overpass network");
      if (Date.now() - startedAt > 20_000) break;
    }
  }
  throw lastError ?? new Error("overpass");
}

function ensureUrl(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  // A bare "@handle" in the website field is an Instagram profile.
  if (/^@[\w.]+$/.test(value)) return `https://instagram.com/${value.slice(1)}`;
  return `https://${value.replace(/^\/+/, "")}`;
}

function instagramUrl(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  const handle = value.replace(/^@/, "").replace(/^instagram\.com\//i, "");
  if (!handle || handle.includes(" ")) return null;
  return `https://instagram.com/${handle}`;
}

function osmToLead(element: OsmElement): NormalizedLead | null {
  const tags = element.tags ?? {};
  const name = (tags.name ?? tags.brand ?? tags.operator)?.trim();
  if (!name || typeof element.id !== "number" || !element.type) return null;

  // Phone: prefer a mobile when several numbers are listed.
  const phoneCandidates = [
    tags.phone,
    tags["contact:phone"],
    tags.mobile,
    tags["contact:mobile"],
    tags["contact:whatsapp"],
    tags.whatsapp,
  ]
    .filter((v): v is string => Boolean(v))
    .flatMap((v) => v.split(/[;,]/).map((part) => part.trim()).filter(Boolean));
  let phoneRaw: string | null = null;
  let digits: string | null = null;
  for (const candidate of phoneCandidates) {
    const candidateDigits = phoneDigits(candidate, candidate);
    if (!digits) {
      phoneRaw = candidate;
      digits = candidateDigits;
    }
    if (classifyPhone(candidateDigits) === "celular") {
      phoneRaw = candidate;
      digits = candidateDigits;
      break;
    }
  }

  const instagram = instagramUrl(tags["contact:instagram"] ?? tags.instagram);
  const facebook = ensureUrl(tags["contact:facebook"] ?? tags.facebook);
  const website =
    ensureUrl(tags.website ?? tags["contact:website"] ?? tags.url) ??
    instagram ??
    facebook;

  const street = tags["addr:street"];
  const addressParts = [
    street
      ? `${street}${tags["addr:housenumber"] ? `, ${tags["addr:housenumber"]}` : ""}`
      : null,
    tags["addr:suburb"] ?? tags["addr:neighbourhood"],
    tags["addr:city"],
    tags["addr:postcode"],
  ].filter((part): part is string => Boolean(part));

  const latitude = element.lat ?? element.center?.lat ?? null;
  const longitude = element.lon ?? element.center?.lon ?? null;
  const mapsUri =
    latitude != null && longitude != null
      ? `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`
      : `https://www.openstreetmap.org/${element.type}/${element.id}`;

  return {
    placeId: `osm:${element.type}/${element.id}`,
    name,
    address: addressParts.length > 0 ? addressParts.join(" - ") : null,
    phoneRaw,
    phoneDigits: digits,
    websiteUri: website,
    rating: null,
    ratingCount: null,
    mapsUri,
    openingHours: tags.opening_hours ?? null,
    instagramUri: instagram,
    latitude,
    longitude,
  };
}

const collectResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  warning: z.string().nullable(),
  found: z.number(),
  newLeads: z.number(),
  noSite: z.number(),
  withMobile: z.number(),
  state: stateResponse,
});

type CollectResult = z.infer<typeof collectResponse>;

async function collectFromOsm(
  ctx: Ctx,
  segment: string,
  cityInput: string,
  limit: number,
): Promise<CollectResult> {
  const fail = async (error: string): Promise<CollectResult> => ({
    ok: false,
    error,
    warning: null,
    found: 0,
    newLeads: 0,
    noSite: 0,
    withMobile: 0,
    state: await loadState(ctx),
  });

  const { name: cityName, uf } = parseCity(cityInput);
  let area: { areaId: number; displayName: string } | null;
  try {
    area = await resolveCityArea(cityName, uf);
  } catch {
    return fail(
      "Não consegui localizar a cidade agora (rede). Confira a conexão e tente de novo — os leads da tela continuam aqui.",
    );
  }
  if (!area) {
    return fail(
      `Não encontrei “${cityInput}”. Confira o nome da cidade e, se houver cidade com o mesmo nome em outro estado, informe a UF — por exemplo, “${cityName}/SP”.`,
    );
  }

  const { selectors, known } = selectorsForSegment(segment);
  const clauses = selectors
    .map((selector) => {
      const tagFilters = selector.tags
        .map(([key, value]) => `["${key}"="${value}"]`)
        .join("");
      const nameFilter = selector.nameRegex
        ? `["name"~"${selector.nameRegex}",i]`
        : "";
      return `nwr${tagFilters}${nameFilter}(area.a);`;
    })
    .join("");
  const fetchLimit = Math.min(500, Math.max(limit * 6, 200));
  const query = `[out:json][timeout:50];area(${area.areaId})->.a;(${clauses});out center tags ${fetchLimit};`;

  let elements: OsmElement[];
  try {
    elements = await fetchOverpass(query);
  } catch {
    return fail(
      "A coleta está ocupada agora e não respondeu. Espere um minuto e toque em Prospectar de novo — os leads da tela continuam aqui.",
    );
  }

  const normalized = elements
    .map(osmToLead)
    .filter((lead): lead is NormalizedLead => lead !== null);

  // Keep the strongest leads up to the chosen limit.
  const ranked = [...normalized].sort((a, b) => {
    const score = (lead: NormalizedLead) =>
      scoreLead({
        siteType: classifySite(lead.websiteUri),
        phoneType: classifyPhone(lead.phoneDigits),
        rating: null,
        ratingCount: null,
      });
    return score(b) - score(a);
  });
  const keptLeads = ranked.slice(0, limit);

  // A successful capture replaces whatever list was on screen: wipe the
  // old rows first so the new capture is never blocked by dedupe and
  // never mixes with the previous one. A failed capture (above) leaves
  // the current list untouched.
  const db = ctx.db<typeof schema>();
  await db.delete(schema.leads);
  const saved = await saveLeads(ctx, keptLeads, segment, cityInput, "osm");
  ctx.invalidateQueries();

  const warnings: string[] = [];
  if (!known) {
    warnings.push(
      `“${segment}” está fora dos segmentos mapeados, então busquei pelo nome do negócio — pode vir menos resultado.`,
    );
  }
  if (normalized.length > keptLeads.length) {
    warnings.push(
      `${normalized.length} negócios encontrados; mostrando os ${keptLeads.length} mais fortes pelo seu limite.`,
    );
  }
  if (normalized.length === 0) {
    warnings.push(
      `Nenhum negócio de ${segment} encontrado em ${cityName}. A cobertura varia por cidade — tente uma cidade maior ou outro segmento.`,
    );
  } else if (saved.withMobile === 0) {
    warnings.push(
      "Nenhum dos encontrados tem celular — mostrando todos mesmo assim.",
    );
  }

  return {
    ok: true,
    error: null,
    warning: warnings.length > 0 ? warnings.join(" ") : null,
    found: saved.kept,
    newLeads: saved.newLeads,
    noSite: saved.noSite,
    withMobile: saved.withMobile,
    state: await loadState(ctx),
  };
}

/* ------------------------------------------------------------------ */
/* Seção Criação: imagens para sites por fontes gratuitas SEM chave   */
/* nem cadastro (decisão do usuário: nenhuma chave no painel).        */
/* Cadeia automática (corrigida em 22/12/2026 depois que o usuário   */
/* gerou só 2 imagens e a terceira falhou):                           */
/* 1) GrexLabs keyless (POST /api/v1/images/generations): sem chave,  */
/*    sem cadastro, limite publicado de 100/dia por IP, formato       */
/*    respeitado, sem marquinha; lenta (testado: 14–45s por imagem,   */
/*    várias seguidas sem pausa manual).                              */
/* 2) Pollinations anônimo: formato respeitado, mas só ~1 imagem a    */
/*    cada 45s por IP (IP do servidor é compartilhado, estoura        */
/*    fácil) e com marquinha discreta — por isso virou reserva.       */
/* 3) OVHcloud AI Endpoints anônimo (Stable Diffusion XL, 2/min por   */
/*    IP): SÓ aceita 1024x1024 (testado: outros tamanhos voltam      */
/*    erro de validação — era o "422" do print); o painel recorta o   */
/*    quadrado para o formato escolhido no aparelho.                  */
/* Se uma fonte falhar, a próxima tenta sozinha na mesma tocada; só   */
/* conta no limite diário quando uma imagem de verdade é salva.       */
/* Nomes de provedor e códigos técnicos NUNCA vão para a tela.        */
/* ------------------------------------------------------------------ */

type ImageProvider = "grexlabs" | "pollinations" | "ovh";
type ImageFormat = "16:9" | "4:5" | "1:1" | "9:16";

const GALLERY_LIMIT = 60;
const DEFAULT_DAILY_LIMIT = 30;

const creationSchema = z.object({
  id: z.number(),
  provider: z.enum(["grexlabs", "pollinations", "ovh"]),
  niche: z.string(),
  imageType: z.string(),
  style: z.string(),
  format: z.string(),
  prompt: z.string(),
  imageUrl: z.string(),
  contentType: z.string(),
  transparent: z.boolean(),
  createdAt: z.string(),
});

const creationStateResponse = z.object({
  dailyLimit: z.number(),
  usedToday: z.number(),
  remainingToday: z.number(),
  creations: z.array(creationSchema),
});

type CreationState = z.infer<typeof creationStateResponse>;

/** Today in America/Sao_Paulo as "YYYY-MM-DD" (daily-limit day key). */
function todayKeySaoPaulo(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

type SettingsRow = typeof schema.settings.$inferSelect;

async function loadSettings(ctx: Ctx): Promise<SettingsRow> {
  const db = ctx.db<typeof schema>();
  const existing = await db
    .select()
    .from(schema.settings)
    .where(eq(schema.settings.id, 1))
    .limit(1);
  const row = existing[0];
  if (row) return row;
  const [inserted] = await db
    .insert(schema.settings)
    .values({ id: 1, dailyImageLimit: DEFAULT_DAILY_LIMIT, updatedAt: new Date() })
    .onConflictDoNothing()
    .returning();
  if (inserted) return inserted;
  const retry = await db
    .select()
    .from(schema.settings)
    .where(eq(schema.settings.id, 1))
    .limit(1);
  const found = retry[0];
  if (!found) throw new Error("Não consegui abrir as configurações do painel.");
  return found;
}

async function usedTodayCount(ctx: Ctx): Promise<number> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.imageUsage)
    .where(eq(schema.imageUsage.day, todayKeySaoPaulo()))
    .limit(1);
  return rows[0]?.count ?? 0;
}

async function toCreation(
  ctx: Ctx,
  row: typeof schema.creations.$inferSelect,
): Promise<z.infer<typeof creationSchema>> {
  return {
    id: row.id,
    provider: row.provider,
    niche: row.niche,
    imageType: row.imageType,
    style: row.style,
    format: row.format,
    prompt: row.prompt,
    imageUrl: await ctx.blobs.getUrl(row.blobKey),
    contentType: row.contentType,
    transparent: row.transparent === 1,
    createdAt: row.createdAt.toISOString(),
  };
}

async function loadCreationState(ctx: Ctx): Promise<CreationState> {
  const db = ctx.db<typeof schema>();
  const settings = await loadSettings(ctx);
  const used = await usedTodayCount(ctx);
  const dailyLimit = settings.dailyImageLimit || DEFAULT_DAILY_LIMIT;
  const rows = await db
    .select()
    .from(schema.creations)
    .orderBy(desc(schema.creations.createdAt), desc(schema.creations.id))
    .limit(GALLERY_LIMIT);
  return {
    dailyLimit,
    usedToday: used,
    remainingToday: Math.max(0, dailyLimit - used),
    creations: await Promise.all(rows.map((row) => toCreation(ctx, row))),
  };
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64.replace(/\s/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

interface GeneratedImageBytes {
  bytes: Uint8Array;
  contentType: string;
}

type ProviderResult =
  | { ok: true; image: GeneratedImageBytes }
  | { ok: false; rateLimited: boolean; detail: string };

const FORMAT_DIMENSIONS: Record<ImageFormat, { width: number; height: number }> = {
  "16:9": { width: 1024, height: 576 },
  "4:5": { width: 819, height: 1024 },
  "1:1": { width: 1024, height: 1024 },
  "9:16": { width: 576, height: 1024 },
};

/**
 * The OVH endpoint only accepts 1024x1024 today (verified live:
 * 1792x1024 returns "Only 1024x1024 size is currently supported" and
 * 1344x768 is not even a known size variant — that validation error
 * was the broken fallback in the user's screenshot). The client
 * center-crops the square to the chosen format after generation.
 */
const OVH_SIZE = "1024x1024";

async function downloadGeneratedImage(url: string): Promise<ProviderResult> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, rateLimited: false, detail: "url inválida" };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, rateLimited: false, detail: "url não https" };
  }
  try {
    const res = await fetch(parsed.toString(), {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(60_000),
    });
    const contentType = (res.headers.get("content-type") ?? "").split(";")[0] ?? "";
    if (!res.ok || !contentType.startsWith("image/")) {
      return { ok: false, rateLimited: res.status === 429, detail: `download ${res.status}` };
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length === 0 || bytes.length > 15 * 1024 * 1024) {
      return { ok: false, rateLimited: false, detail: "download tamanho inválido" };
    }
    return { ok: true, image: { bytes, contentType } };
  } catch {
    return { ok: false, rateLimited: false, detail: "download rede/timeout" };
  }
}

/**
 * GrexLabs free keyless image API — no key, no signup, no card.
 * Published limit: 100 images/day per IP (60/min, 20/10s). Aspect
 * ratio is honored (output is smaller than requested, e.g. 672x384
 * for 16:9), no watermark. Slow: 14–45s in live tests, but several
 * generations in a row work without any manual pause — exactly what
 * the previous primary source could not do.
 */
async function generateWithGrexLabs(
  prompt: string,
  format: ImageFormat,
): Promise<ProviderResult> {
  const { width, height } = FORMAT_DIMENSIONS[format];
  let res: Response;
  try {
    res = await fetch("https://www.grexlabs.in/api/v1/images/generations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": USER_AGENT,
      },
      body: JSON.stringify({
        prompt,
        n: 1,
        size: `${width}x${height}`,
      }),
      signal: AbortSignal.timeout(180_000),
    });
  } catch {
    return { ok: false, rateLimited: false, detail: "grexlabs rede/timeout" };
  }
  const data = (await res.json().catch(() => null)) as {
    data?: Array<{ b64_json?: string; url?: string }>;
  } | null;
  const item = data?.data?.[0];
  if (res.ok && item?.b64_json) {
    const bytes = base64ToBytes(item.b64_json);
    if (bytes.length > 0) {
      return { ok: true, image: { bytes, contentType: "image/png" } };
    }
  }
  if (res.ok && item?.url) {
    return downloadGeneratedImage(item.url);
  }
  return {
    ok: false,
    rateLimited: res.status === 429,
    detail: `grexlabs ${res.status}`,
  };
}

/**
 * Pollinations anonymous image generation — no key, no signup.
 * Anonymous traffic is served by the "sana" model (asking for flux
 * still returns sana), the requested aspect ratio is honored up to
 * 1024px on the long side, a small watermark sits in the corner, and
 * the practical pace is about one image every 45 seconds per network
 * (HTTP 402 FREE_LIMIT when exceeded).
 */
async function generateWithPollinations(
  prompt: string,
  format: ImageFormat,
): Promise<ProviderResult> {
  return generateWithPollinationsOnce(prompt, format, false);
}

async function generateWithPollinationsOnce(
  prompt: string,
  format: ImageFormat,
  isRetry: boolean,
): Promise<ProviderResult> {
  const { width, height } = FORMAT_DIMENSIONS[format];
  const seed = Math.floor(Math.random() * 1_000_000);
  const url =
    `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}` +
    `?width=${width}&height=${height}&seed=${seed}&model=sana&private=true`;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    return { ok: false, rateLimited: false, detail: "pollinations rede/timeout" };
  }
  const contentType = res.headers.get("content-type") ?? "";
  if (res.ok && contentType.startsWith("image/")) {
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length > 0) {
      return {
        ok: true,
        image: { bytes, contentType: contentType.split(";")[0] ?? "image/jpeg" },
      };
    }
    return { ok: false, rateLimited: false, detail: "pollinations imagem vazia" };
  }
  const body = await res.text().catch(() => "");
  const rateLimited =
    res.status === 402 || res.status === 429 || body.includes("FREE_LIMIT");
  // The free pace is ~1 image/45s per network and the message says
  // how long to wait: when it is short, wait and retry once instead
  // of failing the user's tap.
  const retryAfter = Number(body.match(/Retry after (\d+)s/)?.[1] ?? NaN);
  if (!isRetry && rateLimited && Number.isFinite(retryAfter) && retryAfter <= 25) {
    await new Promise((resolve) =>
      setTimeout(resolve, (retryAfter + 2) * 1000),
    );
    return generateWithPollinationsOnce(prompt, format, true);
  }
  return {
    ok: false,
    rateLimited,
    detail: `pollinations ${res.status}`,
  };
}

/**
 * OVHcloud AI Endpoints, anonymous Stable Diffusion XL — no account,
 * no key, OpenAI-compatible images endpoint, rate limit of about
 * 2 requests/minute per IP (HTTP 429 when exceeded). Automatic
 * fallback when the main free source fails or asks for a pause.
 */
async function generateWithOvh(
  prompt: string,
  _format: ImageFormat,
): Promise<ProviderResult> {
  // SDXL reads a limited token window; a very long prompt is trimmed
  // at a word boundary so the main subject (start of the prompt) is
  // never cut.
  const ovhPrompt =
    prompt.length > 1000 ? prompt.slice(0, 1000).replace(/\s+\S*$/, "") : prompt;
  let res: Response;
  try {
    res = await fetch(
      "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/images/generations",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": USER_AGENT,
        },
        body: JSON.stringify({
          model: "stable-diffusion-xl-base-v10",
          prompt: ovhPrompt,
          n: 1,
          size: OVH_SIZE,
          response_format: "b64_json",
        }),
        signal: AbortSignal.timeout(120_000),
      },
    );
  } catch {
    return { ok: false, rateLimited: false, detail: "ovh rede/timeout" };
  }
  if (res.status === 429) {
    return { ok: false, rateLimited: true, detail: "ovh 429" };
  }
  const data = (await res.json().catch(() => null)) as {
    data?: Array<{ b64_json?: string; url?: string }>;
  } | null;
  const item = data?.data?.[0];
  if (res.ok && item?.b64_json) {
    return {
      ok: true,
      image: { bytes: base64ToBytes(item.b64_json), contentType: "image/png" },
    };
  }
  if (res.ok && item?.url) {
    try {
      const imageRes = await fetch(item.url, {
        signal: AbortSignal.timeout(60_000),
      });
      const contentType = imageRes.headers.get("content-type") ?? "image/png";
      if (imageRes.ok && contentType.startsWith("image/")) {
        const bytes = new Uint8Array(await imageRes.arrayBuffer());
        if (bytes.length > 0) {
          return {
            ok: true,
            image: { bytes, contentType: contentType.split(";")[0] ?? "image/png" },
          };
        }
      }
    } catch {
      // fall through to the error below
    }
  }
  return { ok: false, rateLimited: false, detail: `ovh ${res.status}` };
}

const generateImageResponse = z.object({
  ok: z.boolean(),
  error: z.string().nullable(),
  creation: creationSchema.nullable(),
  state: creationStateResponse,
});

export const Actions = {
  getState: defineAction({
    description:
      "Returns the current capture's leads with approached and no-own-site counts.",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx) {
      return loadState(ctx);
    },
  }),

  resetCapture: defineAction({
    description:
      "Wipes every saved lead and approached mark from the database; the panel calls this once when the page opens or reloads so each session starts ready for a fresh capture.",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.leads);
      ctx.invalidateQueries();
      return loadState(ctx);
    },
  }),

  collectLeads: defineAction({
    description:
      "Collects real local businesses for a segment in a city, classifies site/phone and scores them; on success the new capture replaces the previous list entirely.",
    request: z.object({
      segment: z.string().trim().min(2, "Digite o segmento.").max(80),
      city: z.string().trim().min(2, "Digite a cidade.").max(80),
      limit: z.union([z.literal(20), z.literal(40), z.literal(60)]).default(20),
    }),
    response: collectResponse,
    async handler(ctx, args) {
      // Panel limit is fixed at 20 leads per search (user decision).
      return collectFromOsm(ctx, args.segment, args.city, Math.min(args.limit, 20));
    },
  }),

  toggleApproached: defineAction({
    description:
      "Marks or unmarks a lead as already approached within the current capture; cleared when the page reloads or a new capture replaces the list.",
    request: z.object({ leadId: z.number().int().positive(), approached: z.boolean() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.leads)
        .set({
          approached: args.approached ? 1 : 0,
          approachedAt: args.approached ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(eq(schema.leads.id, args.leadId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listPrompts: defineAction({
    description:
      "Returns the saved prompt library (newest first); unlike leads, saved prompts survive page reloads.",
    request: z.object({}),
    response: z.object({ prompts: z.array(savedPromptSchema) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.savedPrompts)
        .orderBy(desc(schema.savedPrompts.createdAt), desc(schema.savedPrompts.id))
        .limit(200);
      return { prompts: rows.map(toSavedPrompt) };
    },
  }),

  savePrompt: defineAction({
    description:
      "Saves a prompt created in the Prompts section to the library so it survives page reloads.",
    request: z.object({
      title: z.string().trim().min(1, "Dê um título ao prompt.").max(160),
      niche: z.string().trim().min(1, "Escolha o nicho.").max(80),
      companyName: z.string().trim().max(120).default(""),
      body: z.string().trim().min(50, "O prompt ficou curto demais.").max(60_000),
    }),
    response: z.object({ prompt: savedPromptSchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [inserted] = await db
        .insert(schema.savedPrompts)
        .values({
          title: args.title,
          niche: args.niche,
          companyName: args.companyName || null,
          category: "Sites",
          body: args.body,
          createdAt: new Date(),
        })
        .returning();
      if (!inserted) throw new Error("Não consegui salvar o prompt. Tente de novo.");
      ctx.invalidateQueries();
      return { prompt: toSavedPrompt(inserted) };
    },
  }),

  deletePrompt: defineAction({
    description: "Deletes one saved prompt from the library by id.",
    request: z.object({ promptId: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.savedPrompts)
        .where(eq(schema.savedPrompts.id, args.promptId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getCreationState: defineAction({
    description:
      "Returns the Criação studio state: today's image counter against the panel daily limit and the saved image gallery. Generation uses free sources with no key or signup.",
    request: z.object({}),
    response: creationStateResponse,
    async handler(ctx) {
      return loadCreationState(ctx);
    },
  }),

  setDailyImageLimit: defineAction({
    description:
      "Sets the panel's own daily image limit (default 30/day, day flips at midnight in America/Sao_Paulo).",
    request: z.object({
      limit: z
        .number()
        .int("O limite precisa ser um número inteiro.")
        .min(1, "O limite precisa ser pelo menos 1 imagem por dia.")
        .max(1000, "O limite máximo do painel é 1.000 imagens por dia."),
    }),
    response: creationStateResponse,
    async handler(ctx, args) {
      await loadSettings(ctx);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.settings)
        .set({ dailyImageLimit: args.limit, updatedAt: new Date() })
        .where(eq(schema.settings.id, 1));
      ctx.invalidateQueries();
      return loadCreationState(ctx);
    },
  }),

  generateImage: defineAction({
    description:
      "Generates one site image through a chain of free no-key sources (GrexLabs first, then Pollinations, then OVHcloud Stable Diffusion XL), respecting the panel daily limit, and saves it to the gallery.",
    request: z.object({
      niche: z.string().trim().max(80).default(""),
      imageType: z.string().trim().min(1).max(60),
      style: z.string().trim().min(1).max(60),
      format: z.enum(["16:9", "4:5", "1:1", "9:16"]),
      prompt: z
        .string()
        .trim()
        .min(3, "Escreva o que você quer na imagem ou monte o prompt antes de gerar.")
        .max(2048, "O prompt ficou longo demais (máximo de 2.048 caracteres)."),
    }),
    response: generateImageResponse,
    async handler(ctx, args): Promise<z.infer<typeof generateImageResponse>> {
      const fail = async (
        error: string,
      ): Promise<z.infer<typeof generateImageResponse>> => ({
        ok: false,
        error,
        creation: null,
        state: await loadCreationState(ctx),
      });

      const settings = await loadSettings(ctx);
      const dailyLimit = settings.dailyImageLimit || DEFAULT_DAILY_LIMIT;
      const used = await usedTodayCount(ctx);
      if (used >= dailyLimit) {
        return fail(
          `Você atingiu o limite do painel de hoje: ${used} de ${dailyLimit} imagens. Ele renova à meia-noite — ou aumente o limite no contador aqui em cima.`,
        );
      }

      // Free-source chain: each source tries automatically in the
      // same tap. The daily counter only moves after a real image is
      // saved below; provider names/codes never reach the screen.
      const attempts: Array<{
        provider: ImageProvider;
        run: () => Promise<ProviderResult>;
      }> = [
        {
          provider: "grexlabs",
          run: () => generateWithGrexLabs(args.prompt, args.format),
        },
        {
          provider: "pollinations",
          run: () => generateWithPollinations(args.prompt, args.format),
        },
        {
          provider: "ovh",
          run: () => generateWithOvh(args.prompt, args.format),
        },
      ];
      let provider: ImageProvider = "grexlabs";
      let result: ProviderResult = {
        ok: false,
        rateLimited: false,
        detail: "sem tentativa",
      };
      let anyRateLimited = false;
      for (const attempt of attempts) {
        provider = attempt.provider;
        result = await attempt.run();
        if (result.ok) break;
        if (result.rateLimited) anyRateLimited = true;
      }
      if (!result.ok) {
        return fail(
          anyRateLimited
            ? "As fontes grátis de imagem estão ocupadas agora. Espera um pouquinho e aperta GERAR IMAGEM de novo — nenhuma imagem foi contada no limite."
            : "Não consegui gerar a imagem agora. Confira a conexão, espera um pouco e aperta GERAR IMAGEM de novo — nenhuma imagem foi contada no limite.",
        );
      }

      const { bytes, contentType } = result.image;
      if (bytes.length === 0 || bytes.length > 15 * 1024 * 1024) {
        return fail(
          "A fonte grátis devolveu uma imagem inválida e ela não foi salva. Tente gerar de novo.",
        );
      }
      const extension =
        contentType === "image/png"
          ? "png"
          : contentType === "image/webp"
            ? "webp"
            : "jpg";
      const blobKey = `criacoes/${Date.now()}-${crypto.randomUUID()}.${extension}`;
      await ctx.blobs.put(blobKey, bytes, { contentType });

      const db = ctx.db<typeof schema>();
      const [inserted] = await db
        .insert(schema.creations)
        .values({
          provider,
          niche: args.niche || "Livre",
          imageType: args.imageType,
          style: args.style,
          format: args.format,
          prompt: args.prompt,
          blobKey,
          contentType,
          transparent: 0,
          createdAt: new Date(),
        })
        .returning();
      if (!inserted) {
        await ctx.blobs.delete(blobKey).catch(() => undefined);
        return fail("A imagem gerou, mas não consegui salvar na galeria. Tente de novo.");
      }

      // Count only successful generations; deleting from the gallery
      // never gives the slot back.
      const day = todayKeySaoPaulo();
      await db
        .insert(schema.imageUsage)
        .values({ day, count: 1, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: schema.imageUsage.day,
          set: { count: sql`${schema.imageUsage.count} + 1`, updatedAt: new Date() },
        });

      // Keep only the most recent creations (rows + blobs).
      const all = await db
        .select()
        .from(schema.creations)
        .orderBy(asc(schema.creations.createdAt), asc(schema.creations.id));
      const excess = all.slice(0, Math.max(0, all.length - GALLERY_LIMIT));
      for (const old of excess) {
        await db.delete(schema.creations).where(eq(schema.creations.id, old.id));
        await ctx.blobs.delete(old.blobKey).catch(() => undefined);
      }

      ctx.invalidateQueries();
      return {
        ok: true,
        error: null,
        creation: await toCreation(ctx, inserted),
        state: await loadCreationState(ctx),
      };
    },
  }),

  replaceCreationImage: defineAction({
    description:
      "Replaces a gallery image with the version processed in the browser (background removed, transparent PNG), keeping the same gallery entry.",
    request: z.object({
      creationId: z.number().int().positive(),
      dataBase64: z
        .string()
        .min(100, "A imagem processada veio vazia.")
        .max(28_000_000, "A imagem processada ficou grande demais para salvar."),
      contentType: z.enum(["image/png", "image/jpeg", "image/webp"]),
      transparent: z.boolean(),
    }),
    response: creationStateResponse,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.creations)
        .where(eq(schema.creations.id, args.creationId))
        .limit(1);
      const row = rows[0];
      if (!row) throw new Error("Essa imagem não está mais na galeria.");
      const bytes = base64ToBytes(args.dataBase64);
      if (bytes.length === 0 || bytes.length > 15 * 1024 * 1024) {
        throw new Error("A imagem processada ficou inválida e a original foi mantida.");
      }
      const extension =
        args.contentType === "image/png"
          ? "png"
          : args.contentType === "image/webp"
            ? "webp"
            : "jpg";
      const blobKey = `criacoes/${Date.now()}-${crypto.randomUUID()}.${extension}`;
      await ctx.blobs.put(blobKey, bytes, { contentType: args.contentType });
      await db
        .update(schema.creations)
        .set({
          blobKey,
          contentType: args.contentType,
          transparent: args.transparent ? 1 : 0,
        })
        .where(eq(schema.creations.id, row.id));
      await ctx.blobs.delete(row.blobKey).catch(() => undefined);
      ctx.invalidateQueries();
      return loadCreationState(ctx);
    },
  }),

  deleteCreation: defineAction({
    description: "Deletes one saved image from the Criação gallery, including its stored file.",
    request: z.object({ creationId: z.number().int().positive() }),
    response: creationStateResponse,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.creations)
        .where(eq(schema.creations.id, args.creationId))
        .limit(1);
      const row = rows[0];
      if (row) {
        await db.delete(schema.creations).where(eq(schema.creations.id, row.id));
        await ctx.blobs.delete(row.blobKey).catch(() => undefined);
      }
      ctx.invalidateQueries();
      return loadCreationState(ctx);
    },
  }),
} satisfies ActionsModule;
