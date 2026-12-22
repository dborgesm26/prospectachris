import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey(),
  googlePlacesKey: text("google_places_key"),
  // Seção Criação: limite diário de imagens do próprio painel. A
  // geração usa fontes gratuitas sem chave nem cadastro, então não há
  // nenhuma credencial guardada aqui.
  dailyImageLimit: integer("daily_image_limit").notNull().default(30),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/**
 * Imagens criadas na seção Criação. Os bytes ficam em ctx.blobs
 * (blob_key); aqui só os metadados. Sobrevivem a atualizar a página —
 * diferente dos leads. A galeria guarda as 60 mais recentes.
 */
export const creations = sqliteTable("creations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  provider: text("provider", { enum: ["grexlabs", "pollinations", "ovh"] }).notNull(),
  niche: text("niche").notNull(),
  imageType: text("image_type").notNull(),
  style: text("style").notNull(),
  format: text("format").notNull(),
  prompt: text("prompt").notNull(),
  blobKey: text("blob_key").notNull(),
  contentType: text("content_type").notNull(),
  transparent: integer("transparent").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/**
 * Contador do limite diário de imagens do painel, por dia no fuso
 * America/Sao_Paulo (day = "YYYY-MM-DD"). Conta só gerações com
 * sucesso e não diminui ao excluir da galeria.
 */
export const imageUsage = sqliteTable("image_usage", {
  day: text("day").primaryKey(),
  count: integer("count").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/**
 * Prompts criados na seção Prompts. Diferente dos leads (que limpam ao
 * atualizar a página), o histórico de prompts fica salvo no banco e
 * sobrevive a reload — é a biblioteca da seção.
 */
export const savedPrompts = sqliteTable("saved_prompts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  niche: text("niche").notNull(),
  companyName: text("company_name"),
  category: text("category", { enum: ["Sites", "Imagens", "Vídeos"] })
    .notNull()
    .default("Sites"),
  body: text("body").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const leads = sqliteTable("leads", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  placeId: text("place_id").notNull().unique(),
  name: text("name").notNull(),
  address: text("address"),
  phoneNational: text("phone_national"),
  phoneDigits: text("phone_digits"),
  phoneType: text("phone_type", {
    enum: ["celular", "fixo", "desconhecido"],
  })
    .notNull()
    .default("desconhecido"),
  websiteUri: text("website_uri"),
  siteType: text("site_type", {
    enum: ["sem_site", "rede_social", "site_proprio"],
  })
    .notNull()
    .default("sem_site"),
  rating: real("rating"),
  ratingCount: integer("rating_count"),
  mapsUri: text("maps_uri"),
  segment: text("segment"),
  city: text("city"),
  source: text("source", { enum: ["osm", "google"] })
    .notNull()
    .default("google"),
  openingHours: text("opening_hours"),
  instagramUri: text("instagram_uri"),
  latitude: real("latitude"),
  longitude: real("longitude"),
  score: integer("score").notNull().default(0),
  approached: integer("approached").notNull().default(0),
  approachedAt: integer("approached_at", { mode: "timestamp_ms" }),
  collectedAt: integer("collected_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
