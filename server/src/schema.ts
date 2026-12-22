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
 * Imagens criadas na seção Criação. Os bytes ficam no próprio banco do
 * espaço, em base64 na coluna image_data (o cliente comprime/redimensiona
 * no aparelho antes de salvar, então cada imagem fica leve). Nada de
 * serviço de arquivos de fora: era ele que bloqueava publicar o
 * painel pelo Share link. A integração antiga foi removida por
 * completo (migração 0008). Sobrevivem a
 * atualizar a página — diferente dos leads. Galeria: 60 mais recentes.
 */
export const creations = sqliteTable("creations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  provider: text("provider", { enum: ["grexlabs", "pollinations", "ovh"] }).notNull(),
  niche: text("niche").notNull(),
  imageType: text("image_type").notNull(),
  style: text("style").notNull(),
  format: text("format").notNull(),
  prompt: text("prompt").notNull(),
  imageData: text("image_data"),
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

/**
 * Fila de prospecção: ao tocar em "PROSPECTAR AGORA" (ou falar
 * com o Chris), o painel grava um pedido aqui (nicho + cidade +
 * filtros marcados). O
 * agente externo (cron do Muse) lista os pendentes, marca em
 * andamento e entrega os leads pela action de resultado — eles caem
 * na tabela leads com source="muse" e request_id apontando pra cá.
 * Um pedido ativo por vez na tela: um pedido novo cancela o anterior
 * (status "cancelled") e apaga os leads dele. Ao abrir/atualizar o
 * painel, o resultado já entregue (concluído ou com erro) some —
 * leads e card — para uma nova prospecção; pedido pendente ou em
 * andamento não some, continua na fila até entregar.
 */
export const prospectRequests = sqliteTable("prospect_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  segment: text("segment").notNull(),
  city: text("city").notNull(),
  // Filtros marcados no painel ao apertar PROSPECTAR AGORA (ou falar
  // com o Chris): viajam no pedido para o agente respeitar na entrega.
  onlyNoOwnSite: integer("only_no_own_site").notNull().default(1),
  onlyMobile: integer("only_mobile").notNull().default(0),
  status: text("status", {
    enum: ["pending", "in_progress", "completed", "error", "cancelled"],
  })
    .notNull()
    .default("pending"),
  errorMessage: text("error_message"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  startedAt: integer("started_at", { mode: "timestamp_ms" }),
  completedAt: integer("completed_at", { mode: "timestamp_ms" }),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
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
  source: text("source", { enum: ["osm", "google", "muse"] })
    .notNull()
    .default("google"),
  // Leads entregues pela fila do Muse apontam para o pedido e
  // carregam a observação do agente; leads da coleta automática têm
  // request_id nulo. Ao abrir/atualizar a página, os leads já
  // entregues somem (coleta e fila concluída); só um pedido ainda
  // pendente/em andamento sobrevive à abertura.
  requestId: integer("request_id"),
  note: text("note"),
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
