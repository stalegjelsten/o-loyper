import type { ServerResponse } from 'node:http'
import { relative, sep } from 'node:path'

/**
 * Grunnleggende sikkerhetshoder for alle svar fra serveren.
 *
 * `X-Frame-Options: SAMEORIGIN` (ikke `DENY`) fordi publikumsforhåndsvisningen
 * i appen legger `/lop/<kode>?publikum` i en `<iframe>` på samme opprinnelse.
 * Sider som skal være enda strengere (som `/invitasjon`, `/personvern` og
 * `/kildekode`), overstyrer `referrer-policy` til `no-referrer` i `writeHead`.
 */
export const SIKKERHETSHODER: Readonly<Record<string, string>> = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'SAMEORIGIN',
  'referrer-policy': 'same-origin',
}

export function settSikkerhetshoder(res: ServerResponse): void {
  for (const [navn, verdi] of Object.entries(SIKKERHETSHODER)) {
    res.setHeader(navn, verdi)
  }
}

/**
 * Små, offentlige ikonfiler som innloggingssida og `/personvern` lenker til.
 * Å slippe dem forbi innloggingen hindrer unødige 401-feil i nettleseren.
 */
const ÅPNE_STATISKE = new Set(['/favicon.png', '/apple-touch-icon.png', '/favicon.ico'])

export function erÅpenStatiskFil(sti: string): boolean {
  return ÅPNE_STATISKE.has(sti)
}

/**
 * `Cache-Control` for en statisk fil fra `dist/`.
 *
 * Bare filer under `assets/` har innholdshash fra Vite og kan caches evig.
 * Alt i rota — særlig `index.html`, `sw.js` (Service Worker), `registerSW.js`,
 * `manifest.webmanifest` og ikoner — må revalideres (`no-cache`), ellers kan
 * mobiler bli sittende fast på gammel versjon etter en oppgradering.
 */
export function cacheControlFor(fil: string, klientRot: string): string {
  const rel = relative(klientRot, fil).split(sep).join('/')
  if (rel.startsWith('assets/') && !rel.includes('..')) {
    return 'public, max-age=31536000, immutable'
  }
  return 'no-cache'
}
