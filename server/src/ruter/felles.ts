import { createReadStream } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { pipeline } from 'node:stream'
import { createGzip } from 'node:zlib'

/**
 * Det flere av rutemodulene bruker, og som ikke trenger konteksten: tak for
 * kroppene og et par rene hjelpere.
 */
/**
 * Klokker (og spor fra dem) i ett klokkeløp. Koden er adgangen, og den deles
 * vidt; taket gjør at en som har den, ikke kan fylle opp basen og disken.
 * Godt over det et stort løp har av løpere.
 */
export const MAKS_KLOKKER_PER_LØP = 500

/**
 * `content-disposition` for en fil med et vilkårlig navn.
 *
 * Node nekter å sende en header med tegn utenfor latin-1, og et filnavn som
 * «Løype_Ørnes.ocd» ga derfor serverfeil. Det ekte navnet går i `filename*`
 * (RFC 6266/5987, UTF-8 og prosentkodet), og `filename` får en ren
 * ASCII-utgave for klienter som ikke leser den.
 */
export function vedlegg(filnavn: string): string {
  const ascii =
    filnavn
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[æÆ]/g, (t) => (t === 'æ' ? 'ae' : 'AE'))
      .replace(/[øØ]/g, (t) => (t === 'ø' ? 'o' : 'O'))
      .replace(/[^\x20-\x7e]|["\\]/g, '_') || 'fil'
  const kodet = encodeURIComponent(filnavn).replace(
    /['()*]/g,
    (t) => `%${t.charCodeAt(0).toString(16).toUpperCase()}`,
  )
  return `attachment; filename="${ascii}"; filename*=UTF-8''${kodet}`
}

/** Taket for kroppen til innloggingen: ett passord, ikke en fil. */
export const MAKS_INNLOGGING = 4 * 1024
/** Kartopplysninger og omriss til et kart i kartarkivet. */
export const MAKS_KROPP_KARTINFO = 64 * 1024

/**
 * Står merket i `If-None-Match`?
 *
 * Hodet kan bære flere merker, og en mellomtjener som har komprimert svaret
 * kan ha gjort merket svakt (`W/"…"`). Begge deler er fortsatt samme innhold.
 */
export function harMerke(hode: string | undefined, etag: string): boolean {
  if (!hode) return false
  return hode
    .split(',')
    .map((m) => m.trim().replace(/^W\//, ''))
    .some((m) => m === etag || m === '*')
}

/** Kart- og løypefiler som krymper til under det halve. Bildekart er pakket fra før. */
const KOMPRIMERBAR = /\.(ocd|omap|xmap|ppen|xml)$/i

/**
 * Sender en kart- eller løypefil fra disk, komprimert når den som spør tar imot
 * det: et stort OCAD-kart går fra 20 til 9 MB, og på mobilnett er nedlastingen
 * det som tar lengst tid første gang et arrangement åpnes.
 *
 * Nivå 1 pakker et OCAD-kart like godt som 4, på knapt to tredeler av tida. Fila
 * strømmes, så flere samtidige nedlastinger ikke spiser minnet på en liten
 * server. Den komprimerte lengden er ikke kjent på forhånd, så størrelsen på
 * selve fila står i `x-filstorrelse`, til framdriften i appen. Med `lagres` får
 * svaret etag (sin egen når det er komprimert: et merke står for bestemte byte),
 * ellers skal nettleseren ikke ta vare på det.
 */
export function strømFil(
  req: IncomingMessage,
  res: ServerResponse,
  fil: { sti: string; size: number; mtimeMs: number; navn: string },
  lagres: boolean,
): void {
  const kanPakkes = KOMPRIMERBAR.test(fil.navn)
  const pakkes = kanPakkes && /\bgzip\b/i.test(String(req.headers['accept-encoding'] ?? ''))
  const etag = `"${fil.size}-${Math.trunc(fil.mtimeMs)}${pakkes ? '-gz' : ''}"`
  const hoder = {
    ...(lagres ? { etag, 'cache-control': 'private, no-cache' } : { 'cache-control': 'private, no-store' }),
    ...(kanPakkes ? { vary: 'accept-encoding' } : {}),
  }
  if (lagres && harMerke(req.headers['if-none-match'], etag)) {
    res.writeHead(304, hoder).end()
    return
  }
  res.writeHead(200, {
    ...hoder,
    'content-type': 'application/octet-stream',
    'x-filstorrelse': fil.size,
    ...(pakkes ? { 'content-encoding': 'gzip' } : { 'content-length': fil.size }),
    // Filnavnet settes av appen ved nedlasting, men det hjelper å ha det med
    // for den som henter direkte med curl.
    ...(lagres ? { 'content-disposition': vedlegg(fil.navn) } : {}),
  })
  const ferdig = (feil: NodeJS.ErrnoException | null) => {
    // Den som henter, kan gå midt i; det er ingen feil her.
    if (feil && feil.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.error('[api] kunne ikke sende', fil.sti, feil)
  }
  const les = createReadStream(fil.sti)
  if (pakkes) pipeline(les, createGzip({ level: 1 }), res, ferdig)
  else pipeline(les, res, ferdig)
}
