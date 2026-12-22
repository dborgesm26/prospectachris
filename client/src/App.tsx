import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import personagemUrl from "./assets/personagem.png";
import greetingAudioUrl from "./assets/voz-do-chris.mp3";
import prospectandoAudioUrl from "./assets/voz-prospectando.mp3";
import qualNichoAudioUrl from "./assets/voz-qual-nicho.mp3";
import qualCidadeAudioUrl from "./assets/voz-qual-cidade.mp3";
import naoOuviAudioUrl from "./assets/voz-nao-ouvi.mp3";
import acheiLeadsAudioUrl from "./assets/voz-achei-leads.mp3";
import nenhumLeadAudioUrl from "./assets/voz-nenhum-lead.mp3";
import semMicrofoneAudioUrl from "./assets/voz-sem-microfone.mp3";
import promptsAudioUrl from "./assets/voz-prompts.mp3";
import criacaoAudioUrl from "./assets/voz-criacao.mp3";
import { bestVoiceCommand, type VoiceExpect } from "./voiceCommand";
import {
  buildPrompt,
  chosenNicheLabel,
  DEFAULT_PROMPT_FORM,
  GOALS,
  NICHE_SPECS,
  nicheSpecById,
  promptTitle,
  STYLES,
  type PromptFormState,
} from "./promptGenerator";
import {
  buildImagePrompt,
  buildVideoPrompt,
  creationNicheLabel,
  DEFAULT_CREATION_FORM,
  IMAGE_FORMATS,
  IMAGE_STYLES,
  IMAGE_TYPES,
  REMOVE_BG_SUFFIX,
  VIDEO_CAMERAS,
  VIDEO_SCENES,
  type CreationFormState,
  type ImageFormat,
} from "./creationStudio";
import { blobToBase64, removeBackgroundSmart } from "./backgroundRemoval";

const FIELDS = actionFields<typeof Actions>();

/**
 * Set right before opening something that hides the page as part of
 * the task itself (photo picker, the Flow tab): returning from those
 * must NOT reset the panel to Prospectar or clear the delivered
 * leads, or the photo chosen in Criação / the Flow notice would be
 * lost. Leaving the panel for real still always re-enters on
 * Prospectar with the delivered leads cleared.
 */
let suppressReentryResetUntil = 0;
function suppressNextReentryReset() {
  suppressReentryResetUntil = Date.now() + 10 * 60 * 1000;
}

type Lead = ApiResponse<typeof api, "getState">["leads"][number];
type PanelStatus = "PRONTO" | "FALANDO" | "OUVINDO";

const NICHES = [
  "Farmácia",
  "Academia",
  "Odontologia",
  "Hamburgueria",
  "Salão de beleza",
  "Pet shop",
  "Barbearia",
  "Ótica",
  "Clínica",
  "Restaurante",
];

/** Which social/link host the business uses instead of its own site. */
function socialKind(lead: Lead): string | null {
  if (!lead.websiteUri) return null;
  try {
    const host = new URL(lead.websiteUri).hostname.replace(/^www\./, "").toLowerCase();
    if (host === "instagram.com" || host.endsWith(".instagram.com")) return "Instagram";
    if (host === "wa.me" || host === "api.whatsapp.com" || host.endsWith(".whatsapp.com"))
      return "WhatsApp";
    if (host === "facebook.com" || host.endsWith(".facebook.com")) return "Facebook";
    if (host === "tiktok.com" || host.endsWith(".tiktok.com")) return "TikTok";
    if (["linktr.ee", "beacons.ai", "linkin.bio"].includes(host)) return "link na bio";
    return null;
  } catch {
    return null;
  }
}

/**
 * Instagram profile of the lead, from wherever it is registered: the
 * dedicated social field, or the "website" itself when that link is an
 * Instagram profile. Never invents a handle that is not registered.
 */
function instagramHref(lead: Lead): string | null {
  if (lead.instagramUri) return lead.instagramUri;
  if (lead.websiteUri && socialKind(lead) === "Instagram") return lead.websiteUri;
  return null;
}

function instagramHandleLabel(href: string): string {
  try {
    const segment = new URL(href).pathname.split("/").filter(Boolean)[0];
    if (segment && !["p", "reel", "reels", "stories", "explore"].includes(segment)) {
      return `Instagram @${segment.replace(/^@/, "")}`;
    }
  } catch {
    // fall through to the plain label
  }
  return "Instagram";
}

function siteLabel(lead: Lead): string {
  if (lead.siteType === "sem_site") return "SEM SITE — CONFERIR";
  if (lead.siteType === "rede_social") {
    const kind = socialKind(lead);
    return kind ? `SÓ ${kind.toUpperCase()}` : "SÓ REDE SOCIAL";
  }
  return "SITE PRÓPRIO";
}

/** Opening hours ("Mo-Fr 08:00-20:00; Sa 08:00-18:00") in pt-BR. */
function openingHoursLabel(raw: string): string {
  const days: Record<string, string> = {
    Mo: "seg",
    Tu: "ter",
    We: "qua",
    Th: "qui",
    Fr: "sex",
    Sa: "sáb",
    Su: "dom",
    PH: "feriado",
  };
  if (raw.trim() === "24/7") return "24 horas";
  return raw.replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (day) => days[day] ?? day);
}

/**
 * Voice always goes to the prospecting queue (the only path). If the
 * user still says "pede pro Muse prospectar farmácia em Franca", the
 * intent words are stripped before parsing niche/city.
 */
/** Visible name is always Chris: any stray mention in agent-delivered
 * text (note, error) or in the echoed voice transcript renders as Chris. */
function chrisText(text: string): string {
  return text.replace(/\bmuse\b/gi, "Chris");
}

function stripQueueIntent(transcript: string): string {
  return transcript
    .replace(
      /\b(pede|pedir|manda|mandar|fala|avisa)?\s*(pro|pra o|para o|pra|para)?\s*muse\b/gi,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}

/** "22/12 às 14:32" for queue request/delivery times. */
function formatQueueTime(iso: string): string {
  const date = new Date(iso);
  const day = date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const time = date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `${day} às ${time}`;
}

function outreachMessage(lead: Lead): string {
  const hook =
    lead.siteType === "sem_site"
      ? "não encontrei um site próprio de vocês"
      : lead.siteType === "rede_social"
        ? "vi que hoje vocês estão só nas redes sociais, sem um site próprio"
        : "vi o site de vocês";
  return `Olá! Tudo bem? Falo com a ${lead.name}? Eu monto sites profissionais para negócios locais e ${hook}. Posso montar uma prévia gratuita do site de vocês, sem compromisso — vocês veem como ficaria antes de decidir qualquer coisa. Posso mandar?`;
}

/** Exact transcript of the recorded greeting (voz-do-chris.mp3, 5.5s). */
const CHRIS_GREETING =
  "Oi, tudo bem? O que vai querer prospectar hoje? Fala o nicho e a cidade que captura os leads pra você.";

/** Exact transcripts of the other recorded phrases, shown as captions. */
const NAO_OUVI_LINE =
  "Não consegui ouvir direito. Fala de novo, o nicho e a cidade.";
const SEM_MICROFONE_LINE =
  "Não consegui usar o microfone aqui. Digita o nicho e a cidade que eu capturo pra você.";
/**
 * Prompts intro recording (voz-prompts.mp3, 19.7s): "Essa é a seção de
 * prompts. Escolha o nicho, preencha os dados da empresa se quiser e
 * aperte Criar Prompt. Sai um prompt completo e específico do nicho.
 * Site elegante e cinematográfico, com animações de scroll, tipografia
 * profissional, responsivo para qualquer tela e funcional de verdade.
 * Pronto para colar no Claude." Spoken only — by the user's request
 * there is no caption/bubble or written version of it on screen.
 */

/**
 * Everything Chris says out loud is a fixed phrase recorded in the same
 * voice as the greeting audio the user supplied — never browser speech
 * synthesis, so no different voice ever mixes in. Niche, city and counts
 * change every search and can't be recorded one by one, so they appear
 * only in the caption/giant word and the filled fields, never spoken.
 *
 * All ten spoken moments have their exact user-supplied MP3 embedded
 * in client/src/assets (byte-identical copies, md5 checked) — the
 * ninth is "prompts-intro", spoken when Chris flies into the Prompts
 * section, and the tenth is "criacao-intro" (voz-criacao.mp3, 10.1s),
 * spoken when he flies into the Criação section. Only "erro-coleta"
 * stays null: no recording for a failed collection, caption-only by
 * design.
 */
type ChrisPhraseKey =
  | "abertura"
  | "prospectando"
  | "qual-nicho"
  | "qual-cidade"
  | "nao-ouvi"
  | "achei-leads"
  | "nenhum-lead"
  | "sem-microfone"
  | "prompts-intro"
  | "criacao-intro"
  | "erro-coleta";

const CHRIS_PHRASES: Record<ChrisPhraseKey, string | null> = {
  abertura: greetingAudioUrl,
  prospectando: prospectandoAudioUrl,
  "qual-nicho": qualNichoAudioUrl,
  "qual-cidade": qualCidadeAudioUrl,
  "nao-ouvi": naoOuviAudioUrl,
  "achei-leads": acheiLeadsAudioUrl,
  "nenhum-lead": nenhumLeadAudioUrl,
  "sem-microfone": semMicrofoneAudioUrl,
  "prompts-intro": promptsAudioUrl,
  "criacao-intro": criacaoAudioUrl,
  "erro-coleta": null,
};

/**
 * One shared audio element for every recorded phrase, preloaded on mount
 * so the tap plays instantly. A safety timer moves the flow on (opens
 * listening, returns to PRONTO) only if the audio end event never
 * fires — it is always armed from the clip's real duration (+ buffer),
 * never from a fixed guess, so it can never cut a phrase short. (Bug
 * fixed 2026-12-22: the 19.7s Prompts intro was primed inside the nav
 * tap, so its metadata was already loaded when playback started on
 * landing, `loadedmetadata` never fired again, and the old fixed 10s
 * safety timer paused the phrase mid-sentence.) The one phrase without
 * a recording ("erro-coleta") just holds the caption for a short beat
 * so it can be read, then continues.
 */
let phraseAudio: HTMLAudioElement | null = null;
let phraseTimer: ReturnType<typeof setTimeout> | null = null;
let phrasePrimeToken = 0;
/**
 * Bumped on every stop/start so a stale handler, timer or play()
 * rejection from a previous phrase can never finish (or cut) the
 * phrase that replaced it.
 */
let phraseGeneration = 0;

function getPhraseAudio(): HTMLAudioElement {
  if (!phraseAudio) {
    phraseAudio = new Audio();
    phraseAudio.preload = "auto";
  }
  return phraseAudio;
}

/** Stop any recorded phrase (or pending caption beat) right now. */
function stopChrisPhrase() {
  phrasePrimeToken += 1;
  phraseGeneration += 1;
  if (phraseTimer) clearTimeout(phraseTimer);
  phraseTimer = null;
  if (phraseAudio) {
    phraseAudio.onended = null;
    phraseAudio.onerror = null;
    phraseAudio.onloadedmetadata = null;
    phraseAudio.ondurationchange = null;
    phraseAudio.muted = false;
    try {
      phraseAudio.pause();
      phraseAudio.currentTime = 0;
    } catch {
      // audio not loaded yet
    }
  }
}

/**
 * Unlock the shared audio element inside a user gesture for a phrase
 * that only starts a moment later (Chris speaks when he lands in
 * Prompts, ~1.4s after the nav tap — outside the tap handler, where
 * some mobile browsers would block play()). A muted play/pause inside
 * the gesture primes the element; the real phrase then plays audibly
 * on landing. Silent and invisible; a token keeps a late prime from
 * pausing a phrase that already started.
 */
function primeChrisPhrase(key: ChrisPhraseKey) {
  const url = CHRIS_PHRASES[key];
  if (!url) return;
  stopChrisPhrase();
  const token = phrasePrimeToken;
  const audio = getPhraseAudio();
  if (audio.src !== new URL(url, window.location.href).href) {
    audio.src = url;
  }
  audio.muted = true;
  audio
    .play()
    .then(() => {
      if (token !== phrasePrimeToken) return;
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // metadata not loaded yet
      }
      audio.muted = false;
    })
    .catch(() => {
      if (token === phrasePrimeToken) audio.muted = false;
    });
}

function playChrisPhrase(
  key: ChrisPhraseKey,
  onDone?: () => void,
  opts?: { captionBeatMs?: number },
) {
  stopChrisPhrase();
  const url = CHRIS_PHRASES[key];
  if (!url) {
    // No recording for this phrase: caption only, short beat, move on.
    if (onDone) {
      phraseTimer = setTimeout(() => {
        phraseTimer = null;
        onDone();
      }, opts?.captionBeatMs ?? 900);
    }
    return;
  }
  const audio = getPhraseAudio();
  const generation = phraseGeneration;
  let finished = false;
  const finish = () => {
    if (finished || generation !== phraseGeneration) return;
    finished = true;
    if (phraseTimer) clearTimeout(phraseTimer);
    phraseTimer = null;
    onDone?.();
  };
  const armSafety = (ms: number) => {
    if (phraseTimer) clearTimeout(phraseTimer);
    phraseTimer = setTimeout(() => {
      if (finished || generation !== phraseGeneration) return;
      // Only reached after the clip's full duration (+ buffer) with no
      // `ended` event: the audio has already finished naturally, so
      // stopping it here cuts nothing audible — it just moves the flow
      // on (opens listening, returns to PRONTO, ends "falando").
      stopChrisPhrase();
      finished = true;
      onDone?.();
    }, ms);
  };
  /**
   * Arm the safety net from the clip's real duration. Returns false
   * while the duration is still unknown. Crucially this runs at play
   * time too, not only on `loadedmetadata`: a primed/preloaded clip
   * (same src, metadata already in) never fires that event again, and
   * waiting for it left a fixed short timer to cut long phrases.
   */
  const armSafetyFromDuration = (): boolean => {
    if (finished || generation !== phraseGeneration) return false;
    const duration = audio.duration;
    if (!Number.isFinite(duration) || duration <= 0) return false;
    armSafety(duration * 1000 + 5_000);
    return true;
  };
  audio.onloadedmetadata = () => {
    armSafetyFromDuration();
  };
  audio.ondurationchange = () => {
    armSafetyFromDuration();
  };
  audio.onended = finish;
  audio.onerror = finish;
  if (audio.src !== new URL(url, window.location.href).href) {
    audio.src = url;
  }
  // Duration already known (primed/preloaded clip): safety = full
  // duration + buffer, so the phrase always plays to its natural end.
  // Duration not known yet: a generous fallback that `loadedmetadata`
  // / `durationchange` tightens to duration + buffer as soon as the
  // metadata lands — still never shorter than the clip itself.
  if (!armSafetyFromDuration()) {
    armSafety(90_000);
  }
  audio.muted = false;
  try {
    audio.currentTime = 0;
  } catch {
    // metadata not loaded yet; play() starts from the beginning anyway
  }
  audio.play().catch(finish);
}

/**
 * Preload every recorded phrase so each one plays instantly at its flow
 * moment. Separate throwaway elements warm the cache; the shared phrase
 * element is primed with the greeting, the first thing a tap plays.
 */
const preloadedPhrases: HTMLAudioElement[] = [];
function preloadChrisPhrases() {
  if (preloadedPhrases.length > 0) return;
  const urls = Object.values(CHRIS_PHRASES).filter(
    (url): url is string => url !== null,
  );
  for (const url of urls) {
    const audio = new Audio();
    audio.preload = "auto";
    audio.src = url;
    audio.load();
    preloadedPhrases.push(audio);
  }
  const first = urls[0];
  if (!first) return;
  const audio = getPhraseAudio();
  audio.src = first;
  audio.load();
}

/**
 * The panel character (user-supplied portrait, white background removed),
 * standing over a soft gold glow. Idle: gentle breathing/float. Talking,
 * listening: a slightly stronger pulse and brighter glow —
 * no face warp. Tapping Chris is the voice command: he greets out loud,
 * then listens for "nicho em cidade". Tapping again while he speaks or
 * listens interrupts him.
 */
function Character({ status, onTap }: { status: PanelStatus; onTap: () => void }) {
  const active = status === "FALANDO";
  const listening = status === "OUVINDO";
  const busy = status === "FALANDO" || listening;
  return (
    <button
      type="button"
      onClick={onTap}
      aria-label={
        busy
          ? "Tocar no Chris para parar de falar ou ouvir"
          : "Tocar no Chris para falar o nicho e a cidade"
      }
      className="relative mx-auto block w-fit max-w-full cursor-pointer rounded-[2rem] outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-4 focus-visible:ring-offset-[var(--bg)] active:scale-[0.97]"
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute left-1/2 top-1/2 block h-[78%] w-[min(240%,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl transition-opacity duration-700 ${
          active ? "opacity-90" : listening ? "opacity-70" : "opacity-45"
        }`}
        style={{
          background:
            "radial-gradient(closest-side, rgba(255,226,154,0.5), rgba(245,185,66,0.22) 55%, rgba(245,185,66,0) 100%)",
        }}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-1 left-1/2 block h-5 w-[130%] -translate-x-1/2 rounded-full blur-md transition-opacity duration-700 ${
          active || listening ? "opacity-70" : "opacity-45"
        }`}
        style={{ background: "radial-gradient(closest-side, rgba(245,185,66,0.55), rgba(245,185,66,0))" }}
      />
      <img
        src={personagemUrl}
        alt=""
        draggable={false}
        className={`pointer-events-none relative block h-[clamp(160px,44svh,380px)] w-auto max-w-full select-none object-contain xl:h-[clamp(300px,50svh,440px)] ${
          active || listening ? "character-active" : "character-idle"
        }`}
        style={{
          filter:
            active || listening
              ? "drop-shadow(0 0 22px rgba(245,185,66,0.45))"
              : "drop-shadow(0 10px 18px rgba(0,0,0,0.55))",
        }}
      />
    </button>
  );
}

/**
 * Panel navigation: three independent sections. "prospectar" is the
 * original panel, unchanged; "prompts" and "criacao" are their own
 * sections. Only the active section is mounted in the main area — the
 * others are out of the tree entirely, never rendered behind or below.
 * All section state lives in App, so switching away and back within the
 * session preserves fields, filters, captured leads and selections;
 * switching is not a page reload and never triggers the reload wipe.
 */
type PanelSection = "prospectar" | "prompts" | "criacao";

function ProspectarIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className={className}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function PromptsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="m8 6-5 6 5 6" />
      <path d="m16 6 5 6-5 6" />
    </svg>
  );
}

function CriacaoIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </svg>
  );
}

const PANEL_SECTIONS: Array<{
  id: PanelSection;
  label: string;
  Icon: ComponentType<{ className?: string }>;
}> = [
  { id: "prospectar", label: "Prospectar", Icon: ProspectarIcon },
  { id: "prompts", label: "Prompts", Icon: PromptsIcon },
  { id: "criacao", label: "Criação", Icon: CriacaoIcon },
];

const PROMPT_CATEGORIES = ["Todos", "Sites", "Imagens", "Vídeos"] as const;
type PromptCategory = (typeof PROMPT_CATEGORIES)[number];

type SavedPrompt = ApiResponse<typeof api, "listPrompts">["prompts"][number];

interface GeneratedPrompt {
  title: string;
  niche: string;
  companyName: string;
  body: string;
  savedId: number | null;
  saveState: "saving" | "saved" | "error" | "library" | "none";
}

function PromptTextField({
  id,
  label,
  value,
  onChange,
  placeholder,
  maxLength,
  multiline = false,
  fieldProps,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  maxLength?: number;
  multiline?: boolean;
  fieldProps?: Record<string, unknown>;
}) {
  const className =
    "mt-1 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface2)] px-4 text-base text-[var(--text)] placeholder:text-[var(--faint)] sm:text-lg";
  return (
    <div className={multiline ? "sm:col-span-2" : ""}>
      <label
        htmlFor={id}
        className="font-tech text-xs uppercase tracking-widest text-[var(--dim)]"
      >
        {label}
      </label>
      {multiline ? (
        <textarea
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          maxLength={maxLength}
          rows={3}
          className={`${className} resize-y py-3 leading-snug`}
        />
      ) : (
        <input
          id={id}
          {...fieldProps}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          maxLength={maxLength}
          className={className}
        />
      )}
    </div>
  );
}

function PromptToggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label
      className={`flex min-h-11 cursor-pointer items-start justify-between gap-3 rounded-xl border px-4 py-3 transition-colors ${
        checked
          ? "border-[var(--accent)] bg-[rgba(245,185,66,0.08)]"
          : "border-[var(--border)] bg-[var(--surface2)]"
      }`}
    >
      <span className="min-w-0">
        <span className="block text-base font-semibold leading-snug">{label}</span>
        <span className="mt-0.5 block text-sm leading-snug text-[var(--dim)]">
          {description}
        </span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        aria-label={label}
        className="mt-1 h-6 w-6 shrink-0 accent-[#f5b942]"
      />
    </label>
  );
}

function promptDateLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

type ChrisEntryPhase = "voando" | "falando" | "pousado";

/**
 * Cabeçalho de seção com a entrada do Chris (Prompts e Criação): ao
 * abrir a seção (cada montagem = cada entrada, vindo de outra seção),
 * ele flutua por cima da tela em arco suave com leve balanço e brilho
 * dourado e cai CENTRALIZADO, maior, como na seção Prospectar — sem
 * legenda/balão enquanto fala: a apresentação é só o áudio gravado.
 * Pouso com quique e anel de impacto; depois ele fica ali no centro,
 * sem cobrir campos/botões, e tocar nele repete o áudio. Sair da
 * seção desmonta o cabeçalho e para o áudio; voltar repete a entrada.
 * Durante o voo o personagem é pointer-events none (não trava rolagem
 * nem toques) e o espaço do pouso já fica reservado, então nada pula
 * de lugar. Com prefers-reduced-motion não há voo: ele aparece direto
 * no pouso e fala. O áudio é liberado no toque da navegação
 * (primeChrisPhrase), então toca mesmo começando no pouso, ~1,4s
 * depois do clique.
 *
 * Prompts e Criação têm frase gravada: ele fala no pouso, inteiro
 * até o fim natural (temporizador de segurança pela duração real do
 * clipe), sem legenda, e tocar nele repete. Se um dia uma seção
 * entrar sem gravação (phraseKey com valor null em CHRIS_PHRASES), o
 * voo e o pouso são os mesmos, mas ele pousa em silêncio — sem
 * legenda e sem voz do navegador — e fica só como personagem, sem
 * virar botão que não faz nada; apontar a chave para o MP3 liga a
 * fala sem mexer neste componente.
 */
function ChrisSectionHeader({
  phraseKey,
  sectionLabel,
}: {
  phraseKey: ChrisPhraseKey;
  sectionLabel: string;
}) {
  const [phase, setPhase] = useState<ChrisEntryPhase>("voando");
  const [landed, setLanded] = useState(false);
  const landingImgRef = useRef<HTMLImageElement | null>(null);
  const flightRef = useRef<HTMLDivElement | null>(null);
  const hasPhrase = CHRIS_PHRASES[phraseKey] !== null;

  const speak = useCallback(() => {
    if (!hasPhrase) {
      // Sem gravação para esta seção: pousa em silêncio, direto.
      setPhase("pousado");
      return;
    }
    setPhase("falando");
    playChrisPhrase(phraseKey, () => {
      setPhase((current) => (current === "falando" ? "pousado" : current));
    });
  }, [hasPhrase, phraseKey]);

  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    let safety: ReturnType<typeof setTimeout> | null = null;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduced) {
      setLanded(true);
      speak();
    } else {
      const DURATION_MS = 1450;
      const startedAt = performance.now();
      let finished = false;
      const finishLanding = () => {
        if (cancelled || finished) return;
        finished = true;
        setLanded(true);
        speak();
      };
      // Safety net: if rAF is throttled (background tab, headless), the
      // landing + speech still happen on time instead of Chris being
      // stuck invisible mid-flight.
      safety = setTimeout(finishLanding, DURATION_MS + 300);
      const tick = (now: number) => {
        if (cancelled || finished) return;
        const t = Math.min(1, (now - startedAt) / DURATION_MS);
        const target = landingImgRef.current?.getBoundingClientRect();
        const flight = flightRef.current;
        if (target && flight) {
          const vw = window.innerWidth;
          const vh = window.innerHeight;
          const targetCx = target.left + target.width / 2;
          const targetCy = target.top + target.height / 2;
          const startCx = vw * 0.18;
          const startCy = Math.max(96, vh * 0.26);
          const hoverCy = targetCy - 16;
          const ctrlCx = (startCx + targetCx) / 2;
          const ctrlCy = Math.min(startCy, hoverCy) - vh * 0.14;
          // Arc flight until 86% (easeInOut), then the drop with a
          // small squash bounce into the landing spot.
          const flightT = Math.min(1, t / 0.86);
          const u =
            flightT < 0.5
              ? 4 * flightT ** 3
              : 1 - (-2 * flightT + 2) ** 3 / 2;
          let cx =
            (1 - u) ** 2 * startCx + 2 * (1 - u) * u * ctrlCx + u ** 2 * targetCx;
          let cy =
            (1 - u) ** 2 * startCy + 2 * (1 - u) * u * ctrlCy + u ** 2 * hoverCy;
          let scaleX = 1.55 + (1.05 - 1.55) * u;
          let scaleY = scaleX;
          if (t > 0.86) {
            const drop = (t - 0.86) / 0.14;
            cx = targetCx;
            cy =
              targetCy -
              16 * (1 - drop) ** 2 +
              4 * Math.sin(drop * Math.PI) * drop;
            const squash =
              drop > 0.7 ? Math.sin(((drop - 0.7) / 0.3) * Math.PI) : 0;
            scaleX = 1.05 - 0.05 * drop + 0.04 * squash;
            scaleY = 1.05 - 0.05 * drop - 0.05 * squash;
          }
          const rotate = Math.sin(t * Math.PI * 2.1) * (1 - t) * 7;
          flight.style.width = `${target.width}px`;
          flight.style.height = `${target.height}px`;
          flight.style.opacity = String(Math.min(1, t / 0.07));
          flight.style.transform = `translate(${cx - target.width / 2}px, ${cy - target.height / 2}px) rotate(${rotate}deg) scale(${scaleX}, ${scaleY})`;
        }
        if (t < 1) {
          raf = requestAnimationFrame(tick);
        } else {
          finishLanding();
        }
      };
      raf = requestAnimationFrame(tick);
    }
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      if (safety) clearTimeout(safety);
      // Só para a frase se esta seção tem uma: sem frase, parar aqui
      // cancelaria o prime do áudio da próxima seção, feito no toque
      // da navegação antes desta desmontagem.
      if (hasPhrase) stopChrisPhrase();
    };
  }, [speak, hasPhrase]);

  const flying = phase === "voando";
  const speaking = phase === "falando";
  // Ponto de pouso no centro: espaço reservado desde o início do voo.
  // Com frase gravada ele é botão (tocar repete); sem gravação é só o
  // personagem pousado, sem prometer um toque que não faz nada.
  const landedContent = (
        <span className={`relative block ${landed ? "chris-land-bounce" : ""}`}>
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute left-1/2 top-1/2 block h-[78%] w-[min(240%,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl transition-opacity duration-700 ${
              speaking ? "opacity-90" : "opacity-50"
            }`}
            style={{
              background:
                "radial-gradient(closest-side, rgba(255,226,154,0.5), rgba(245,185,66,0.22) 55%, rgba(245,185,66,0) 100%)",
            }}
          />
          <img
            ref={landingImgRef}
            src={personagemUrl}
            alt=""
            draggable={false}
            className={`pointer-events-none relative block h-[clamp(190px,38svh,340px)] w-auto max-w-full select-none object-contain xl:h-[clamp(280px,42svh,400px)] [@media(orientation:landscape)_and_(max-height:500px)]:h-[150px] ${
              speaking ? "character-active" : "character-idle"
            }`}
            style={{
              filter: speaking
                ? "drop-shadow(0 0 18px rgba(245,185,66,0.45))"
                : "drop-shadow(0 8px 14px rgba(0,0,0,0.55))",
            }}
          />
          {landed && (
            <span
              aria-hidden="true"
              className="chris-impact-ring pointer-events-none absolute -bottom-1 left-1/2 block h-4 w-20 -translate-x-1/2 rounded-full border-2 border-[var(--accent)]"
            />
          )}
        </span>
  );
  return (
    <div className="relative z-20 flex justify-center pt-2">
      {hasPhrase ? (
        <button
          type="button"
          onClick={speak}
          tabIndex={flying ? -1 : undefined}
          aria-hidden={flying || undefined}
          aria-label={
            speaking
              ? `Chris falando sobre a seção ${sectionLabel}; tocar para repetir a frase`
              : `Tocar no Chris para ouvir a apresentação da seção ${sectionLabel}`
          }
          className={`relative mx-auto block w-fit max-w-full cursor-pointer rounded-[2rem] outline-none transition-opacity duration-150 focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-4 focus-visible:ring-offset-[var(--bg)] active:scale-[0.97] ${
            flying ? "pointer-events-none opacity-0" : "opacity-100"
          }`}
        >
          {landedContent}
        </button>
      ) : (
        <div
          aria-hidden="true"
          className={`pointer-events-none relative mx-auto block w-fit max-w-full transition-opacity duration-150 ${
            flying ? "opacity-0" : "opacity-100"
          }`}
        >
          {landedContent}
        </div>
      )}

      {/* Chris voando por cima da tela até o pouso no centro. */}
      {flying && (
        <div
          ref={flightRef}
          aria-hidden="true"
          className="pointer-events-none fixed left-0 top-0 z-[60] opacity-0 will-change-transform"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 block h-[82%] w-[300%] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-90 blur-2xl"
            style={{
              background:
                "radial-gradient(closest-side, rgba(255,226,154,0.55), rgba(245,185,66,0.25) 55%, rgba(245,185,66,0) 100%)",
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-2 left-1/2 block h-4 w-[150%] -translate-x-1/2 rounded-full opacity-70 blur-md"
            style={{
              background:
                "radial-gradient(closest-side, rgba(245,185,66,0.55), rgba(245,185,66,0))",
            }}
          />
          <img
            src={personagemUrl}
            alt=""
            draggable={false}
            className="relative block h-full w-full select-none object-contain"
            style={{
              filter: "drop-shadow(0 18px 24px rgba(0,0,0,0.6)) drop-shadow(0 0 22px rgba(245,185,66,0.45))",
            }}
          />
        </div>
      )}
    </div>
  );
}

/**
 * Seção Prompts: gerador de prompt profissional para o Claude.
 * Escolhe o nicho (obrigatório), preenche os dados da empresa só se
 * quiser, ajusta os extras rápidos e aperta CRIAR PROMPT. O prompt sai
 * específico do nicho (promptGenerator.ts), aparece pronto para copiar
 * ou baixar e fica salvo na biblioteca da própria seção — no banco do
 * painel, sobrevivendo a atualizar a página, diferente dos leads.
 * Todo o estado do formulário e do prompt gerado vive em App, então
 * trocar de seção e voltar não perde nada.
 */
function PromptsSection({
  query,
  onQueryChange,
  category,
  onCategoryChange,
  form,
  onFormChange,
  generated,
  onGeneratedChange,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  category: PromptCategory;
  onCategoryChange: (value: PromptCategory) => void;
  form: PromptFormState;
  onFormChange: (value: PromptFormState) => void;
  generated: GeneratedPrompt | null;
  onGeneratedChange: (value: GeneratedPrompt | null) => void;
}) {
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [libraryCopiedId, setLibraryCopiedId] = useState<number | null>(null);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [libraryCopyError, setLibraryCopyError] = useState<string | null>(null);
  // Latest generated prompt, for mutation callbacks that resolve after
  // the state already moved on (the old closure kept "salvando…" forever).
  const generatedRef = useRef<GeneratedPrompt | null>(generated);
  generatedRef.current = generated;
  const topRef = useRef<HTMLElement | null>(null);
  const nicheGridRef = useRef<HTMLDivElement | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);

  const library = useQuery({
    queryKey: ["prompts"],
    queryFn: () => api.listPrompts({}),
  });
  const invalidateLibrary = () =>
    queryClient.invalidateQueries({ queryKey: ["prompts"] });

  const savePrompt = useMutation({
    mutationFn: (args: {
      title: string;
      niche: string;
      companyName: string;
      body: string;
    }) => api.savePrompt(args),
    onSuccess: (data, variables) => {
      invalidateLibrary();
      const current = generatedRef.current;
      if (current && current.body === variables.body) {
        onGeneratedChange({
          ...current,
          savedId: data.prompt.id,
          saveState: "saved",
        });
      }
    },
    onError: (_error, variables) => {
      const current = generatedRef.current;
      if (current && current.body === variables.body) {
        onGeneratedChange({ ...current, saveState: "error" });
      }
    },
  });

  const deletePrompt = useMutation({
    mutationFn: (promptId: number) => api.deletePrompt({ promptId }),
    onSuccess: (_data, promptId) => {
      invalidateLibrary();
      setConfirmDeleteId(null);
      setLibraryError(null);
      const current = generatedRef.current;
      if (current && current.savedId === promptId) {
        onGeneratedChange({ ...current, savedId: null, saveState: "none" });
      }
    },
    onError: () =>
      setLibraryError("Não consegui excluir esse prompt. Tente de novo."),
  });

  const patch = (partial: Partial<PromptFormState>) =>
    onFormChange({ ...form, ...partial });

  const selectNiche = (id: string) => {
    setFormError(null);
    const spec = nicheSpecById(id);
    if (spec) {
      // Objetivo padrão sensato do nicho; a pessoa pode trocar depois.
      patch({ nicheId: id, goal: spec.defaultGoal });
    } else {
      patch({ nicheId: id });
    }
  };

  const scrollToResult = () => {
    window.setTimeout(() => {
      resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const createPrompt = () => {
    if (!form.nicheId) {
      setFormError("Escolha um nicho para criar o prompt.");
      nicheGridRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (form.nicheId === "outro" && !form.customNiche.trim()) {
      setFormError("Digite o nicho no campo “Outro” para criar o prompt.");
      nicheGridRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setFormError(null);
    setCopied(false);
    setCopyError(null);
    const body = buildPrompt(form);
    const next: GeneratedPrompt = {
      title: promptTitle(form),
      niche: chosenNicheLabel(form),
      companyName: form.companyName.trim(),
      body,
      savedId: null,
      saveState: "saving",
    };
    onGeneratedChange(next);
    savePrompt.mutate({
      title: next.title,
      niche: next.niche,
      companyName: next.companyName,
      body: next.body,
    });
    scrollToResult();
  };

  const copyText = async (
    text: string,
    onCopied: () => void,
    onError?: (message: string) => void,
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyError(null);
      setLibraryCopyError(null);
      onCopied();
    } catch {
      const message =
        "Não consegui copiar automaticamente. Toque no texto do prompt, selecione tudo e copie manualmente.";
      if (onError) onError(message);
      else setCopyError(message);
    }
  };

  const downloadPrompt = () => {
    if (!generated) return;
    const slug =
      generated.title
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "prompt";
    const blob = new Blob([generated.body], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${slug}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const createAnother = () => {
    onFormChange(DEFAULT_PROMPT_FORM);
    onGeneratedChange(null);
    setFormError(null);
    setCopied(false);
    setCopyError(null);
    window.setTimeout(() => {
      topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const reopenPrompt = (prompt: SavedPrompt) => {
    setCopied(false);
    setCopyError(null);
    onGeneratedChange({
      title: prompt.title,
      niche: prompt.niche,
      companyName: prompt.companyName ?? "",
      body: prompt.body,
      savedId: prompt.id,
      saveState: "library",
    });
    scrollToResult();
  };

  const savedPrompts = library.data?.prompts ?? [];
  const visiblePrompts = savedPrompts.filter((prompt) => {
    if (category !== "Todos" && prompt.category !== category) return false;
    const term = query.trim().toLowerCase();
    if (!term) return true;
    return `${prompt.title} ${prompt.niche} ${prompt.companyName ?? ""} ${prompt.body}`
      .toLowerCase()
      .includes(term);
  });

  return (
    <section
      ref={topRef}
      aria-label="Prompts"
      className="mx-auto w-full min-w-0 max-w-5xl scroll-mt-4"
    >
      <ChrisSectionHeader phraseKey="prompts-intro" sectionLabel="Prompts" />

      {/* 1 · Nicho — logo abaixo do Chris centralizado. */}
      <div ref={nicheGridRef} className="hud-frame mt-4 scroll-mt-4 p-3 min-[400px]:p-4 sm:p-5">
        <h3 className="font-orbitron text-base font-bold tracking-wider text-[var(--accent-bright)] sm:text-lg">
          1 · ESCOLHA O NICHO
        </h3>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Toque em um nicho. O prompt já nasce com as seções, a conversão e o visual
          certos para esse ramo.
        </p>
        <div
          className="mt-4 grid grid-cols-2 gap-2 min-[560px]:grid-cols-3 lg:grid-cols-4"
          role="group"
          aria-label="Nicho do site"
        >
          {NICHE_SPECS.map((spec) => {
            const active = form.nicheId === spec.id;
            return (
              <button
                key={spec.id}
                type="button"
                onClick={() => selectNiche(spec.id)}
                aria-pressed={active}
                className={`flex min-h-[4.5rem] min-w-0 flex-col items-start justify-center rounded-xl border px-3 py-2.5 text-left transition-colors ${
                  active
                    ? "border-[var(--accent)] bg-[rgba(245,185,66,0.12)] shadow-[0_0_16px_rgba(245,185,66,0.25)]"
                    : "border-[var(--border)] bg-[var(--surface2)]"
                }`}
              >
                <span
                  className={`flex w-full items-center justify-between gap-2 text-base font-bold leading-tight sm:text-lg ${
                    active ? "text-[var(--accent-bright)]" : "text-[var(--text)]"
                  }`}
                >
                  <span className="min-w-0 break-words">{spec.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-sm font-black text-[var(--on-accent)]"
                    >
                      ✓
                    </span>
                  )}
                </span>
                <span className="mt-0.5 text-sm leading-snug text-[var(--dim)]">
                  {spec.tagline}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => selectNiche("outro")}
            aria-pressed={form.nicheId === "outro"}
            className={`flex min-h-[4.5rem] min-w-0 flex-col items-start justify-center rounded-xl border border-dashed px-3 py-2.5 text-left transition-colors ${
              form.nicheId === "outro"
                ? "border-[var(--accent)] bg-[rgba(245,185,66,0.12)] shadow-[0_0_16px_rgba(245,185,66,0.25)]"
                : "border-[var(--border)] bg-[var(--surface2)]"
            }`}
          >
            <span
              className={`flex w-full items-center justify-between gap-2 text-base font-bold leading-tight sm:text-lg ${
                form.nicheId === "outro"
                  ? "text-[var(--accent-bright)]"
                  : "text-[var(--text)]"
              }`}
            >
              <span>Outro</span>
              {form.nicheId === "outro" && (
                <span
                  aria-hidden="true"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-sm font-black text-[var(--on-accent)]"
                >
                  ✓
                </span>
              )}
            </span>
            <span className="mt-0.5 text-sm leading-snug text-[var(--dim)]">
              Digite o nicho
            </span>
          </button>
        </div>
        {form.nicheId === "outro" && (
          <div className="mt-3 max-w-md">
            <PromptTextField
              id="prompt-nicho-outro"
              label="Qual é o nicho?"
              value={form.customNiche}
              onChange={(value) => patch({ customNiche: value })}
              placeholder="Ex.: loja de materiais de construção"
              fieldProps={FIELDS.savePrompt.niche}
            />
          </div>
        )}
        {formError && (
          <p role="alert" className="mt-3 text-base font-semibold text-[var(--coral)]">
            {formError}
          </p>
        )}
      </div>

      {/* 2 · Dados da empresa (opcionais) */}
      <div className="hud-frame mt-4 p-3 min-[400px]:p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="font-orbitron text-base font-bold tracking-wider text-[var(--accent-bright)] sm:text-lg">
            2 · DADOS DA EMPRESA
          </h3>
          <span className="font-tech rounded-full border border-[var(--accent)] px-2.5 py-0.5 text-[11px] font-bold tracking-widest text-[var(--accent-bright)]">
            OPCIONAL
          </span>
        </div>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Se quiser, digite os dados da empresa e o prompt já sai com tudo preenchido.
          Campo vazio não trava nada: o prompt manda o Claude usar placeholder
          sinalizado, sem inventar telefone, preço nem endereço.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <PromptTextField
            id="prompt-empresa"
            label="Nome da empresa"
            value={form.companyName}
            onChange={(value) => patch({ companyName: value })}
            placeholder="Ex.: Farmácia Vida Nova"
            fieldProps={FIELDS.savePrompt.companyName}
          />
          <PromptTextField
            id="prompt-cidade"
            label="Cidade/UF"
            value={form.city}
            onChange={(value) => patch({ city: value })}
            placeholder="Ex.: Campinas/SP"
            maxLength={80}
          />
          <PromptTextField
            id="prompt-whatsapp"
            label="WhatsApp"
            value={form.whatsapp}
            onChange={(value) => patch({ whatsapp: value })}
            placeholder="Ex.: (19) 99999-9999"
            maxLength={30}
          />
          <PromptTextField
            id="prompt-instagram"
            label="Instagram"
            value={form.instagram}
            onChange={(value) => patch({ instagram: value })}
            placeholder="Ex.: @farmaciavidanova"
            maxLength={60}
          />
          <PromptTextField
            id="prompt-endereco"
            label="Endereço"
            value={form.address}
            onChange={(value) => patch({ address: value })}
            placeholder="Ex.: Av. Central, 123 — Centro"
            maxLength={160}
          />
          <PromptTextField
            id="prompt-horario"
            label="Horário de funcionamento"
            value={form.hours}
            onChange={(value) => patch({ hours: value })}
            placeholder="Ex.: seg a sáb 8h–20h, dom 8h–12h"
            maxLength={120}
          />
          <PromptTextField
            id="prompt-servicos"
            label="Principais serviços/produtos"
            value={form.services}
            onChange={(value) => patch({ services: value })}
            placeholder="Ex.: delivery de medicamentos, aferição de pressão, perfumaria"
            maxLength={600}
            multiline
          />
          <PromptTextField
            id="prompt-cores"
            label="Cores da marca"
            value={form.brandColors}
            onChange={(value) => patch({ brandColors: value })}
            placeholder="Ex.: azul-marinho e dourado"
            maxLength={120}
          />
          <PromptTextField
            id="prompt-diferencial"
            label="Diferencial da empresa"
            value={form.differential}
            onChange={(value) => patch({ differential: value })}
            placeholder="Ex.: entrega em até 30 minutos no bairro"
            maxLength={240}
          />
        </div>
      </div>

      {/* 3 · Extras rápidos */}
      <div className="hud-frame mt-4 p-3 min-[400px]:p-4 sm:p-5">
        <h3 className="font-orbitron text-base font-bold tracking-wider text-[var(--accent-bright)] sm:text-lg">
          3 · EXTRAS RÁPIDOS
        </h3>

        <p className="font-tech mt-4 text-xs uppercase tracking-widest text-[var(--dim)]">
          Objetivo do site
        </p>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Objetivo do site">
          {GOALS.map((goal) => (
            <button
              key={goal.id}
              type="button"
              onClick={() => patch({ goal: goal.id })}
              aria-pressed={form.goal === goal.id}
              className={`min-h-11 rounded-full border px-4 text-base font-semibold transition-colors ${
                form.goal === goal.id
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                  : "border-[var(--border)] bg-[var(--surface2)] text-[var(--text)]"
              }`}
            >
              {goal.label}
            </button>
          ))}
        </div>

        <p className="font-tech mt-5 text-xs uppercase tracking-widest text-[var(--dim)]">
          Estilo visual
        </p>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Estilo visual">
          {STYLES.map((style) => (
            <button
              key={style.id}
              type="button"
              onClick={() => patch({ style: style.id })}
              aria-pressed={form.style === style.id}
              className={`min-h-11 rounded-full border px-4 text-base font-semibold transition-colors ${
                form.style === style.id
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                  : "border-[var(--border)] bg-[var(--surface2)] text-[var(--text)]"
              }`}
            >
              {style.label}
            </button>
          ))}
        </div>

        <div className="mt-5 grid gap-3 min-[560px]:grid-cols-2">
          <PromptToggle
            label="Abertura cinematográfica"
            description="Tela cheia ao abrir, com o nome da empresa surgindo sobre foto de impacto."
            checked={form.opening}
            onChange={(value) => patch({ opening: value })}
          />
          <PromptToggle
            label="Vídeo na hero"
            description="Vídeo de fundo na primeira tela, com imagem de reserva no celular."
            checked={form.heroVideo}
            onChange={(value) => patch({ heroVideo: value })}
          />
          <PromptToggle
            label="App instalável (PWA)"
            description="O site vira aplicativo instalável no celular do cliente."
            checked={form.pwa}
            onChange={(value) => patch({ pwa: value })}
          />
          <PromptToggle
            label="Painel para editar produtos/preços"
            description="A empresa atualiza ofertas e preços sem mexer no código."
            checked={form.adminPanel}
            onChange={(value) => patch({ adminPanel: value })}
          />
        </div>

        <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-[var(--mint)]">
          <span aria-hidden="true">✓</span>
          Sempre incluído: animações de scroll · tipografia profissional · responsivo
          para qualquer tela · funcional de verdade
        </p>
      </div>

      <button
        type="button"
        onClick={createPrompt}
        className="font-orbitron mt-5 min-h-16 w-full rounded-xl bg-[var(--accent)] px-4 text-[clamp(1.125rem,5vw,1.5rem)] font-black tracking-wider text-[var(--on-accent)] shadow-[0_0_28px_rgba(245,185,66,0.4)] transition-transform active:scale-[0.99]"
      >
        CRIAR PROMPT
      </button>
      <p className="mt-2 text-center text-sm text-[var(--dim)]">
        Gera na hora e já salva na sua biblioteca aqui embaixo.
      </p>

      {/* Resultado */}
      {generated && (
        <div ref={resultRef} className="hud-frame mt-6 scroll-mt-4 p-3 min-[400px]:p-4 sm:p-5">
          <p className="font-tech text-xs uppercase tracking-[0.22em] text-[var(--faint)]">
            Prompt criado · {generated.niche}
            {generated.companyName ? ` · ${generated.companyName}` : ""}
          </p>
          <h3 className="mt-1 break-words text-xl font-bold leading-tight text-[var(--accent-bright)] sm:text-2xl">
            {generated.title}
          </h3>
          <p role="status" className="mt-1 text-sm text-[var(--dim)]">
            {generated.body.length.toLocaleString("pt-BR")} caracteres
            {generated.saveState === "saving" && " · salvando na biblioteca…"}
            {generated.saveState === "saved" && " · salvo na biblioteca ✓"}
            {generated.saveState === "library" && " · da sua biblioteca"}
            {generated.saveState === "error" &&
              " · não consegui salvar na biblioteca, mas o prompt está aqui para copiar"}
          </p>
          <label htmlFor="prompt-gerado" className="sr-only">
            Prompt gerado para colar no Claude
          </label>
          <textarea
            id="prompt-gerado"
            {...FIELDS.savePrompt.body}
            readOnly
            value={generated.body}
            rows={16}
            className="font-tech mt-3 h-96 w-full min-w-0 resize-y rounded-xl border border-[var(--border)] bg-[#070a10] p-4 text-[13px] leading-relaxed text-[var(--text)] sm:h-[28rem] sm:text-sm"
          />
          {copyError && (
            <p role="alert" className="mt-2 text-base font-semibold text-[var(--coral)]">
              {copyError}
            </p>
          )}
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() =>
                copyText(generated.body, () => {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 2500);
                })
              }
              className="font-orbitron min-h-14 rounded-xl bg-[var(--accent)] px-4 text-base font-black tracking-wider text-[var(--on-accent)] shadow-[0_0_20px_rgba(245,185,66,0.35)]"
            >
              {copied ? "Copiado ✓" : "Copiar prompt"}
            </button>
            <button
              type="button"
              onClick={downloadPrompt}
              className="min-h-14 rounded-xl border border-[var(--accent)] px-4 text-base font-bold text-[var(--accent-bright)]"
            >
              Baixar .txt
            </button>
            <button
              type="button"
              onClick={createAnother}
              className="min-h-14 rounded-xl border border-[var(--border)] px-4 text-base font-bold text-[var(--text)]"
            >
              Criar outro
            </button>
          </div>
          <p className="mt-3 text-sm text-[var(--dim)]">
            Agora é só colar no Claude e mandar ele construir o site.
          </p>
        </div>
      )}

      {/* Biblioteca / histórico */}
      <div className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h3 className="font-orbitron text-lg font-bold tracking-wider text-[var(--accent-bright)]">
            BIBLIOTECA DE PROMPTS
          </h3>
          {savedPrompts.length > 0 && (
            <p className="font-tech text-xs uppercase tracking-widest text-[var(--faint)]">
              {savedPrompts.length}{" "}
              {savedPrompts.length === 1 ? "prompt salvo" : "prompts salvos"}
            </p>
          )}
        </div>
        <div className="relative mt-4">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--faint)]"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <label htmlFor="busca-prompts" className="sr-only">
            Buscar prompts
          </label>
          <input
            id="busca-prompts"
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Buscar prompts…"
            className="w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface2)] py-3 pl-12 pr-4 text-base text-[var(--text)] placeholder:text-[var(--faint)] sm:text-lg"
          />
        </div>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Categoria de prompts">
          {PROMPT_CATEGORIES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => onCategoryChange(item)}
              aria-pressed={category === item}
              className={`min-h-11 rounded-full border px-4 text-base font-semibold transition-colors ${
                category === item
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                  : "border-[var(--border)] bg-[var(--surface2)] text-[var(--text)]"
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        {libraryError && (
          <p role="alert" className="mt-3 text-base font-semibold text-[var(--coral)]">
            {libraryError}
          </p>
        )}
        {libraryCopyError && (
          <p role="alert" className="mt-3 text-base font-semibold text-[var(--coral)]">
            {libraryCopyError}
          </p>
        )}

        {library.isPending ? (
          <p className="mt-6 text-center text-lg text-[var(--dim)]">
            Carregando sua biblioteca…
          </p>
        ) : library.isError ? (
          <div className="hud-frame mt-6 p-4">
            <p className="text-lg font-semibold text-[var(--coral)]">
              Não consegui carregar a biblioteca de prompts.
            </p>
            <button
              type="button"
              onClick={() => library.refetch()}
              className="mt-2 min-h-11 rounded-xl border border-[var(--accent)] px-5 font-bold text-[var(--accent-bright)]"
            >
              Tentar de novo
            </button>
          </div>
        ) : visiblePrompts.length === 0 ? (
          <div className="hud-frame mt-6 flex flex-col items-center px-4 py-12 text-center sm:py-16">
            <span className="flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-[var(--border)] text-[var(--accent)]">
              <PromptsIcon className="h-8 w-8" />
            </span>
            <p className="font-orbitron mt-4 text-lg font-bold tracking-wider text-[var(--accent-bright)]">
              Nenhum prompt aqui ainda
            </p>
            <p className="mt-2 max-w-md text-base text-[var(--dim)]">
              {query.trim()
                ? `Nada encontrado para “${query.trim()}”${category !== "Todos" ? ` em ${category}` : ""}.`
                : category !== "Todos" && category !== "Sites"
                  ? `Sua biblioteca de prompts de ${category.toLowerCase()} vai aparecer aqui.`
                  : "Escolha um nicho aqui em cima e aperte CRIAR PROMPT. Cada prompt criado fica salvo nesta biblioteca, mesmo atualizando a página."}
            </p>
          </div>
        ) : (
          <ul className="mt-6 grid items-stretch gap-3 md:grid-cols-2">
            {visiblePrompts.map((prompt) => (
              <li key={prompt.id} className="hud-frame flex min-w-0 flex-col p-4">
                <div className="flex items-start justify-between gap-3">
                  <h4 className="min-w-0 break-words text-xl font-bold leading-tight">
                    {prompt.title}
                  </h4>
                  <span className="font-tech shrink-0 rounded-full border border-[var(--accent)] px-2.5 py-0.5 text-[11px] font-bold tracking-widest text-[var(--accent-bright)]">
                    {prompt.category.toUpperCase()}
                  </span>
                </div>
                <p className="font-tech mt-1.5 text-xs uppercase tracking-wider text-[var(--faint)]">
                  {prompt.niche}
                  {prompt.companyName ? ` · ${prompt.companyName}` : ""} ·{" "}
                  {promptDateLabel(prompt.createdAt)} ·{" "}
                  {prompt.body.length.toLocaleString("pt-BR")} caracteres
                </p>
                <p className="mt-2 line-clamp-3 break-words text-base leading-snug text-[var(--dim)]">
                  {prompt.body.replace(/^#\s*/, "")}
                </p>
                {confirmDeleteId === prompt.id ? (
                  <div className="mt-auto pt-4">
                    <p className="text-base font-semibold text-[var(--coral)]">
                      Excluir este prompt da biblioteca?
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => deletePrompt.mutate(prompt.id)}
                        disabled={deletePrompt.isPending}
                        aria-label={`Confirmar exclusão de ${prompt.title}`}
                        className="min-h-12 rounded-xl bg-[var(--coral)] px-3 text-base font-bold text-[#2a0d08] disabled:opacity-50"
                      >
                        {deletePrompt.isPending ? "Excluindo…" : "Excluir"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-12 rounded-xl border border-[var(--border)] px-3 text-base font-bold text-[var(--text)]"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-auto grid grid-cols-3 gap-2 pt-4">
                    <button
                      type="button"
                      onClick={() => reopenPrompt(prompt)}
                      aria-label={`Reabrir ${prompt.title}`}
                      className="min-h-12 min-w-0 rounded-xl bg-[var(--accent)] px-2 text-base font-bold text-[var(--on-accent)]"
                    >
                      Reabrir
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          prompt.body,
                          () => {
                            setLibraryCopiedId(prompt.id);
                          window.setTimeout(
                            () =>
                              setLibraryCopiedId((id) =>
                                id === prompt.id ? null : id,
                              ),
                            2500,
                          );
                          },
                          setLibraryCopyError,
                        )
                      }
                      aria-label={`Copiar ${prompt.title}`}
                      className="min-h-12 min-w-0 rounded-xl border border-[var(--accent)] px-2 text-base font-bold text-[var(--accent-bright)]"
                    >
                      {libraryCopiedId === prompt.id ? "Copiado ✓" : "Copiar"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(prompt.id)}
                      aria-label={`Excluir ${prompt.title}`}
                      className="min-h-12 min-w-0 rounded-xl border border-[var(--border)] px-2 text-base font-bold text-[var(--coral)]"
                    >
                      Excluir
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/**
 * Seção Criação: estúdio de imagens e vídeos para os sites, sem
 * nenhuma chave e sem cadastro.
 *
 * IMAGEM gera dentro do painel por uma cadeia de fontes gratuitas
 * sem chave (se uma falhar, outra tenta sozinha na mesma tocada). O
 * campo livre em pt-BR é a descrição principal — só ele já basta —
 * e nicho/tipo/estilo/formato são apoio opcional. Há limite diário
 * do próprio painel (padrão 30/dia, configurável, vira à meia-noite
 * de São Paulo) e galeria salva que sobrevive a atualizar a página.
 * "Remover fundo" recorta no próprio aparelho e troca a imagem da
 * galeria pelo PNG transparente (quadriculado); se falhar, a
 * original fica e o aviso explica. Foto própria também recorta no
 * aparelho e baixa o PNG, sem salvar nada no banco.
 *
 * VÍDEO: o Google Flow não tem API para ligar no painel, então aqui
 * se monta o prompt profissional e o botão "Copiar prompt e abrir o
 * Flow" copia e abre o Flow para colar lá, com os créditos grátis
 * do dia. O Chris voa e pousa centralizado no cabeçalho desta seção,
 * igual em Prompts, falando a frase gravada dele para a Criação
 * (voz-criacao.mp3, 10.1s, sem legenda; tocar nele repete).
 *
 * Todo o formulário vive em App, então trocar de seção e voltar não
 * perde seleções nem prompts montados.
 */

type Creation = ApiResponse<typeof api, "getCreationState">["creations"][number];

/** Foto própria do recorte sem fundo; vive em App para não sumir ao trocar de seção. */
interface OwnPhotoState {
  file: File;
  originalUrl: string;
  resultUrl: string | null;
  fileName: string;
}

function CreationNicheGrid({
  idPrefix,
  nicheId,
  customNiche,
  onSelect,
  onCustomChange,
}: {
  idPrefix: string;
  nicheId: string | null;
  customNiche: string;
  onSelect: (id: string) => void;
  onCustomChange: (value: string) => void;
}) {
  return (
    <>
      <div
        className="mt-4 grid grid-cols-2 gap-2 min-[560px]:grid-cols-3 lg:grid-cols-4"
        role="group"
        aria-label="Nicho da empresa"
      >
        {NICHE_SPECS.map((spec) => {
          const active = nicheId === spec.id;
          return (
            <button
              key={spec.id}
              type="button"
              onClick={() => onSelect(spec.id)}
              aria-pressed={active}
              className={`flex min-h-[4.5rem] min-w-0 flex-col items-start justify-center rounded-xl border px-3 py-2.5 text-left transition-colors ${
                active
                  ? "border-[var(--accent)] bg-[rgba(245,185,66,0.12)] shadow-[0_0_16px_rgba(245,185,66,0.25)]"
                  : "border-[var(--border)] bg-[var(--surface2)]"
              }`}
            >
              <span
                className={`flex w-full items-center justify-between gap-2 text-base font-bold leading-tight sm:text-lg ${
                  active ? "text-[var(--accent-bright)]" : "text-[var(--text)]"
                }`}
              >
                <span className="min-w-0 break-words">{spec.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-sm font-black text-[var(--on-accent)]"
                  >
                    ✓
                  </span>
                )}
              </span>
              <span className="mt-0.5 text-sm leading-snug text-[var(--dim)]">
                {spec.tagline}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onSelect("outro")}
          aria-pressed={nicheId === "outro"}
          className={`flex min-h-[4.5rem] min-w-0 flex-col items-start justify-center rounded-xl border border-dashed px-3 py-2.5 text-left transition-colors ${
            nicheId === "outro"
              ? "border-[var(--accent)] bg-[rgba(245,185,66,0.12)] shadow-[0_0_16px_rgba(245,185,66,0.25)]"
              : "border-[var(--border)] bg-[var(--surface2)]"
          }`}
        >
          <span
            className={`flex w-full items-center justify-between gap-2 text-base font-bold leading-tight sm:text-lg ${
              nicheId === "outro" ? "text-[var(--accent-bright)]" : "text-[var(--text)]"
            }`}
          >
            <span>Outro</span>
            {nicheId === "outro" && (
              <span
                aria-hidden="true"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-sm font-black text-[var(--on-accent)]"
              >
                ✓
              </span>
            )}
          </span>
          <span className="mt-0.5 text-sm leading-snug text-[var(--dim)]">
            Digite o nicho
          </span>
        </button>
      </div>
      {nicheId === "outro" && (
        <div className="mt-3 max-w-md">
          <PromptTextField
            id={`${idPrefix}-nicho-outro`}
            label="Qual é o nicho?"
            value={customNiche}
            onChange={onCustomChange}
            placeholder="Ex.: loja de materiais de construção"
            maxLength={80}
          />
        </div>
      )}
    </>
  );
}

function CreationChipGroup({
  label,
  ariaLabel,
  options,
  value,
  onChange,
}: {
  label: string;
  ariaLabel: string;
  options: Array<{ id: string; label: string }>;
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <>
      <p className="font-tech mt-5 text-xs uppercase tracking-widest text-[var(--dim)]">
        {label}
      </p>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={ariaLabel}>
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(option.id)}
            aria-pressed={value === option.id}
            className={`min-h-11 rounded-full border px-4 text-base font-semibold transition-colors ${
              value === option.id
                ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                : "border-[var(--border)] bg-[var(--surface2)] text-[var(--text)]"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </>
  );
}

function CreationCardGroup({
  label,
  ariaLabel,
  options,
  value,
  onChange,
}: {
  label: string;
  ariaLabel: string;
  options: Array<{ id: string; label: string; detail: string }>;
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <>
      <p className="font-tech mt-5 text-xs uppercase tracking-widest text-[var(--dim)]">
        {label}
      </p>
      <div
        className="mt-2 grid grid-cols-2 gap-2 min-[560px]:grid-cols-3"
        role="group"
        aria-label={ariaLabel}
      >
        {options.map((option) => {
          const active = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onChange(option.id)}
              aria-pressed={active}
              className={`flex min-h-[4rem] min-w-0 flex-col items-start justify-center rounded-xl border px-3 py-2.5 text-left transition-colors ${
                active
                  ? "border-[var(--accent)] bg-[rgba(245,185,66,0.12)] shadow-[0_0_16px_rgba(245,185,66,0.25)]"
                  : "border-[var(--border)] bg-[var(--surface2)]"
              }`}
            >
              <span
                className={`text-base font-bold leading-tight ${
                  active ? "text-[var(--accent-bright)]" : "text-[var(--text)]"
                }`}
              >
                {option.label}
              </span>
              <span className="mt-0.5 text-sm leading-snug text-[var(--dim)]">
                {option.detail}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

/** Recorta o centro da imagem para a proporção do formato escolhido. */
async function cropBlobToFormat(blob: Blob, format: ImageFormat): Promise<Blob> {
  const ratios: Record<ImageFormat, number> = {
    "16:9": 16 / 9,
    "4:5": 4 / 5,
    "1:1": 1,
    "9:16": 9 / 16,
  };
  const ratio = ratios[format];
  const bitmap = await createImageBitmap(blob);
  try {
    const sourceRatio = bitmap.width / bitmap.height;
    let width = bitmap.width;
    let height = bitmap.height;
    if (sourceRatio > ratio) width = Math.round(bitmap.height * ratio);
    else height = Math.round(bitmap.width / ratio);
    const x = Math.round((bitmap.width - width) / 2);
    const y = Math.round((bitmap.height - height) / 2);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas indisponível");
    ctx.drawImage(bitmap, x, y, width, height, 0, 0, width, height);
    const cropped = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.92),
    );
    if (!cropped || cropped.size === 0) throw new Error("recorte vazio");
    return cropped;
  } finally {
    bitmap.close();
  }
}

/**
 * Comprime/redimensiona a imagem gerada no aparelho antes de salvar a
 * versão final: a galeria mora no próprio banco do painel (base64, sem
 * serviço de arquivos de fora — era ele que bloqueava publicar o painel),
 * então cada imagem precisa ficar leve. Foto vira JPEG de até 1280px;
 * PNG transparente (fundo removido) fica PNG de até 1024px. Se a versão
 * comprimida não ficar menor que a original, a original é mantida.
 */
async function compressBlobForGallery(
  blob: Blob,
  transparent: boolean,
): Promise<{ blob: Blob; contentType: "image/png" | "image/jpeg" | "image/webp" }> {
  const originalType =
    blob.type === "image/png" || blob.type === "image/webp"
      ? blob.type
      : "image/jpeg";
  const bitmap = await createImageBitmap(blob);
  try {
    const maxSide = transparent ? 1024 : 1280;
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas indisponível");
    ctx.drawImage(bitmap, 0, 0, width, height);
    const compressed = await new Promise<Blob | null>((resolve) =>
      transparent
        ? canvas.toBlob(resolve, "image/png")
        : canvas.toBlob(resolve, "image/jpeg", 0.87),
    );
    if (!compressed || compressed.size === 0) throw new Error("compressão vazia");
    if (compressed.size >= blob.size && scale === 1) {
      return { blob, contentType: originalType };
    }
    return {
      blob: compressed,
      contentType: transparent ? "image/png" : "image/jpeg",
    };
  } finally {
    bitmap.close();
  }
}

function CriacaoSection({
  form,
  onFormChange,
  ownPhoto,
  onOwnPhotoChange,
}: {
  form: CreationFormState;
  onFormChange: (value: CreationFormState) => void;
  ownPhoto: OwnPhotoState | null;
  onOwnPhotoChange: (value: OwnPhotoState | null) => void;
}) {
  const queryClient = useQueryClient();
  const [limitOpen, setLimitOpen] = useState(false);
  const [limitInput, setLimitInput] = useState<string | null>(null);
  const [limitMessage, setLimitMessage] = useState<string | null>(null);
  const [limitError, setLimitError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [generateNotice, setGenerateNotice] = useState<string | null>(null);
  const [processing, setProcessing] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [flowNotice, setFlowNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [galleryError, setGalleryError] = useState<string | null>(null);
  // Foto própria: processada só no aparelho, nunca salva no banco.
  // O estado vive em App, então trocar de seção e voltar não perde a foto.
  const [ownPhotoBusy, setOwnPhotoBusy] = useState<string | null>(null);
  const [ownPhotoError, setOwnPhotoError] = useState<string | null>(null);
  const [generateStartedAt, setGenerateStartedAt] = useState<number | null>(null);
  const [generateElapsed, setGenerateElapsed] = useState(0);
  const nicheRef = useRef<HTMLDivElement | null>(null);
  const galleryRef = useRef<HTMLDivElement | null>(null);

  const creationState = useQuery({
    queryKey: ["creation"],
    queryFn: () => api.getCreationState({}),
  });
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["creation"] });
  const data = creationState.data;

  const patch = (partial: Partial<CreationFormState>) =>
    onFormChange({ ...form, ...partial });

  // Mudou a descrição/nicho/ajustes depois de montar o prompt? O prompt
  // montado fica velho e geraria a imagem errada — então ele limpa e o
  // GERAR IMAGEM remonta sozinho com os dados novos.
  const patchImageInputs = (partial: Partial<CreationFormState>) =>
    onFormChange({ ...form, ...partial, imagePrompt: "", videoPrompt: "" });
  const patchVideoInputs = (partial: Partial<CreationFormState>) =>
    onFormChange({ ...form, ...partial, videoPrompt: "" });

  const errorMessage = (error: unknown, fallback: string) =>
    error instanceof Error && error.message ? error.message : fallback;

  const saveLimit = useMutation({
    mutationFn: (limit: number) => api.setDailyImageLimit({ limit }),
    onSuccess: (_data, limit) => {
      invalidate();
      setLimitInput(null);
      setLimitError(null);
      setLimitMessage(`Limite ajustado para ${limit} imagens por dia ✓`);
    },
    onError: (error) =>
      setLimitError(errorMessage(error, "Não consegui salvar o limite. Tente de novo.")),
  });

  const deleteCreation = useMutation({
    mutationFn: (creationId: number) => api.deleteCreation({ creationId }),
    onSuccess: () => {
      invalidate();
      setConfirmDeleteId(null);
      setGalleryError(null);
    },
    onError: (error) =>
      setGalleryError(errorMessage(error, "Não consegui excluir essa imagem. Tente de novo.")),
  });

  const nicheLabel = () =>
    creationNicheLabel(form.nicheId, form.customNiche, (id) =>
      nicheSpecById(id)?.label ?? null,
    );

  /** Escrever só no campo livre já basta; nicho é apoio opcional. */
  const requireSomething = (): boolean => {
    if (form.imageFreeText.trim() || form.nicheId) {
      if (form.nicheId === "outro" && !form.customNiche.trim() && !form.imageFreeText.trim()) {
        setFormError("Digite o nicho no campo “Outro” ou escreva o que você quer na imagem.");
        nicheRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        return false;
      }
      setFormError(null);
      return true;
    }
    setFormError(
      "Escreva o que você quer na imagem no campo em destaque — ou escolha um nicho aqui embaixo.",
    );
    nicheRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    return false;
  };

  const requireVideoNiche = (): boolean => {
    if (!form.nicheId && !form.videoDescription.trim()) {
      setFormError("Escolha um nicho ou descreva a cena do vídeo.");
      nicheRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }
    if (form.nicheId === "outro" && !form.customNiche.trim() && !form.videoDescription.trim()) {
      setFormError("Digite o nicho no campo “Outro” ou descreva a cena do vídeo.");
      nicheRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }
    setFormError(null);
    return true;
  };

  const mountImagePrompt = () => {
    if (!requireSomething()) return;
    patch({ imagePrompt: buildImagePrompt(form) });
    setGenerateError(null);
    setGenerateNotice(null);
  };

  /**
   * Pós-processamento no aparelho depois de gerar (sempre roda):
   * - Uma das fontes grátis só entrega imagem quadrada; quando ela é a
   *   que responde e o formato escolhido não é quadrado, recorta o
   *   centro para o formato certo antes de mostrar na galeria.
   * - Com "Remover fundo" ligado, remove o fundo e troca o arquivo da
   *   galeria pelo PNG transparente.
   * - Comprime/redimensiona a versão final, porque a galeria mora no
   *   próprio banco do painel (sem serviço de arquivos de fora, para o painel
   *   poder ser publicado/compartilhado) e cada imagem precisa ser leve.
   * Se o processamento falhar, a imagem original fica na galeria e o
   * aviso explica — a geração nunca se perde.
   */
  const processCreation = async (
    creation: Creation,
    opts: { removeBackground: boolean; format: ImageFormat },
  ) => {
    const needsCrop = creation.provider === "ovh" && opts.format !== "1:1";
    setProcessing(
      opts.removeBackground
        ? "Removendo o fundo da imagem…"
        : needsCrop
          ? "Ajustando a imagem para o formato escolhido…"
          : "Salvando a imagem na galeria…",
    );
    try {
      const response = await fetch(creation.imageUrl);
      if (!response.ok) throw new Error("download falhou");
      let blob = await response.blob();
      let engine: "ia" | "recorte" | null = null;
      if (needsCrop) {
        blob = await cropBlobToFormat(blob, opts.format);
      }
      if (opts.removeBackground) {
        const removed = await removeBackgroundSmart(blob, (message) =>
          setProcessing(message),
        );
        blob = removed.blob;
        engine = removed.engine;
      }
      const compressed = await compressBlobForGallery(
        blob,
        opts.removeBackground,
      );
      setProcessing("Salvando a imagem final na galeria…");
      await api.replaceCreationImage({
        creationId: creation.id,
        dataBase64: await blobToBase64(compressed.blob),
        contentType: compressed.contentType,
        transparent: opts.removeBackground,
      });
      invalidate();
      setGenerateNotice(
        opts.removeBackground
          ? engine === "ia"
            ? "Imagem criada com fundo removido ✓ PNG transparente salvo na galeria, pronto para o site."
            : "Imagem criada e fundo removido com o recorte simples ✓ PNG transparente salvo na galeria."
          : "Imagem criada e salva na galeria ✓",
      );
    } catch {
      setGenerateNotice(
        opts.removeBackground
          ? "Imagem criada e salva na galeria ✓ Só não consegui remover o fundo dessa vez — a imagem original ficou guardada."
          : "Imagem criada e salva na galeria ✓",
      );
    } finally {
      setProcessing(null);
      window.setTimeout(() => {
        galleryRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
    }
  };

  const generate = useMutation({
    mutationFn: (args: {
      niche: string;
      imageType: string;
      style: string;
      format: ImageFormat;
      prompt: string;
      removeBackground: boolean;
    }) =>
      api.generateImage({
        niche: args.niche,
        imageType: args.imageType,
        style: args.style,
        format: args.format,
        prompt: args.prompt,
      }),
    onSuccess: (result, args) => {
      setGenerateStartedAt(null);
      invalidate();
      if (!result.ok || !result.creation) {
        setGenerateNotice(null);
        setGenerateError(result.error);
        return;
      }
      setGenerateError(null);
      const needsCrop =
        result.creation.provider === "ovh" && args.format !== "1:1";
      // Sempre pós-processa no aparelho (recorte quando preciso, fundo
      // removido quando ligado e compressão para a galeria ficar leve
      // no banco do painel); o aviso final confirma o salvamento.
      setGenerateNotice(
        args.removeBackground
          ? `Imagem criada (${result.state.usedToday} de ${result.state.dailyLimit} hoje). Agora vou remover o fundo…`
          : needsCrop
            ? `Imagem criada (${result.state.usedToday} de ${result.state.dailyLimit} hoje). Ajustando o formato…`
            : `Imagem criada (${result.state.usedToday} de ${result.state.dailyLimit} hoje). Salvando na galeria…`,
      );
      void processCreation(result.creation, {
        removeBackground: args.removeBackground,
        format: args.format,
      });
    },
    onError: (error) => {
      setGenerateStartedAt(null);
      setGenerateNotice(null);
      setGenerateError(
        errorMessage(
          error,
          "A geração falhou no caminho. Confira a conexão e tente de novo — nenhuma imagem foi contada no limite.",
        ),
      );
    },
  });

  // Cronômetro da geração: a fonte grátis é lenta (pode levar cerca de
  // um minuto) e a tela precisa mostrar que está trabalhando, não travada.
  useEffect(() => {
    if (generateStartedAt === null) {
      setGenerateElapsed(0);
      return;
    }
    const tick = () =>
      setGenerateElapsed(Math.floor((Date.now() - generateStartedAt) / 1000));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [generateStartedAt]);

  const generateImage = () => {
    if (!requireSomething()) return;
    let prompt = form.imagePrompt.trim() || buildImagePrompt(form);
    if (!form.imagePrompt.trim()) patch({ imagePrompt: prompt });
    if (form.removeBackground && !prompt.includes("plain solid white background")) {
      prompt = `${prompt} ${REMOVE_BG_SUFFIX}`;
      patch({ imagePrompt: prompt });
    }
    setGenerateError(null);
    setGenerateNotice(null);
    setGenerateStartedAt(Date.now());
    const typeLabel =
      IMAGE_TYPES.find((item) => item.id === form.imageType)?.label ?? form.imageType;
    const styleLabel =
      IMAGE_STYLES.find((item) => item.id === form.imageStyle)?.label ?? form.imageStyle;
    generate.mutate({
      niche: nicheLabel(),
      imageType: typeLabel,
      style: styleLabel,
      format: form.imageFormat,
      prompt,
      removeBackground: form.removeBackground,
    });
  };

  const mountVideoPrompt = () => {
    if (!requireVideoNiche()) return;
    patch({ videoPrompt: buildVideoPrompt(form) });
    setFlowNotice(null);
  };

  const copyText = async (text: string, key: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyError(null);
      setCopied(key);
      window.setTimeout(() => setCopied((current) => (current === key ? null : current)), 2500);
      return true;
    } catch {
      setCopyError(
        "Não consegui copiar automaticamente. Toque no texto do prompt, selecione tudo e copie manualmente.",
      );
      return false;
    }
  };

  /**
   * Botão do Flow: copia o prompt (montando antes, se preciso) e abre
   * o Flow na mesma tocada — o link é de verdade, então o navegador
   * não bloqueia. O aviso diz para colar lá.
   */
  const copyPromptForFlow = (event?: { preventDefault: () => void }) => {
    let prompt = form.videoPrompt.trim();
    if (!prompt) {
      if (!requireVideoNiche()) {
        // Sem nicho/descrição não abre o Flow vazio: fica e mostra o aviso.
        event?.preventDefault();
        return;
      }
      prompt = buildVideoPrompt(form);
      patch({ videoPrompt: prompt });
    }
    suppressNextReentryReset();
    void copyText(prompt, "video-prompt").then((ok) => {
      setFlowNotice(
        ok
          ? "Prompt copiado — cola lá no Flow e aperta gerar."
          : "O Flow abriu, mas a cópia automática falhou: volta aqui, copia o prompt e cola lá.",
      );
    });
  };

  const submitLimit = () => {
    const value = Number(limitInput ?? data?.dailyLimit ?? 30);
    if (!Number.isInteger(value) || value < 1 || value > 1000) {
      setLimitError("O limite precisa ser um número inteiro entre 1 e 1.000 imagens por dia.");
      return;
    }
    setLimitError(null);
    setLimitMessage(null);
    saveLimit.mutate(value);
  };

  const onOwnPhotoChosen = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setOwnPhotoError("Esse arquivo não é uma imagem. Escolha uma foto do aparelho.");
      return;
    }
    setOwnPhotoError(null);
    if (ownPhoto) {
      URL.revokeObjectURL(ownPhoto.originalUrl);
      if (ownPhoto.resultUrl) URL.revokeObjectURL(ownPhoto.resultUrl);
    }
    onOwnPhotoChange({
      file,
      originalUrl: URL.createObjectURL(file),
      resultUrl: null,
      fileName: file.name.replace(/\.[^.]+$/, "") || "foto",
    });
  };

  const removeOwnPhotoBackground = async () => {
    if (!ownPhoto) return;
    const file = ownPhoto.file;
    setOwnPhotoError(null);
    setOwnPhotoBusy("Removendo o fundo da sua foto…");
    try {
      const { blob } = await removeBackgroundSmart(file, (message) =>
        setOwnPhotoBusy(message),
      );
      if (ownPhoto.resultUrl) URL.revokeObjectURL(ownPhoto.resultUrl);
      onOwnPhotoChange({ ...ownPhoto, resultUrl: URL.createObjectURL(blob) });
    } catch {
      setOwnPhotoError(
        "Não consegui remover o fundo dessa foto. Tente uma foto com o fundo mais limpo e o assunto bem visível.",
      );
    } finally {
      setOwnPhotoBusy(null);
    }
  };

  const usedToday = data?.usedToday ?? 0;
  const dailyLimit = data?.dailyLimit ?? 30;
  const remaining = data?.remainingToday ?? dailyLimit;
  const limitReached = Boolean(data) && remaining <= 0;
  const creations = data?.creations ?? [];
  const busy = generate.isPending || processing !== null;

  return (
    <section aria-label="Criação" className="mx-auto w-full min-w-0 max-w-5xl">
      {/* Chris voa e pousa centralizado no cabeçalho, falando a frase
          gravada da Criação sem legenda; tocar nele repete. Sem título,
          subtítulo nem parágrafo abaixo dele — ele já fala tudo no
          áudio (mesmo padrão limpo de Prompts): as abas Imagem/Vídeo
          vêm logo abaixo do pouso, sem buraco. */}
      <ChrisSectionHeader phraseKey="criacao-intro" sectionLabel="Criação" />

      {/* Modo: imagem ou vídeo — logo abaixo do Chris centralizado. */}
      <div
        className="hud-frame mt-4 flex gap-1.5 p-1.5"
        role="group"
        aria-label="Modo de criação"
      >
        {(
          [
            { id: "imagem", label: "IMAGEM" },
            { id: "video", label: "VÍDEO" },
          ] as const
        ).map((mode) => {
          const active = form.mode === mode.id;
          return (
            <button
              key={mode.id}
              type="button"
              onClick={() => {
                setCopyError(null);
                patch({ mode: mode.id });
              }}
              aria-pressed={active}
              className={`font-orbitron min-h-14 min-w-0 flex-1 rounded-[10px] px-2 text-base font-black tracking-wider transition-colors sm:text-lg ${
                active
                  ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-[0_0_18px_rgba(245,185,66,0.35)]"
                  : "text-[var(--dim)]"
              }`}
            >
              {mode.label}
            </button>
          );
        })}
      </div>

      {form.mode === "imagem" && (
        <>
          {/* Contador do limite diário + ajuste */}
          <div className="hud-frame mt-4 p-3 min-[400px]:p-4 sm:p-5" role="status">
            {creationState.isPending ? (
              <p className="text-base text-[var(--dim)]">Carregando o estúdio…</p>
            ) : creationState.isError ? (
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-base font-semibold text-[var(--coral)]">
                  Não consegui carregar o contador e a galeria.
                </p>
                <button
                  type="button"
                  onClick={() => creationState.refetch()}
                  className="min-h-11 rounded-xl border border-[var(--accent)] px-5 font-bold text-[var(--accent-bright)]"
                >
                  Tentar de novo
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                  <p className="font-orbitron text-lg font-bold tracking-wider text-[var(--accent-bright)]">
                    {usedToday} de {dailyLimit} imagens hoje
                  </p>
                  <p className="font-tech text-xs uppercase tracking-widest text-[var(--faint)]">
                    {limitReached
                      ? "Limite de hoje atingido · renova à meia-noite"
                      : `Restam ${remaining} hoje · renova à meia-noite`}
                  </p>
                </div>
                <div
                  className="mt-3 h-3 overflow-hidden rounded-full border border-[var(--border)] bg-[var(--surface2)]"
                  role="progressbar"
                  aria-label="Imagens geradas hoje"
                  aria-valuemin={0}
                  aria-valuemax={dailyLimit}
                  aria-valuenow={usedToday}
                >
                  <div
                    className={`h-full rounded-full transition-all ${
                      limitReached ? "bg-[var(--coral)]" : "bg-[var(--accent)]"
                    }`}
                    style={{
                      width: `${Math.min(100, dailyLimit > 0 ? (usedToday / dailyLimit) * 100 : 0)}%`,
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setLimitOpen((open) => !open)}
                  aria-expanded={limitOpen}
                  className="mt-2 min-h-11 px-1 text-sm font-semibold text-[var(--dim)] underline decoration-dotted underline-offset-4"
                >
                  Ajustar limite diário
                </button>
                {limitOpen && (
                  <div className="mt-1">
                    <p className="text-sm leading-snug text-[var(--dim)]">
                      Trava de segurança sua: quantas imagens o painel deixa gerar por
                      dia. Vira à meia-noite (horário de São Paulo).
                    </p>
                    {limitError && (
                      <p role="alert" className="mt-2 text-base font-semibold text-[var(--coral)]">
                        {limitError}
                      </p>
                    )}
                    {limitMessage && (
                      <p role="status" className="mt-2 text-base font-semibold text-[var(--mint)]">
                        {limitMessage}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap items-end gap-2">
                      <div className="min-w-0 flex-1 sm:max-w-[12rem]">
                        <label
                          htmlFor="limite-diario"
                          className="font-tech text-xs uppercase tracking-widest text-[var(--dim)]"
                        >
                          Imagens por dia
                        </label>
                        <input
                          id="limite-diario"
                          {...FIELDS.setDailyImageLimit.limit}
                          type="number"
                          inputMode="numeric"
                          value={limitInput ?? String(dailyLimit)}
                          onChange={(e) => setLimitInput(e.target.value)}
                          className="mt-1 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface2)] px-4 text-base text-[var(--text)]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={submitLimit}
                        disabled={saveLimit.isPending}
                        className="min-h-12 rounded-xl border border-[var(--accent)] px-5 text-base font-bold text-[var(--accent-bright)] disabled:opacity-50"
                      >
                        {saveLimit.isPending ? "Salvando…" : "Salvar limite"}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Criador de imagem */}
          <div ref={nicheRef} className="hud-frame mt-4 scroll-mt-4 p-3 min-[400px]:p-4 sm:p-5">
            <h3 className="font-orbitron text-base font-bold tracking-wider text-[var(--accent-bright)] sm:text-lg">
              1 · O QUE VOCÊ QUER NA IMAGEM?
            </h3>
            <label htmlFor="criacao-texto-livre" className="sr-only">
              O que você quer na imagem
            </label>
            <textarea
              id="criacao-texto-livre"
              value={form.imageFreeText}
              onChange={(e) => patchImageInputs({ imageFreeText: e.target.value })}
              placeholder="Ex.: hambúrguer artesanal com queijo derretendo, fundo escuro"
              maxLength={400}
              rows={3}
              className="mt-3 w-full min-w-0 resize-y rounded-xl border-2 border-[var(--accent)] bg-[var(--surface2)] px-4 py-3 text-lg font-semibold leading-snug text-[var(--text)] shadow-[0_0_18px_rgba(245,185,66,0.2)] placeholder:font-normal placeholder:text-[var(--faint)]"
            />
            <p className="mt-1.5 text-sm leading-snug text-[var(--dim)]">
              Escreva do seu jeito, em português. Só esse campo já basta para gerar — o
              nicho e os ajustes aqui embaixo são apoio opcional.
            </p>

            <p className="font-tech mt-5 text-xs uppercase tracking-widest text-[var(--dim)]">
              Nicho (opcional — ajuda a cena)
            </p>
            <CreationNicheGrid
              idPrefix="criacao-imagem"
              nicheId={form.nicheId}
              customNiche={form.customNiche}
              onSelect={(id) => {
                setFormError(null);
                patchImageInputs({ nicheId: form.nicheId === id ? null : id });
              }}
              onCustomChange={(value) => patchImageInputs({ customNiche: value })}
            />
            {formError && (
              <p role="alert" className="mt-3 text-base font-semibold text-[var(--coral)]">
                {formError}
              </p>
            )}

            <CreationCardGroup
              label="Tipo de imagem para o site"
              ariaLabel="Tipo de imagem"
              options={IMAGE_TYPES}
              value={form.imageType}
              onChange={(id) => patchImageInputs({ imageType: id })}
            />
            <CreationChipGroup
              label="Estilo"
              ariaLabel="Estilo da imagem"
              options={IMAGE_STYLES}
              value={form.imageStyle}
              onChange={(id) => patchImageInputs({ imageStyle: id })}
            />
            <CreationChipGroup
              label="Formato"
              ariaLabel="Formato da imagem"
              options={IMAGE_FORMATS}
              value={form.imageFormat}
              onChange={(id) => patchImageInputs({ imageFormat: id as ImageFormat })}
            />

            <div className="mt-5">
              <PromptToggle
                label="Remover fundo"
                description="Depois de gerar, o fundo sai e vira PNG transparente, pronto para usar no site (produto ou personagem recortado). Na primeira vez o motor de recorte baixa no aparelho e pode demorar um pouco."
                checked={form.removeBackground}
                onChange={(value) =>
                  patch({
                    removeBackground: value,
                    // Desligou: tira o pedido de fundo branco do prompt montado.
                    imagePrompt: value
                      ? form.imagePrompt
                      : form.imagePrompt.replace(REMOVE_BG_SUFFIX, "").trim(),
                  })
                }
              />
            </div>

            <button
              type="button"
              onClick={mountImagePrompt}
              className="mt-4 min-h-14 w-full rounded-xl border border-[var(--accent)] px-4 text-base font-bold text-[var(--accent-bright)]"
            >
              Montar prompt
            </button>

            <div className="mt-4">
              <label
                htmlFor="criacao-prompt-imagem"
                className="font-tech text-xs uppercase tracking-widest text-[var(--dim)]"
              >
                Prompt da imagem (pode editar)
              </label>
              <textarea
                id="criacao-prompt-imagem"
                {...FIELDS.generateImage.prompt}
                value={form.imagePrompt}
                onChange={(e) => patch({ imagePrompt: e.target.value })}
                placeholder="Escreva o que você quer e aperte Montar prompt — ou aperte GERAR IMAGEM direto."
                rows={6}
                className="font-tech mt-1 w-full min-w-0 resize-y rounded-xl border border-[var(--border)] bg-[#070a10] p-4 text-[13px] leading-relaxed text-[var(--text)] placeholder:text-[var(--faint)] sm:text-sm"
              />
              <p className="mt-1 text-sm text-[var(--dim)]">
                {form.imagePrompt.length.toLocaleString("pt-BR")} de 2.048 caracteres ·
                sua descrição entra como principal e o resto completa em inglês, que os
                modelos entendem melhor. Já pede foto real, sem texto nem logo. Se mudar a
                descrição, o nicho ou os ajustes, o prompt remonta sozinho ao gerar.
              </p>
            </div>

            {generateError && (
              <p role="alert" className="mt-3 text-base font-semibold leading-snug text-[var(--coral)]">
                {generateError}
              </p>
            )}
            {generateNotice && (
              <p role="status" className="mt-3 text-base font-semibold leading-snug text-[var(--mint)]">
                {generateNotice}
              </p>
            )}
            {processing && (
              <p role="status" className="mt-3 flex items-center gap-2 text-base font-semibold text-[var(--accent-bright)]">
                <span aria-hidden="true" className="pulse-dot inline-block h-2.5 w-2.5 rounded-full bg-[var(--accent)]" />
                {processing}
              </p>
            )}

            <button
              type="button"
              onClick={generateImage}
              disabled={busy || limitReached}
              className="font-orbitron mt-4 min-h-16 w-full rounded-xl bg-[var(--accent)] px-4 text-[clamp(1.125rem,5vw,1.5rem)] font-black tracking-wider text-[var(--on-accent)] shadow-[0_0_28px_rgba(245,185,66,0.4)] transition-opacity disabled:opacity-50"
            >
              {generate.isPending
                ? "GERANDO IMAGEM…"
                : processing
                  ? "REMOVENDO O FUNDO…"
                  : "GERAR IMAGEM"}
            </button>
            <p className="mt-2 text-center text-sm leading-snug text-[var(--dim)]">
              {generate.isPending
                ? `Gerando… ${Math.floor(generateElapsed / 60)}:${String(generateElapsed % 60).padStart(2, "0")} · a fonte grátis pode levar cerca de 1 minuto e, se uma fonte falhar, outra tenta sozinha. Não feche o painel.`
                : limitReached
                  ? `Limite de hoje atingido (${usedToday} de ${dailyLimit}). Renova à meia-noite — ou aumente o limite no contador aqui em cima.`
                  : `Grátis, sem cadastro · conta 1 do limite de hoje (${usedToday} de ${dailyLimit}) · pode gerar várias seguidas, cada uma leva cerca de 1 minuto`}
            </p>
          </div>

          {/* Foto própria: remover fundo sem salvar no banco */}
          <div className="hud-frame mt-4 p-3 min-[400px]:p-4 sm:p-5">
            <h3 className="font-orbitron text-base font-bold tracking-wider text-[var(--accent-bright)] sm:text-lg">
              REMOVER FUNDO DA MINHA FOTO
            </h3>
            <p className="mt-1 text-sm leading-snug text-[var(--dim)]">
              Envie uma foto do aparelho (produto, pessoa, logo) e baixe o PNG
              transparente. O recorte acontece no seu aparelho — a foto não é salva no
              painel.
            </p>
            <label
              htmlFor="criacao-foto-propria"
              onClick={suppressNextReentryReset}
              className="mt-4 flex min-h-14 w-full cursor-pointer items-center justify-center rounded-xl border border-dashed border-[var(--accent)] px-4 text-center text-base font-bold text-[var(--accent-bright)]"
            >
              {ownPhoto ? "Trocar a foto" : "Enviar foto do aparelho"}
            </label>
            <input
              id="criacao-foto-propria"
              type="file"
              accept="image/*"
              className="sr-only"
              aria-label="Enviar foto do aparelho para remover o fundo"
              onChange={(e) => {
                onOwnPhotoChosen(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
            />
            {ownPhotoError && (
              <p role="alert" className="mt-3 text-base font-semibold leading-snug text-[var(--coral)]">
                {ownPhotoError}
              </p>
            )}
            {ownPhoto && (
              <>
                <div className="mt-4 grid gap-3 min-[560px]:grid-cols-2">
                  <figure className="min-w-0">
                    <img
                      src={ownPhoto.originalUrl}
                      alt="Sua foto original"
                      className="aspect-[4/3] w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface2)] object-contain"
                    />
                    <figcaption className="font-tech mt-1.5 text-center text-xs uppercase tracking-widest text-[var(--faint)]">
                      Original
                    </figcaption>
                  </figure>
                  <figure className="min-w-0">
                    {ownPhoto.resultUrl ? (
                      <img
                        src={ownPhoto.resultUrl}
                        alt="Sua foto com o fundo removido, PNG transparente"
                        className="checkerboard aspect-[4/3] w-full min-w-0 rounded-xl border border-[var(--border)] object-contain"
                      />
                    ) : (
                      <div className="checkerboard flex aspect-[4/3] w-full items-center justify-center rounded-xl border border-dashed border-[var(--border)] px-4 text-center text-base text-[var(--dim)]">
                        O recorte transparente aparece aqui
                      </div>
                    )}
                    <figcaption className="font-tech mt-1.5 text-center text-xs uppercase tracking-widest text-[var(--faint)]">
                      Sem fundo (PNG transparente)
                    </figcaption>
                  </figure>
                </div>
                {ownPhotoBusy && (
                  <p role="status" className="mt-3 flex items-center gap-2 text-base font-semibold text-[var(--accent-bright)]">
                    <span aria-hidden="true" className="pulse-dot inline-block h-2.5 w-2.5 rounded-full bg-[var(--accent)]" />
                    {ownPhotoBusy}
                  </p>
                )}
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => void removeOwnPhotoBackground()}
                    disabled={ownPhotoBusy !== null}
                    className="font-orbitron min-h-14 rounded-xl bg-[var(--accent)] px-4 text-base font-black tracking-wider text-[var(--on-accent)] shadow-[0_0_20px_rgba(245,185,66,0.35)] disabled:opacity-50"
                  >
                    {ownPhotoBusy ? "REMOVENDO…" : "REMOVER FUNDO"}
                  </button>
                  {ownPhoto.resultUrl ? (
                    <a
                      href={ownPhoto.resultUrl}
                      download={`${ownPhoto.fileName}-sem-fundo.png`}
                      className="flex min-h-14 items-center justify-center rounded-xl border border-[var(--accent)] px-4 text-center text-base font-bold text-[var(--accent-bright)]"
                    >
                      Baixar PNG transparente
                    </a>
                  ) : (
                    <span className="flex min-h-14 items-center justify-center rounded-xl border border-[var(--border)] px-4 text-center text-base font-semibold text-[var(--faint)]">
                      Baixar PNG transparente
                    </span>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Galeria */}
          <div ref={galleryRef} className="mt-10 scroll-mt-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h3 className="font-orbitron text-lg font-bold tracking-wider text-[var(--accent-bright)]">
                GALERIA
              </h3>
              {creations.length > 0 && (
                <p className="font-tech text-xs uppercase tracking-widest text-[var(--faint)]">
                  {creations.length}{" "}
                  {creations.length === 1 ? "imagem salva" : "imagens salvas"} · ficam mesmo
                  atualizando a página
                </p>
              )}
            </div>
            {copyError && (
              <p role="alert" className="mt-3 text-base font-semibold text-[var(--coral)]">
                {copyError}
              </p>
            )}
            {galleryError && (
              <p role="alert" className="mt-3 text-base font-semibold text-[var(--coral)]">
                {galleryError}
              </p>
            )}
            {creationState.isPending ? (
              <p className="mt-6 text-center text-lg text-[var(--dim)]">
                Carregando sua galeria…
              </p>
            ) : creations.length === 0 ? (
              <div className="hud-frame mt-6 flex flex-col items-center px-4 py-12 text-center sm:py-16">
                <span className="flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-[var(--border)] text-[var(--accent)]">
                  <CriacaoIcon className="h-8 w-8" />
                </span>
                <p className="font-orbitron mt-4 text-lg font-bold tracking-wider text-[var(--accent-bright)]">
                  Nenhuma imagem aqui ainda
                </p>
                <p className="mt-2 max-w-md text-base text-[var(--dim)]">
                  Escreva o que você quer na imagem aqui em cima e aperte GERAR IMAGEM.
                  Cada imagem criada fica salva nesta galeria, pronta para baixar e usar
                  no site.
                </p>
              </div>
            ) : (
              <ul className="mt-6 grid items-stretch gap-3 min-[560px]:grid-cols-2 lg:grid-cols-3">
                {creations.map((creation: Creation) => {
                  const extension =
                    creation.contentType === "image/png"
                      ? "png"
                      : creation.contentType === "image/webp"
                        ? "webp"
                        : "jpg";
                  return (
                    <li key={creation.id} className="hud-frame flex min-w-0 flex-col p-3">
                      <img
                        src={creation.imageUrl}
                        alt={`Imagem de ${creation.niche} (${creation.imageType}) gerada para site${creation.transparent ? ", com fundo removido" : ""}`}
                        loading="lazy"
                        className={`aspect-[4/3] w-full min-w-0 rounded-xl border border-[var(--border)] ${
                          creation.transparent
                            ? "checkerboard object-contain"
                            : "bg-[var(--surface2)] object-cover"
                        }`}
                      />
                      <div className="flex items-start justify-between gap-2 pt-3">
                        <h4 className="min-w-0 break-words text-lg font-bold leading-tight">
                          {creation.niche}
                        </h4>
                        <span className="font-tech shrink-0 rounded-full bg-[var(--mint)] px-2.5 py-0.5 text-[11px] font-bold tracking-widest text-[#06251a]">
                          {creation.transparent ? "PNG SEM FUNDO" : "GRÁTIS"}
                        </span>
                      </div>
                      <p className="font-tech mt-1 text-xs uppercase tracking-wider text-[var(--faint)]">
                        {creation.imageType} · {creation.style} · {creation.format} ·{" "}
                        {promptDateLabel(creation.createdAt)}
                      </p>
                      <p className="mt-2 line-clamp-3 break-words text-sm leading-snug text-[var(--dim)]">
                        {creation.prompt}
                      </p>
                      {confirmDeleteId === creation.id ? (
                        <div className="mt-auto pt-4">
                          <p className="text-base font-semibold text-[var(--coral)]">
                            Excluir esta imagem da galeria?
                          </p>
                          <div className="mt-2 grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => deleteCreation.mutate(creation.id)}
                              disabled={deleteCreation.isPending}
                              aria-label={`Confirmar exclusão da imagem de ${creation.niche}`}
                              className="min-h-12 rounded-xl bg-[var(--coral)] px-3 text-base font-bold text-[#2a0d08] disabled:opacity-50"
                            >
                              {deleteCreation.isPending ? "Excluindo…" : "Excluir"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-12 rounded-xl border border-[var(--border)] px-3 text-base font-bold text-[var(--text)]"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-auto grid grid-cols-3 gap-2 pt-4">
                          <a
                            href={creation.imageUrl}
                            download={`criacao-${creation.id}.${extension}`}
                            aria-label={`Baixar imagem de ${creation.niche}`}
                            className="flex min-h-12 min-w-0 items-center justify-center rounded-xl bg-[var(--accent)] px-2 text-center text-base font-bold text-[var(--on-accent)]"
                          >
                            Baixar
                          </a>
                          <button
                            type="button"
                            onClick={() => void copyText(creation.prompt, `creation-${creation.id}`)}
                            aria-label={`Copiar prompt da imagem de ${creation.niche}`}
                            className="min-h-12 min-w-0 rounded-xl border border-[var(--accent)] px-2 text-base font-bold text-[var(--accent-bright)]"
                          >
                            {copied === `creation-${creation.id}` ? "Copiado ✓" : "Copiar prompt"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(creation.id)}
                            aria-label={`Excluir imagem de ${creation.niche}`}
                            className="min-h-12 min-w-0 rounded-xl border border-[var(--border)] px-2 text-base font-bold text-[var(--coral)]"
                          >
                            Excluir
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}

      {form.mode === "video" && (
        <>
          <div ref={nicheRef} className="hud-frame mt-4 scroll-mt-4 p-3 min-[400px]:p-4 sm:p-5">
            <h3 className="font-orbitron text-base font-bold tracking-wider text-[var(--accent-bright)] sm:text-lg">
              1 · ESCOLHA O NICHO
            </h3>
            <p className="mt-1 text-sm text-[var(--dim)]">
              A cena do vídeo já nasce certa para esse ramo.
            </p>
            <CreationNicheGrid
              idPrefix="criacao-video"
              nicheId={form.nicheId}
              customNiche={form.customNiche}
              onSelect={(id) => {
                setFormError(null);
                patchImageInputs({ nicheId: form.nicheId === id ? null : id });
              }}
              onCustomChange={(value) => patchImageInputs({ customNiche: value })}
            />
            {formError && (
              <p role="alert" className="mt-3 text-base font-semibold text-[var(--coral)]">
                {formError}
              </p>
            )}

            <CreationCardGroup
              label="Cena do vídeo"
              ariaLabel="Cena do vídeo"
              options={VIDEO_SCENES}
              value={form.videoScene}
              onChange={(id) => patchVideoInputs({ videoScene: id })}
            />
            <CreationChipGroup
              label="Movimento de câmera"
              ariaLabel="Movimento de câmera"
              options={VIDEO_CAMERAS}
              value={form.videoCamera}
              onChange={(id) => patchVideoInputs({ videoCamera: id })}
            />
            <CreationChipGroup
              label="Duração e formato"
              ariaLabel="Duração e formato do vídeo"
              options={[
                { id: "16:9", label: "8s · 16:9 (site)" },
                { id: "9:16", label: "8s · 9:16 (reels/stories)" },
              ]}
              value={form.videoFormat}
              onChange={(id) => patchVideoInputs({ videoFormat: id as "16:9" | "9:16" })}
            />

            <div className="mt-5">
              <PromptTextField
                id="criacao-video-descricao"
                label="Descrição da empresa/cena (opcional)"
                value={form.videoDescription}
                onChange={(value) => patchVideoInputs({ videoDescription: value })}
                placeholder="Ex.: hamburgueria preta e laranja, smash burger saindo da chapa com queijo derretendo"
                maxLength={400}
                multiline
              />
            </div>

            <button
              type="button"
              onClick={mountVideoPrompt}
              className="font-orbitron mt-4 min-h-16 w-full rounded-xl bg-[var(--accent)] px-4 text-[clamp(1.125rem,5vw,1.5rem)] font-black tracking-wider text-[var(--on-accent)] shadow-[0_0_28px_rgba(245,185,66,0.4)]"
            >
              MONTAR PROMPT DE VÍDEO
            </button>

            <div className="mt-4">
              <label
                htmlFor="criacao-prompt-video"
                className="font-tech text-xs uppercase tracking-widest text-[var(--dim)]"
              >
                Prompt do vídeo para o Flow (em inglês — pode editar)
              </label>
              <textarea
                id="criacao-prompt-video"
                value={form.videoPrompt}
                onChange={(e) => patch({ videoPrompt: e.target.value })}
                placeholder="Escolha o nicho e aperte MONTAR PROMPT DE VÍDEO — ou escreva o seu aqui."
                maxLength={2048}
                rows={7}
                className="font-tech mt-1 w-full min-w-0 resize-y rounded-xl border border-[var(--border)] bg-[#070a10] p-4 text-[13px] leading-relaxed text-[var(--text)] placeholder:text-[var(--faint)] sm:text-sm"
              />
              <p className="mt-1 text-sm text-[var(--dim)]">
                Já inclui câmera, luz, duração/formato e o negative prompt contra rosto
                torto e texto embaralhado.
              </p>
            </div>
            {copyError && (
              <p role="alert" className="mt-2 text-base font-semibold text-[var(--coral)]">
                {copyError}
              </p>
            )}
            {flowNotice && (
              <p role="status" className="mt-2 text-base font-semibold text-[var(--mint)]">
                {flowNotice}
              </p>
            )}
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <a
                href="https://labs.google/flow"
                target="_blank"
                rel="noreferrer"
                onClick={(e) => copyPromptForFlow(e)}
                className="font-orbitron flex min-h-14 items-center justify-center rounded-xl bg-[var(--accent)] px-4 text-center text-base font-black tracking-wider text-[var(--on-accent)] shadow-[0_0_20px_rgba(245,185,66,0.35)]"
              >
                Copiar prompt e abrir o Flow
              </a>
              <button
                type="button"
                onClick={() => {
                  let prompt = form.videoPrompt.trim();
                  if (!prompt) {
                    if (!requireVideoNiche()) return;
                    prompt = buildVideoPrompt(form);
                    patch({ videoPrompt: prompt });
                  }
                  void copyText(prompt, "video-prompt");
                }}
                className="min-h-14 rounded-xl border border-[var(--accent)] px-4 text-base font-bold text-[var(--accent-bright)]"
              >
                {copied === "video-prompt" ? "Copiado ✓" : "Só copiar prompt"}
              </button>
            </div>
            <p className="mt-3 text-sm leading-snug text-[var(--dim)]">
              Lembrete do grátis no Flow: 50 créditos de vídeo/dia (cerca de 5 clipes Veo
              Lite de 8s), 20 imagens/dia do Nano Banana 3 e até 400/dia dos modelos
              menores. Gastou os créditos de hoje, amanhã renova.
            </p>
          </div>
        </>
      )}
    </section>
  );
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function App() {
  const queryClient = useQueryClient();
  // Every page open/reload starts ready for a new prospecting: wipe
  // the already-delivered leads (automatic capture and a finished
  // queue result, card included) before loading state, so no old list
  // flashes on screen. A queue request still pending or in progress
  // survives the wipe and its list appears when delivered. Leads then
  // stay on screen for the whole session — switching sections never
  // clears them; only opening/reloading/re-entering does.
  const [sessionReady, setSessionReady] = useState(false);
  const resetDone = useRef(false);
  useEffect(() => {
    if (resetDone.current) return;
    resetDone.current = true;
    api
      .resetCapture({})
      .catch(() => undefined)
      .finally(() => setSessionReady(true));
  }, []);
  const state = useQuery({
    queryKey: ["state"],
    queryFn: () => api.getState({}),
    enabled: sessionReady,
    // Fila do Chris: enquanto o pedido está pendente ou em andamento,
    // consulta o estado a cada poucos segundos para a lista aparecer
    // sozinha quando for entregue — sem atualizar a página.
    refetchInterval: (query) => {
      const queue = query.state.data?.queue;
      return queue && (queue.status === "pending" || queue.status === "in_progress")
        ? 4000
        : false;
    },
  });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });

  const [segment, setSegment] = useState("");
  const [city, setCity] = useState("");
  const [onlyNoOwnSite, setOnlyNoOwnSite] = useState(true);
  const [onlyMobile, setOnlyMobile] = useState(false);
  const [status, setStatus] = useState<PanelStatus>("PRONTO");
  const [giantWord, setGiantWord] = useState("PRONTO");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [chrisLine, setChrisLine] = useState<string | null>(null);
  const [showDataInfo, setShowDataInfo] = useState(false);
  // Active panel section: session-only state, NEVER persisted (no
  // localStorage/sessionStorage, no hash/URL, nothing on the server),
  // always initialised to Prospectar on every page load. Switching
  // sections only swaps the main area — every state above (and the two
  // below) survives the switch, and the reload wipe is not triggered.
  // Re-entering the panel without a real reload (the shell keeping the
  // page alive / restoring it from cache) is forced back to Prospectar
  // by the re-entry effect below selectSection.
  const [section, setSection] = useState<PanelSection>("prospectar");
  const sectionRef = useRef<PanelSection>("prospectar");
  const [promptsQuery, setPromptsQuery] = useState("");
  const [promptsCategory, setPromptsCategory] = useState<PromptCategory>("Todos");
  // Gerador de prompts: formulário e prompt gerado vivem aqui para
  // sobreviver à troca de seção (a biblioteca salva fica no banco).
  const [promptForm, setPromptForm] = useState<PromptFormState>(DEFAULT_PROMPT_FORM);
  const [generatedPrompt, setGeneratedPrompt] = useState<GeneratedPrompt | null>(null);
  // Estúdio de Criação: formulário inteiro aqui para sobreviver à
  // troca de seção (chaves, contador e galeria ficam no banco).
  const [creationForm, setCreationForm] =
    useState<CreationFormState>(DEFAULT_CREATION_FORM);
  const [ownPhoto, setOwnPhoto] = useState<OwnPhotoState | null>(null);
  const wordTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const greetingToken = useRef(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const segmentInputRef = useRef<HTMLInputElement | null>(null);
  const now = useClock();

  const data = state.data;

  const stopWords = () => {
    if (wordTimer.current) clearInterval(wordTimer.current);
    wordTimer.current = null;
  };

  const cycleWords = (words: string[]) => {
    stopWords();
    let i = 0;
    setGiantWord(words[0] ?? "BUSCA");
    wordTimer.current = setInterval(() => {
      i = (i + 1) % words.length;
      setGiantWord(words[i] ?? "BUSCA");
    }, 900);
  };

  /**
   * Fila do Chris: grava o pedido no banco do espaço (nicho, cidade e
   * os filtros marcados) e o painel passa a consultar o estado
   * sozinho; quando a lista for entregue, os leads aparecem nos cards
   * com o selo. Um pedido novo substitui o anterior (pendente ou
   * resultado) — regra do servidor. É o único caminho de prospecção:
   * botão PROSPECTAR AGORA e voz caem aqui.
   */
  const createQueue = useMutation({
    mutationFn: (args: {
      segment: string;
      city: string;
      onlyNoOwnSite: boolean;
      onlyMobile: boolean;
    }) => api.createProspectRequest(args),
    onSuccess: (_result, args) => {
      invalidate();
      setError(null);
      setNotice(null);
      setChrisLine(
        `Pedido enviado — o Chris vai prospectar ${args.segment} em ${args.city} e a lista aparece aqui.`,
      );
      if (sectionRef.current === "prospectar") {
        setStatus("FALANDO");
        setGiantWord("FILA");
        playChrisPhrase("prospectando", () => {
          setStatus("PRONTO");
          setGiantWord("PRONTO");
        });
      }
    },
    onError: () => {
      setError("Não consegui enviar o pedido. Confira a conexão e tente de novo.");
    },
  });

  const clearQueue = useMutation({
    mutationFn: () => api.clearProspectQueue({}),
    onSuccess: () => {
      invalidate();
      setNotice(null);
      setChrisLine(null);
    },
    onError: () => setError("Não consegui limpar o pedido. Tente de novo."),
  });

  const startQueue = (
    seg: string,
    cid: string,
    opts?: { fromVoice?: boolean; line?: string },
  ) => {
    const s = seg.trim();
    const c = cid.trim();
    if (!s || !c) {
      setFormError("Preencha o nicho e a cidade para prospectar.");
      return;
    }
    setFormError(null);
    setError(null);
    setNotice(null);
    if (!opts?.fromVoice) {
      greetingToken.current += 1;
      try {
        recognitionRef.current?.abort?.();
      } catch {
        // already stopped
      }
      recognitionRef.current = null;
    }
    if (opts?.line) setChrisLine(opts.line);
    createQueue.mutate({
      segment: s,
      city: c,
      onlyNoOwnSite,
      onlyMobile,
    });
  };

  // Queue transitions observed while the panel is open: the result
  // (or error) announces itself in the caption/giant word and, in the
  // Prospectar section, with the recorded phrase — never on first
  // load (a finished result is cleared on open; a pending one simply
  // shows its queue card until it delivers).
  const queue = data?.queue ?? null;
  const prevQueueRef = useRef<{ id: number; status: string } | null>(null);
  useEffect(() => {
    const prev = prevQueueRef.current;
    prevQueueRef.current = queue ? { id: queue.id, status: queue.status } : null;
    if (!queue || !prev || prev.id !== queue.id || prev.status === queue.status) {
      return;
    }
    const wasActive = prev.status === "pending" || prev.status === "in_progress";
    if (!wasActive) return;
    if (queue.status === "in_progress") {
      setChrisLine(
        `O Chris está prospectando ${queue.segment} em ${queue.city} pra você…`,
      );
      return;
    }
    if (queue.status === "error") {
      setChrisLine(
        `O Chris não conseguiu prospectar ${queue.segment} em ${queue.city} dessa vez.`,
      );
      if (sectionRef.current === "prospectar") {
        stopWords();
        setStatus("PRONTO");
        setGiantWord("ATENÇÃO");
      }
      return;
    }
    if (queue.status === "completed") {
      const summary =
        queue.leadCount > 0
          ? `O Chris prospectou ${queue.segment} em ${queue.city} e achou ${queue.leadCount} leads. Dá uma olhada.`
          : `O Chris prospectou ${queue.segment} em ${queue.city}, mas não achou leads dessa vez.`;
      setChrisLine(summary);
      setNotice(
        queue.leadCount > 0
          ? `${queue.leadCount} leads prospectados pelo Chris · ${queue.segment} em ${queue.city}`
          : null,
      );
      if (sectionRef.current !== "prospectar") return;
      setStatus("FALANDO");
      cycleWords(
        queue.leadCount > 0
          ? ["ACHEI", String(queue.leadCount), "LEADS"]
          : ["NENHUM", "LEAD"],
      );
      playChrisPhrase(
        queue.leadCount > 0 ? "achei-leads" : "nenhum-lead",
        () => {
          stopWords();
          setStatus("PRONTO");
          setGiantWord("PRONTO");
        },
        { captionBeatMs: 2700 },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue?.id, queue?.status]);

  const toggleApproached = useMutation({
    mutationFn: (args: { leadId: number; approached: boolean }) => api.toggleApproached(args),
    onSuccess: invalidate,
    onError: () => setError("Não consegui salvar a marcação. Tente de novo."),
  });

  /** End a voice round with a clear caption; never opens the keyboard. */
  const endVoice = (message: string) => {
    recognitionRef.current = null;
    setStatus("PRONTO");
    setGiantWord("PRONTO");
    setChrisLine(message);
  };

  /**
   * Only when the browser truly can't listen (no recognition support or
   * microphone permission denied): explain in the caption and bring the
   * fields into view, without focusing them or popping the keyboard.
   */
  const voiceFallback = (message: string) => {
    recognitionRef.current = null;
    setStatus("FALANDO");
    setGiantWord("SEM MIC");
    setChrisLine(message);
    // The recorded "sem-microfone" phrase speaks the exact caption;
    // tapping Chris while it plays interrupts back to PRONTO.
    playChrisPhrase("sem-microfone", () => {
      setStatus("PRONTO");
      setGiantWord("PRONTO");
    });
    segmentInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  /**
   * Listen for the command (or just the missing piece), showing what was
   * heard in the caption as it arrives. Understands tolerant phrasing via
   * parseVoiceCommand; asks again for whatever is missing; retries once
   * on silence/network errors instead of dropping to the keyboard.
   */
  const listenForCommand = (
    token: number,
    expect: VoiceExpect,
    partial: { segment: string | null; city: string | null },
    attempt: number,
  ) => {
    if (token !== greetingToken.current) return;
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Recognition = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Recognition) {
      voiceFallback(
        SEM_MICROFONE_LINE,
      );
      return;
    }
    const prompt =
      expect === "city"
        ? `Ouvi ${partial.segment}. Ouvindo… fala a cidade.`
        : expect === "segment"
          ? `Ouvi ${partial.city}. Ouvindo… fala o nicho.`
          : "Ouvindo… fala o nicho e a cidade.";
    let rec: SpeechRecognitionLike;
    try {
      rec = new Recognition();
    } catch {
      voiceFallback(
        SEM_MICROFONE_LINE,
      );
      return;
    }
    rec.lang = "pt-BR";
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 3;
    recognitionRef.current = rec;
    setStatus("OUVINDO");
    setGiantWord("OUVINDO");
    setChrisLine(prompt);
    setError(null);
    let handled = false;

    /**
     * Silence/unheard speech: Chris says the recorded "nao-ouvi" phrase
     * out loud (FALANDO status, phrase as caption) and only then listens
     * again, respecting the existing one-retry limit. On the final
     * attempt he ends with the caption instead of inviting a retry he
     * won't listen to — unless finalKey names a closing phrase (the
     * microphone itself failed, so "sem-microfone" speaks).
     */
    const retryOrEnd = (
      retryLine: string,
      endLine: string,
      opts?: { retryKey?: ChrisPhraseKey | null; finalKey?: ChrisPhraseKey },
    ) => {
      if (token !== greetingToken.current) return;
      if (attempt < 1) {
        const key = opts?.retryKey === undefined ? "nao-ouvi" : opts.retryKey;
        setChrisLine(retryLine);
        if (key) {
          setStatus("FALANDO");
          setGiantWord("DE NOVO?");
          playChrisPhrase(key, () =>
            listenForCommand(token, expect, partial, attempt + 1),
          );
        } else {
          setTimeout(() => listenForCommand(token, expect, partial, attempt + 1), 600);
        }
      } else {
        endVoice(endLine);
        if (opts?.finalKey) {
          setStatus("FALANDO");
          setGiantWord("SEM MIC");
          playChrisPhrase(opts.finalKey, () => {
            setStatus("PRONTO");
            setGiantWord("PRONTO");
          });
        }
      }
    };

    const processHeard = (transcript: string) => {
      // Voice always queues the request; a spoken "pede pro Muse
      // prospectar" prefix is stripped before parsing niche/city.
      const cleaned = stripQueueIntent(transcript);
      const { command } = bestVoiceCommand([cleaned], expect);
      const seg = command.segment ?? partial.segment;
      const cid = command.city ?? partial.city;
      if (seg && cid) {
        setSegment(seg);
        setCity(cid);
        startQueue(seg, cid, {
          fromVoice: true,
          line: `Ouvi: “${chrisText(transcript)}” — O Chris vai prospectar ${seg} em ${cid}…`,
        });
        return;
      }
      if (seg) {
        setSegment(seg);
        const ask = `Ouvi ${seg}. E em qual cidade?`;
        setStatus("FALANDO");
        setGiantWord("CIDADE?");
        setChrisLine(ask);
        // Caption + fixed recorded phrase out loud, then listen again.
        playChrisPhrase("qual-cidade", () =>
          listenForCommand(token, "city", { segment: seg, city: null }, 0),
        );
        return;
      }
      if (cid) {
        setCity(cid);
        const ask = `Ouvi ${cid}. Qual nicho você quer prospectar?`;
        setStatus("FALANDO");
        setGiantWord("NICHO?");
        setChrisLine(ask);
        playChrisPhrase("qual-nicho", () =>
          listenForCommand(token, "segment", { segment: null, city: cid }, 0),
        );
        return;
      }
      if (attempt < 1) {
        const ask = `Ouvi: “${chrisText(transcript)}”. ${NAO_OUVI_LINE}`;
        setStatus("FALANDO");
        setGiantWord("DE NOVO?");
        setChrisLine(ask);
        playChrisPhrase("nao-ouvi", () =>
          listenForCommand(token, expect, partial, attempt + 1),
        );
      } else {
        endVoice(
          `Ouvi: “${chrisText(transcript)}”, mas não entendi. Toque em mim para tentar de novo ou digita o nicho e a cidade.`,
        );
      }
    };

    rec.onresult = (event) => {
      if (token !== greetingToken.current || handled) return;
      let interim = "";
      const finals: string[] = [];
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result) continue;
        if (result.isFinal) {
          for (let j = 0; j < result.length; j++) {
            const alt = result[j]?.transcript?.trim();
            if (alt) finals.push(alt);
          }
        } else {
          interim += result[0]?.transcript ?? "";
        }
      }
      if (finals.length > 0) {
        handled = true;
        recognitionRef.current = null;
        const { transcript } = bestVoiceCommand(finals, expect);
        setChrisLine(`Ouvi: “${chrisText(transcript)}”`);
        processHeard(transcript);
      } else if (interim.trim()) {
        setChrisLine(`Ouvi: “${chrisText(interim.trim())}”`);
      }
    };
    rec.onerror = (event) => {
      if (token !== greetingToken.current || handled) return;
      handled = true;
      recognitionRef.current = null;
      const kind = event.error ?? "";
      if (kind === "not-allowed" || kind === "service-not-allowed") {
        voiceFallback(
          SEM_MICROFONE_LINE,
        );
      } else if (kind === "no-speech" || kind === "aborted") {
        retryOrEnd(
          NAO_OUVI_LINE,
          "Não ouvi nada. Toque em mim para tentar de novo ou digita o nicho e a cidade.",
        );
      } else if (kind === "network") {
        retryOrEnd(
          `A escuta falhou na rede. ${NAO_OUVI_LINE}`,
          "A escuta falhou na rede. Toque em mim para tentar de novo ou digita o nicho e a cidade.",
        );
      } else {
        retryOrEnd(
          NAO_OUVI_LINE,
          "Não consegui ouvir agora. Toque em mim para tentar de novo ou digita o nicho e a cidade.",
        );
      }
    };
    rec.onend = () => {
      if (token !== greetingToken.current || handled) return;
      handled = true;
      recognitionRef.current = null;
      retryOrEnd(
        NAO_OUVI_LINE,
        "Não ouvi nada. Toque em mim para tentar de novo ou digita o nicho e a cidade.",
      );
    };
    // Small pause so the greeting's tail doesn't feed the microphone.
    setTimeout(() => {
      if (token !== greetingToken.current || handled) return;
      try {
        rec.start();
      } catch {
        if (handled) return;
        handled = true;
        recognitionRef.current = null;
        retryOrEnd(
          "Não consegui abrir o microfone. Tentando de novo…",
          SEM_MICROFONE_LINE,
          { retryKey: null, finalKey: "sem-microfone" },
        );
      }
    }, 350);
  };

  /** Stop Chris mid-speech or mid-listen and go back to PRONTO. */
  const interruptChris = () => {
    greetingToken.current += 1;
    try {
      recognitionRef.current?.abort?.();
    } catch {
      // already stopped
    }
    recognitionRef.current = null;
    stopChrisPhrase();
    stopWords();
    setChrisLine(null);
    setStatus("PRONTO");
    setGiantWord("PRONTO");
  };

  /**
   * Tapping Chris is the voice command. Idle: he greets out loud, then
   * listens for niche and city and queues the request. Speaking or
   * listening: the tap interrupts him; it never cancels a queued
   * request.
   */
  const tapChris = () => {
    if (status === "FALANDO" || status === "OUVINDO") {
      interruptChris();
      return;
    }
    const token = greetingToken.current + 1;
    greetingToken.current = token;
    setFormError(null);
    setError(null);
    setNotice(null);
    setStatus("FALANDO");
    setGiantWord("OI!");
    setChrisLine(CHRIS_GREETING);
    // The recorded greeting plays exactly as supplied; when it ends (or
    // the safety timer fires), listening opens as before.
    playChrisPhrase("abertura", () => {
      if (token !== greetingToken.current) return;
      listenForCommand(token, "both", { segment: null, city: null }, 0);
    });
  };

  /**
   * Switch the active section without reloading. Leaving Prospectar
   * stops any phrase/listening in progress but never cancels a capture
   * already running; fields, filters and leads stay exactly as they
   * were for the return. This is not a page reload, so the reload wipe
   * does not fire.
   */
  const selectSection = (next: PanelSection) => {
    if (next === section) return;
    if (section === "prospectar") {
      greetingToken.current += 1;
      try {
        recognitionRef.current?.abort?.();
      } catch {
        // already stopped
      }
      recognitionRef.current = null;
      stopChrisPhrase();
      {
        stopWords();
        setStatus("PRONTO");
        setGiantWord("PRONTO");
        // Keep a finished capture's summary waiting; drop stale voice lines.
        setChrisLine((line) =>
          line?.startsWith("O Chris prospectou") ||
          line?.startsWith("Pedido enviado")
          ? line
          : null,
        );
      }
    }
    if (next === "prompts" || next === "criacao") {
      // Inside the nav tap gesture: unlock audio so Chris can speak
      // when he lands in Prompts or Criação, ~1.4s after the click.
      primeChrisPhrase(next === "prompts" ? "prompts-intro" : "criacao-intro");
    }
    sectionRef.current = next;
    setSection(next);
    window.scrollTo(0, 0);
  };

  /**
   * Opening, reloading or re-entering the panel ALWAYS lands on
   * Prospectar — the user's rule. A real reload already does this
   * (`section` initialises to "prospectar" and is never persisted
   * anywhere). The reported bug — leave the panel while in Prompts,
   * come back and still be in Prompts — is the shell keeping this
   * page alive (or restoring it from the back/forward cache) instead
   * of reloading it, so the React state survives the exit. Force
   * Prospectar on every re-entry signal: a persisted `pageshow`
   * (cache restore) and the page becoming visible again after being
   * hidden (left the panel / switched app / locked the screen).
   * Re-entry counts as opening the panel, so it also runs the same
   * cleanup as a reload: already-delivered leads (and the finished
   * queue card) disappear for a new prospecting, while a request
   * still pending or in progress stays in the queue. Fields, filters
   * and the prompt form stay exactly as they were, any
   * phrase/listening stops, and a running request is never cancelled.
   * Switching sections inside the open panel never clears anything.
   */
  const wasHiddenRef = useRef(false);
  useEffect(() => {
    const resetToProspectar = () => {
      greetingToken.current += 1;
      try {
        recognitionRef.current?.abort?.();
      } catch {
        // already stopped
      }
      recognitionRef.current = null;
      stopChrisPhrase();
      sectionRef.current = "prospectar";
      setSection("prospectar");
      {
        stopWords();
        setStatus("PRONTO");
        setGiantWord("PRONTO");
        // The delivered result is gone on re-entry, so its summary
        // goes too; a still-queued request keeps its "Pedido
        // enviado" line.
        setNotice(null);
        setChrisLine((line) =>
          line?.startsWith("Pedido enviado") ? line : null,
        );
      }
      // Same cleanup as opening/reloading, without flashing the old
      // list on return: drop the delivered leads/finished card from
      // the screen now (a pending/in-progress request and only its
      // own rows stay), then wipe them on the server and refetch.
      const current =
        queryClient.getQueryData<ApiResponse<typeof api, "getState">>([
          "state",
        ]);
      if (current) {
        const activeQueue =
          current.queue &&
          (current.queue.status === "pending" ||
            current.queue.status === "in_progress")
            ? current.queue
            : null;
        const keptLeads = activeQueue
          ? current.leads.filter((lead) => lead.requestId === activeQueue.id)
          : [];
        queryClient.setQueryData(["state"], {
          ...current,
          leads: keptLeads,
          totalLeads: keptLeads.length,
          approachedCount: keptLeads.filter((lead) => lead.approached).length,
          noSiteCount: keptLeads.filter(
            (lead) => lead.siteType !== "site_proprio",
          ).length,
          queue: activeQueue,
        });
      }
      api
        .resetCapture({})
        .catch(() => undefined)
        .finally(() => {
          void queryClient.invalidateQueries({ queryKey: ["state"] });
        });
      window.scrollTo(0, 0);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        wasHiddenRef.current = true;
        return;
      }
      if (document.visibilityState === "visible" && wasHiddenRef.current) {
        wasHiddenRef.current = false;
        if (Date.now() < suppressReentryResetUntil) {
          suppressReentryResetUntil = 0;
          return;
        }
        resetToProspectar();
      }
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) resetToProspectar();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [status]);

  // Fresh load: start on Prospectar and ignore/clear any stale section
  // marker an older build or the shell might have left behind (hash or
  // storage). This build never writes one; the section lives only in
  // the open session's state.
  useEffect(() => {
    sectionRef.current = "prospectar";
    setSection("prospectar");
    try {
      if (["#prospectar", "#prompts", "#criacao"].includes(window.location.hash)) {
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}`,
        );
      }
      for (const key of [
        "painel-jarvis-coleta:section",
        "prospecta-chris:section",
        "prospecta-chris-section",
      ]) {
        window.localStorage.removeItem(key);
        window.sessionStorage.removeItem(key);
      }
    } catch {
      // storage/history unavailable; the in-session state already
      // starts on Prospectar, which is what matters
    }
  }, []);

  // Escape closes the "Sobre os dados" box.
  useEffect(() => {
    if (!showDataInfo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowDataInfo(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showDataInfo]);

  // Preload the recorded phrases so tapping Chris plays instantly.
  useEffect(() => {
    try {
      preloadChrisPhrases();
    } catch {
      // audio unsupported; the tap still opens listening
    }
  }, []);

  // Leaving the page stops any speech or listening in progress.
  useEffect(() => {
    return () => {
      greetingToken.current += 1;
      try {
        recognitionRef.current?.abort?.();
      } catch {
        // already stopped
      }
      stopChrisPhrase();
    };
  }, []);

  const copyMessage = async (lead: Lead) => {
    try {
      await navigator.clipboard.writeText(outreachMessage(lead));
      setCopiedId(lead.id);
      setTimeout(() => setCopiedId((id) => (id === lead.id ? null : id)), 2000);
    } catch {
      setError("Não consegui copiar automaticamente. Toque e segure na mensagem do WhatsApp para copiar.");
    }
  };

  const { visibleLeads, filtersHidAll } = useMemo(() => {
    const leads = data?.leads ?? [];
    const filtered = leads.filter((lead) => {
      // Leads delivered by the queue always show: they are the
      // list the user asked for, filters only shape the automatic
      // capture.
      if (lead.origin === "muse") return true;
      if (onlyNoOwnSite && lead.siteType === "site_proprio") return false;
      if (onlyMobile && lead.phoneType !== "celular") return false;
      return true;
    });
    // Captured leads must never vanish behind the filters: if the
    // filters would hide every captured lead, show them all anyway
    // with a short warning instead of an empty list.
    if (leads.length > 0 && filtered.length === 0) {
      return { visibleLeads: leads, filtersHidAll: true };
    }
    return { visibleLeads: filtered, filtersHidAll: false };
  }, [data, onlyNoOwnSite, onlyMobile]);

  const clock = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const dateLine = now.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <div className="min-h-screen overflow-x-clip">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      {/* Bottom padding reserves room for the fixed phone navigation bar
          so it never covers content; where the bar sits at the top
          (tablet/desktop), the original padding returns. */}
      <main className="mx-auto w-full min-w-0 max-w-[1600px] px-3 pb-32 min-[400px]:px-4 sm:px-6 lg:px-8 2xl:px-10 [@media(min-width:768px)_and_(min-height:501px)]:pb-10">
        {/* HUD top line */}
        <div className="flex flex-nowrap items-end justify-between gap-x-3 gap-y-1 pt-4">
          <div className="min-w-0">
            <p className="font-orbitron text-[clamp(1.25rem,5vw,1.75rem)] font-bold tracking-wider text-[var(--accent-bright)]">
              {clock}
            </p>
            <p className="font-tech truncate text-[11px] uppercase text-[var(--dim)] min-[400px]:text-xs">{dateLine}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-tech text-xs uppercase tracking-widest text-[var(--faint)]">Status</p>
            <p className="font-orbitron flex items-center justify-end gap-2 text-base font-bold text-[var(--accent)]">
              <span
                aria-hidden="true"
                className={`inline-block h-2.5 w-2.5 rounded-full bg-[var(--accent)] ${status !== "PRONTO" ? "pulse-dot" : ""}`}
              />
              {status}
            </p>
          </div>
        </div>

        {/* Section navigation: fixed at the bottom on phones (thumb
            reach, safe-area aware), at the top on tablet/desktop. */}
        <nav
          aria-label="Seções do painel"
          className="fixed inset-x-3 bottom-safe-offset-3 z-40 min-[400px]:inset-x-4 sm:inset-x-6 [@media(min-width:768px)_and_(min-height:501px)]:static [@media(min-width:768px)_and_(min-height:501px)]:mt-4"
        >
          <div className="hud-frame section-nav-bar mx-auto flex max-w-xl gap-1.5 p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.55)] [@media(min-width:768px)_and_(min-height:501px)]:shadow-none">
            {PANEL_SECTIONS.map(({ id, label, Icon }) => {
              const active = section === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => selectSection(id)}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[10px] px-1 text-[15px] font-bold leading-none transition-colors [@media(min-width:768px)_and_(min-height:501px)]:min-h-12 [@media(min-width:768px)_and_(min-height:501px)]:flex-row [@media(min-width:768px)_and_(min-height:501px)]:gap-2 [@media(min-width:768px)_and_(min-height:501px)]:text-base ${
                    active
                      ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-[0_0_18px_rgba(245,185,66,0.35)]"
                      : "text-[var(--dim)] hover:text-[var(--accent-bright)]"
                  }`}
                >
                  <Icon className="h-6 w-6 shrink-0 [@media(min-width:768px)_and_(min-height:501px)]:h-5 [@media(min-width:768px)_and_(min-height:501px)]:w-5" />
                  <span className="max-w-full truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {section === "prospectar" && (
        <div key="prospectar" className="section-in">
        <div className="mt-2 grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(360px,5fr)_minmax(0,7fr)] xl:gap-8 [@media(orientation:landscape)_and_(max-height:500px)_and_(min-width:640px)]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* Character + giant word */}
        <section aria-label="Prospecta Chris, painel de prospecção" className="min-w-0 pt-2 xl:sticky xl:top-6">
          <Character status={status} onTap={tapChris} />
          <p
            key={giantWord}
            aria-live="polite"
            className="word-in font-orbitron mt-1 max-w-full break-words text-center text-[clamp(1.75rem,min(9vw,12svh),4.5rem)] font-black leading-tight tracking-wide text-[var(--accent-bright)] [text-shadow:0_0_28px_rgba(245,185,66,0.55)]"
          >
            {giantWord}
          </p>
          <p className="font-orbitron mt-2 text-center text-[clamp(0.8rem,3.5vw,1.125rem)] font-bold tracking-[0.18em] text-[var(--accent)] sm:tracking-[0.35em]">
            PROSPECTA CHRIS
          </p>
          <p className="font-tech mt-1 text-center text-xs uppercase tracking-[0.18em] text-[var(--faint)] sm:tracking-[0.3em]">
            Prospecção feita pelo Chris
          </p>
          {chrisLine ? (
            <p
              role="status"
              aria-live="polite"
              className="mx-auto mt-3 w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface2)] px-4 py-3 text-center text-[clamp(1rem,4vw,1.25rem)] font-semibold leading-snug text-[var(--accent-bright)]"
            >
              “{chrisLine}”
            </p>
          ) : (
            <p className="mx-auto mt-3 flex w-fit max-w-full items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface2)] px-4 py-1.5 text-center text-base font-semibold text-[var(--dim)]">
              <span aria-hidden="true" className="pulse-dot inline-block h-2 w-2 rounded-full bg-[var(--accent)]" />
              Toque em mim para falar
            </p>
          )}
        </section>

        <div className="mx-auto w-full min-w-0 max-w-3xl xl:max-w-none">
        {/* Counters */}
        {data && data.totalLeads > 0 && (
          <section aria-label="Resumo dos leads" className="mb-5 grid grid-cols-3 gap-2 text-center">
            {[
              { label: "Leads na tela", value: data.totalLeads },
              { label: "Sem site próprio", value: data.noSiteCount },
              { label: "Já abordados", value: data.approachedCount },
            ].map((item) => (
              <div key={item.label} className="hud-frame min-w-0 px-1 py-3 sm:px-2">
                <p className="font-orbitron text-2xl font-bold text-[var(--accent-bright)]">{item.value}</p>
                <p className="font-tech break-words text-[10px] uppercase tracking-wide text-[var(--dim)] sm:text-[11px] sm:tracking-wider">{item.label}</p>
              </div>
            ))}
          </section>
        )}

        {/* Search form */}
        <section aria-label="Nova prospecção" className="hud-frame min-w-0 p-3 min-[400px]:p-4 sm:p-5">
          <div className="flex flex-wrap gap-2">
            {NICHES.map((niche) => (
              <button
                key={niche}
                type="button"
                onClick={() => setSegment(niche)}
                aria-pressed={segment === niche}
                className={`min-h-11 rounded-full border px-4 text-base font-semibold transition-colors ${
                  segment === niche
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                    : "border-[var(--border)] bg-[var(--surface2)] text-[var(--text)]"
                }`}
              >
                {niche}
              </button>
            ))}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="segmento" className="font-tech text-xs uppercase tracking-widest text-[var(--dim)]">
                Segmento
              </label>
              <input
                id="segmento"
                ref={segmentInputRef}
                {...FIELDS.createProspectRequest.segment}
                value={segment}
                onChange={(e) => setSegment(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !createQueue.isPending)
                    startQueue(segment, city);
                }}
                placeholder="Ex.: farmácia"
                className="mt-1 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface2)] px-4 text-base sm:text-lg text-[var(--text)] placeholder:text-[var(--faint)]"
              />
            </div>
            <div>
              <label htmlFor="cidade" className="font-tech text-xs uppercase tracking-widest text-[var(--dim)]">
                Cidade
              </label>
              <input
                id="cidade"
                {...FIELDS.createProspectRequest.city}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !createQueue.isPending)
                    startQueue(segment, city);
                }}
                placeholder="Ex.: Guarulhos/SP"
                className="mt-1 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface2)] px-4 text-base sm:text-lg text-[var(--text)] placeholder:text-[var(--faint)]"
              />
            </div>
          </div>

          <div className="mt-4 grid gap-3 min-[560px]:grid-cols-2">
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface2)] px-4 py-2">
              <span className="min-w-0 text-base font-semibold">Só sem site próprio</span>
              <input
                type="checkbox"
                checked={onlyNoOwnSite}
                onChange={(e) => setOnlyNoOwnSite(e.target.checked)}
                aria-label="Só sem site próprio"
                className="h-6 w-6 shrink-0 accent-[#f5b942]"
              />
            </label>
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface2)] px-4 py-2">
              <span className="text-base font-semibold">Só celular</span>
              <input
                type="checkbox"
                checked={onlyMobile}
                onChange={(e) => setOnlyMobile(e.target.checked)}
                aria-label="Só celular"
                className="h-6 w-6 shrink-0 accent-[#f5b942]"
              />
            </label>
          </div>

          {formError && (
            <p role="alert" className="mt-3 text-base font-semibold text-[var(--coral)]">
              {formError}
            </p>
          )}

          <button
            type="button"
            onClick={() => startQueue(segment, city)}
            disabled={createQueue.isPending}
            className="font-orbitron mt-4 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 text-[clamp(1rem,4.5vw,1.25rem)] font-black tracking-wider text-[var(--on-accent)] shadow-[0_0_24px_rgba(245,185,66,0.35)] transition-opacity disabled:opacity-50"
          >
            {createQueue.isPending ? "ENVIANDO PEDIDO…" : "PROSPECTAR AGORA"}
          </button>
          <p className="mt-3 text-sm leading-snug text-[var(--dim)]">
            Toque no Chris e fale o nicho e a cidade, ou preencha os campos e aperte
            PROSPECTAR AGORA. O Chris prospecta pra você e a lista aparece aqui em alguns
            minutos. Ao abrir ou atualizar o painel, os leads já prospectados somem para
            uma nova prospecção — mas um pedido ainda na fila continua, e a lista aparece
            quando ficar pronta.
          </p>
        </section>

        {/* Fila do Chris: estado do pedido, sempre um por vez */}
        {queue && (
          <section
            aria-label="Fila de prospecção do Chris"
            className="hud-frame mt-4 min-w-0 p-4"
          >
            <p className="font-orbitron flex items-center gap-2 text-sm font-bold tracking-wider text-[var(--accent-bright)]">
              {(queue.status === "pending" || queue.status === "in_progress") && (
                <span
                  aria-hidden="true"
                  className="pulse-dot inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--accent)]"
                />
              )}
              {queue.status === "pending" && "PEDIDO NA FILA"}
              {queue.status === "in_progress" && "CHRIS PROSPECTANDO"}
              {queue.status === "completed" && "PROSPECTADO PELO CHRIS"}
              {queue.status === "error" && "PEDIDO COM ERRO"}
            </p>
            <p role="status" className="mt-2 text-lg font-semibold leading-snug text-[var(--text)]">
              {queue.status === "pending" &&
                "Pedido enviado — o Chris vai prospectar e a lista aparece aqui."}
              {queue.status === "in_progress" &&
                "O Chris está prospectando pra você — a lista aparece aqui quando ficar pronta."}
              {queue.status === "completed" &&
                (queue.leadCount > 0
                  ? `${queue.leadCount} ${queue.leadCount === 1 ? "lead prospectado" : "leads prospectados"} pelo Chris, nos cards abaixo.`
                  : "O Chris prospectou e não achou leads dessa vez. Tente outro nicho ou cidade.")}
              {queue.status === "error" &&
                (queue.errorMessage
                  ? chrisText(queue.errorMessage)
                  : "O Chris não conseguiu prospectar dessa vez. Tente pedir de novo.")}
            </p>
            <p className="font-tech mt-2 break-words text-xs uppercase tracking-wider text-[var(--dim)]">
              {queue.segment} em {queue.city} · pedido {formatQueueTime(queue.createdAt)}
              {queue.onlyNoOwnSite ? " · só sem site próprio" : ""}
              {queue.onlyMobile ? " · só celular" : ""}
              {queue.status === "in_progress" && queue.startedAt
                ? ` · começou ${formatQueueTime(queue.startedAt)}`
                : ""}
              {queue.status === "completed" && queue.completedAt
                ? ` · entregue ${formatQueueTime(queue.completedAt)}`
                : ""}
            </p>
            {(queue.status === "pending" || queue.status === "in_progress") && (
              <p className="mt-2 text-sm leading-snug text-[var(--dim)]">
                Pode trocar de seção ou fechar e voltar: o pedido continua na fila e a
                lista aparece aqui sozinha. Pedir de novo substitui este pedido.
              </p>
            )}
            <button
              type="button"
              onClick={() => clearQueue.mutate()}
              disabled={clearQueue.isPending}
              className="mt-3 min-h-11 rounded-xl border border-[var(--border)] px-5 text-base font-bold text-[var(--dim)] transition-opacity disabled:opacity-50"
            >
              {clearQueue.isPending
                ? "Limpando…"
                : queue.status === "pending" || queue.status === "in_progress"
                  ? "Cancelar pedido"
                  : queue.status === "completed"
                    ? "Limpar resultado"
                    : "Limpar aviso"}
            </button>
          </section>
        )}
        </div>
        </div>

        {notice && (
          <p role="status" className="hud-frame mt-4 border-[var(--mint)] p-4 text-lg font-semibold text-[var(--mint)]">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="hud-frame mt-4 p-4 text-lg font-semibold text-[var(--coral)]">
            {error}
          </p>
        )}
        {state.isPending && (
          <p className="mt-6 text-center text-lg text-[var(--dim)]">Ligando o painel…</p>
        )}
        {state.isError && (
          <div className="hud-frame mt-4 p-4">
            <p className="text-lg font-semibold text-[var(--coral)]">
              Não consegui carregar os leads.
            </p>
            <button
              type="button"
              onClick={() => state.refetch()}
              className="mt-2 min-h-11 rounded-xl border border-[var(--accent)] px-5 font-bold text-[var(--accent-bright)]"
            >
              Tentar de novo
            </button>
          </div>
        )}

        {/* Leads */}
        {data && (
          <section aria-label="Leads prospectados" className="mt-6">
            <h2 className="font-orbitron text-lg font-bold tracking-wider text-[var(--accent-bright)]">
              LEADS {visibleLeads.length > 0 && `· ${visibleLeads.length}`}
            </h2>
            {data.totalLeads === 0 ? (
              <p className="mt-3 max-w-3xl text-lg text-[var(--dim)]">
                {queue && (queue.status === "pending" || queue.status === "in_progress")
                  ? "Aguardando o Chris prospectar — os leads aparecem aqui sozinhos quando ele entregar."
                  : queue?.status === "completed"
                    ? "Nenhum lead nesse pedido. Escolha outro nicho ou cidade e aperte Prospectar agora."
                    : "Nenhum lead ainda. Escolha um nicho e uma cidade (com a UF ajuda, ex.: Guarulhos/SP) e toque em Prospectar agora — ou fale com o Chris."}
              </p>
            ) : (
              <>
              {filtersHidAll && (
                <p role="status" className="mt-3 max-w-3xl text-base font-semibold text-[var(--accent-bright)]">
                  Os filtros esconderiam todos os {data.totalLeads} leads —
                  mostrando todos mesmo assim.
                </p>
              )}
              <ul className="mt-3 grid items-stretch gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {visibleLeads.map((lead) => (
                  <li
                    key={lead.id}
                    className={`hud-frame flex min-w-0 flex-col p-3 min-[400px]:p-4 ${lead.approached ? "opacity-55" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="min-w-0 break-words text-xl font-bold leading-tight [overflow-wrap:anywhere]">{lead.name}</h3>
                      <span className="font-orbitron shrink-0 rounded-lg border border-[var(--border)] px-2 py-1 text-sm font-bold text-[var(--accent-bright)]">
                        {lead.score}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <span
                        className={`font-tech rounded-full px-3 py-1 text-xs font-bold tracking-wider ${
                          lead.siteType === "sem_site"
                            ? "bg-[var(--accent)] text-[var(--on-accent)]"
                            : lead.siteType === "rede_social"
                              ? "border border-[var(--accent)] text-[var(--accent-bright)]"
                              : "border border-[var(--border)] text-[var(--dim)]"
                        }`}
                      >
                        {siteLabel(lead)}
                      </span>
                      <span className="font-tech rounded-full border border-[var(--border)] px-3 py-1 text-xs tracking-wider text-[var(--dim)]">
                        {lead.phoneType === "celular"
                          ? "CELULAR"
                          : lead.phoneType === "fixo"
                            ? "FIXO"
                            : "SEM TELEFONE"}
                      </span>
                      {lead.rating != null && (
                        <span className="font-tech rounded-full border border-[var(--border)] px-3 py-1 text-xs tracking-wider text-[var(--dim)]">
                          ★ {lead.rating.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}
                          {lead.ratingCount != null && ` (${lead.ratingCount})`}
                        </span>
                      )}
                      {lead.origin === "muse" && (
                        <span className="font-tech rounded-full border border-[var(--mint)] px-3 py-1 text-xs font-bold tracking-wider text-[var(--mint)]">
                          PROSPECTADO PELO CHRIS
                        </span>
                      )}
                      {lead.approached && (
                        <span className="font-tech rounded-full bg-[var(--mint)] px-3 py-1 text-xs font-bold tracking-wider text-[#06251a]">
                          JÁ ABORDEI
                        </span>
                      )}
                    </div>
                    {lead.address && <p className="mt-2 break-words text-base text-[var(--dim)] [overflow-wrap:anywhere]">{lead.address}</p>}
                    {lead.note && (
                      <p className="mt-1 break-words text-base text-[var(--dim)] [overflow-wrap:anywhere]">
                        Obs.: {chrisText(lead.note)}
                      </p>
                    )}
                    {lead.phoneNational && (
                      <p className="font-tech mt-1 break-words text-base text-[var(--text)]">{lead.phoneNational}</p>
                    )}
                    {(lead.segment || lead.city) && (
                      <p className="font-tech mt-1 text-xs uppercase tracking-wider text-[var(--faint)]">
                        {[lead.segment, lead.city].filter(Boolean).join(" · ")}
                      </p>
                    )}
                    {lead.openingHours && (
                      <p className="mt-1 text-base text-[var(--dim)]">
                        Horário: {openingHoursLabel(lead.openingHours)}
                      </p>
                    )}

                    <div className="mt-auto grid grid-cols-2 gap-2 pt-3">
                      {(() => {
                        const ig = instagramHref(lead);
                        const hasWhatsApp =
                          Boolean(lead.phoneDigits) && lead.phoneType === "celular";
                        return (
                          <>
                            {hasWhatsApp ? (
                              <a
                                href={`https://wa.me/${lead.phoneDigits}?text=${encodeURIComponent(outreachMessage(lead))}`}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`WhatsApp para ${lead.name}`}
                                className="flex min-h-12 min-w-0 items-center justify-center rounded-xl bg-[var(--mint)] px-2 text-center text-base font-bold text-[#06251a]"
                              >
                                WhatsApp
                              </a>
                            ) : ig ? (
                              <a
                                href={ig}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`Instagram de ${lead.name}`}
                                className="flex min-h-12 min-w-0 items-center justify-center break-words rounded-xl bg-[var(--accent)] px-2 text-center text-base font-bold text-[var(--on-accent)]"
                              >
                                {instagramHandleLabel(ig)}
                              </a>
                            ) : (
                              <span className="flex min-h-12 min-w-0 items-center justify-center rounded-xl border border-[var(--border)] px-2 text-center text-base font-semibold text-[var(--faint)]">
                                Sem WhatsApp
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => copyMessage(lead)}
                              aria-label={`Copiar mensagem para ${lead.name}`}
                              className="min-h-12 min-w-0 rounded-xl border border-[var(--accent)] px-2 text-base font-bold text-[var(--accent-bright)]"
                            >
                              {copiedId === lead.id ? "Copiada ✓" : "Copiar mensagem"}
                            </button>
                            {hasWhatsApp && ig && (
                              <a
                                href={ig}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`Instagram de ${lead.name}`}
                                className="flex min-h-12 min-w-0 items-center justify-center break-words rounded-xl border border-[var(--border)] px-2 text-center text-base font-semibold text-[var(--text)]"
                              >
                                {instagramHandleLabel(ig)}
                              </a>
                            )}
                            {lead.mapsUri && (
                              <a
                                href={lead.mapsUri}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`Ver ${lead.name} no mapa`}
                                className="flex min-h-12 min-w-0 items-center justify-center rounded-xl border border-[var(--border)] px-2 text-center text-base font-semibold text-[var(--text)]"
                              >
                                Ver no mapa
                              </a>
                            )}
                            {lead.websiteUri && lead.websiteUri !== ig && (
                              <a
                                href={lead.websiteUri}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`Abrir link atual de ${lead.name}`}
                                className="flex min-h-12 min-w-0 items-center justify-center rounded-xl border border-[var(--border)] px-2 text-center text-base font-semibold text-[var(--text)]"
                              >
                                {lead.siteType === "rede_social"
                                  ? (socialKind(lead) ?? "Rede social")
                                  : "Site atual"}
                              </a>
                            )}
                          </>
                        );
                      })()}
                    </div>

                    <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-base font-semibold">
                      <input
                        type="checkbox"
                        checked={lead.approached}
                        onChange={(e) =>
                          toggleApproached.mutate({ leadId: lead.id, approached: e.target.checked })
                        }
                        aria-label={`Já abordei ${lead.name}`}
                        className="h-6 w-6 accent-[#57e6a3]"
                      />
                      Já abordei
                    </label>
                  </li>
                ))}
              </ul>
              </>
            )}
          </section>
        )}

        <footer className="mt-8 pb-safe text-center">
          <button
            type="button"
            onClick={() => setShowDataInfo(true)}
            aria-haspopup="dialog"
            className="min-h-11 px-3 text-sm text-[var(--faint)] underline decoration-dotted underline-offset-4"
          >
            Sobre os dados
          </button>
        </footer>
        </div>
        )}

        {section === "prompts" && (
          <div key="prompts" className="section-in">
            <PromptsSection
              query={promptsQuery}
              onQueryChange={setPromptsQuery}
              category={promptsCategory}
              onCategoryChange={setPromptsCategory}
              form={promptForm}
              onFormChange={setPromptForm}
              generated={generatedPrompt}
              onGeneratedChange={setGeneratedPrompt}
            />
          </div>
        )}

        {section === "criacao" && (
          <div key="criacao" className="section-in">
            <CriacaoSection
              form={creationForm}
              onFormChange={setCreationForm}
              ownPhoto={ownPhoto}
              onOwnPhotoChange={setOwnPhoto}
            />
          </div>
        )}
      </main>

      {showDataInfo && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/70 p-3 pb-safe min-[400px]:p-4 sm:items-center"
          onClick={() => setShowDataInfo(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Sobre os dados"
            className="hud-frame max-h-[calc(100dvh-1.5rem)] w-full max-w-sm overflow-y-auto p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-orbitron text-base font-bold tracking-wider text-[var(--accent-bright)]">
              SOBRE OS DADOS
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[var(--dim)]">
              Dados © OpenStreetMap contributors
            </p>
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-block min-h-11 py-2 text-base font-semibold text-[var(--accent-bright)] underline decoration-dotted underline-offset-4"
            >
              Ver a licença dos dados
            </a>
            <button
              type="button"
              onClick={() => setShowDataInfo(false)}
              className="font-orbitron mt-3 min-h-12 w-full rounded-xl border border-[var(--accent)] px-6 text-base font-bold tracking-wider text-[var(--accent-bright)]"
            >
              FECHAR
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike | undefined;
  };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop?: () => void;
  abort?: () => void;
}
