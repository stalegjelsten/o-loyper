import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { relative, sep } from 'node:path'

/**
 * Innholdssikkerhetspolitikk for selve appen (SPA-en).
 *
 * Ingen `'unsafe-inline'` i `script-src`: den bygde appen laster alle skript fra
 * egen opprinnelse. Eksterne kilder i `img-src` er bare de innebygde
 * bakgrunnskartene (Kartverket, Esri, OpenStreetMap og MapAnt). Sider serveren
 * skriver selv med egne `<script>`-blokker (`innlogging.ts`, `invitasjonsside.ts`,
 * `lopsside.ts`) overstyrer hodet med en egen skript-nonce via `medSkriptNonce`.
 */
export const APP_CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://cache.kartverket.no https://server.arcgisonline.com https://tile.openstreetmap.org https://mapant.no",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' data: blob: https:",
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self'",
  "form-action 'self'",
].join('; ')

/**
 * Grunnleggende sikkerhetshoder for alle svar fra serveren.
 *
 * `X-Frame-Options: SAMEORIGIN` (ikke `DENY`) fordi publikumsforhåndsvisningen
 * i appen legger `/lop/<kode>?publikum` i en `<iframe>` på samme opprinnelse.
 * Sider som skal være enda strengere (som `/invitasjon`, `/personvern` og
 * `/kildekode`), overstyrer `referrer-policy` til `no-referrer` i `writeHead`.
 *
 * `strict-origin-when-cross-origin`, ikke `same-origin`: OpenStreetMap avviser
 * kartfliser som hentes uten `Referer`. Andre får bare opphavet (domenet),
 * aldri stien, som kan ha en kode i seg.
 */
export const SIKKERHETSHODER: Readonly<Record<string, string>> = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'SAMEORIGIN',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy': APP_CSP,
}

export function settSikkerhetshoder(res: ServerResponse): void {
  for (const [navn, verdi] of Object.entries(SIKKERHETSHODER)) {
    res.setHeader(navn, verdi)
  }
}

/**
 * Legger en engangs-nonce på `<script>`-taggene i en servergenerert HTML-side
 * og returnerer tilhørende `Content-Security-Policy` uten `'unsafe-inline'` for skript.
 */
export function medSkriptNonce(html: string): { html: string; csp: string } {
  const nonce = randomBytes(16).toString('base64')
  return {
    html: html.replace(/<script>/g, `<script nonce="${nonce}">`),
    csp: [
      "default-src 'self'",
      `script-src 'nonce-${nonce}'`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'self'",
      "form-action 'self'",
    ].join('; '),
  }
}

const TRYGGE_METODER = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Avviser skrivekall fra et annet nettsted (CSRF-beskyttelse).
 *
 * Kall med `Authorization: Bearer …` (klokker og tjenestenøkkel) bruker ikke
 * kapsler og slipper forbi. Moderne nettlesere sender `Sec-Fetch-Site` som
 * JavaScript ikke kan forfalske; eldre nettlesere sender `Origin`, som må
 * stemme med `SERVER_URL` eller `Host`-hodet.
 */
export function erUtenforOpprinnelse(
  req: IncomingMessage,
  serverUrl?: string,
): boolean {
  if (TRYGGE_METODER.has((req.method ?? 'GET').toUpperCase())) return false
  if (/^Bearer\s+\S+/i.test(req.headers.authorization ?? '')) return false

  const råSite = req.headers['sec-fetch-site']
  const site = (Array.isArray(råSite) ? råSite[0] : råSite)?.trim().toLowerCase()
  if (site) {
    return site !== 'same-origin' && site !== 'none'
  }

  const råOrigin = req.headers.origin
  const origin = (Array.isArray(råOrigin) ? råOrigin[0] : råOrigin)?.trim()
  if (!origin) return false
  if (origin === 'null') return true

  let opprinnelse: URL
  try {
    opprinnelse = new URL(origin)
  } catch {
    return true
  }
  if (serverUrl) {
    try {
      if (opprinnelse.origin === new URL(serverUrl).origin) return false
    } catch {
      // Ugyldig serverUrl ignoreres; fall tilbake på Host-sjekk under.
    }
  }
  const råVert = req.headers['x-forwarded-host'] ?? req.headers.host
  const vert = (Array.isArray(råVert) ? råVert[0] : råVert)?.split(',')[0]?.trim().toLowerCase()
  if (!vert) return true
  return opprinnelse.host.toLowerCase() !== vert
}

/**
 * Små, offentlige filer de åpne sidene lenker til: ikonene, og skriften i
 * titlene under `/lop` (`public/skrifter/`). Å slippe dem forbi innloggingen
 * hindrer unødige 401-feil i nettleseren.
 */
const ÅPNE_STATISKE = new Set(['/favicon.png', '/apple-touch-icon.png', '/favicon.ico'])

export function erÅpenStatiskFil(sti: string): boolean {
  return ÅPNE_STATISKE.has(sti) || /^\/skrifter\/[\w-]+\.(woff2|txt)$/.test(sti)
}

/**
 * En fil fra byggingen, med innholdshash i navnet. Finnes den ikke, er den fra en
 * eldre versjon, og svaret skal være 404: fikk appen `index.html` i stedet, ble
 * HTML forsøkt kjørt som kode («'text/html' is not a valid JavaScript MIME type»).
 */
export function erBygdFil(sti: string): boolean {
  return /^\/?assets\//.test(sti)
}

/**
 * `Cache-Control` for en statisk fil fra `dist/`.
 *
 * Filene under `assets/` har innholdshash fra Vite, og skriftene et tall i
 * navnet som byttes med fila, så begge kan caches evig.
 * Alt i rota — særlig `index.html`, `sw.js` (Service Worker), `registerSW.js`,
 * `manifest.webmanifest` og ikoner — må revalideres (`no-cache`), ellers kan
 * mobiler bli sittende fast på gammel versjon etter en oppgradering.
 */
export function cacheControlFor(fil: string, klientRot: string): string {
  const rel = relative(klientRot, fil).split(sep).join('/')
  if (/^(assets|skrifter)\//.test(rel) && !rel.includes('..')) {
    return 'public, max-age=31536000, immutable'
  }
  return 'no-cache'
}
