import type { IncomingMessage, ServerResponse } from 'node:http'
import { gzipSync } from 'node:zlib'

/**
 * Det minste som trengs av HTTP: en ruter med mønstre, og hjelpere for kropp og
 * svar. Ingen rammeverk — åtte endepunkter er ikke nok til å bære en
 * avhengighet, og serveren skal kunne bygges for arm64 uten et eneste
 * `npm install`.
 */

export interface Kontekst {
  req: IncomingMessage
  res: ServerResponse
  /** Verdiene fra `:navn`-plassholderne i mønsteret. */
  params: Record<string, string>
  url: URL
}

export type Handler = (ctx: Kontekst) => Promise<void> | void

interface Rute {
  metode: string
  deler: string[]
  handler: Handler
}

/**
 * Feil med en HTTP-status. Kastes fra handlere og fanges av ruteren.
 *
 * `kode` er den maskinlesbare halvdelen. Meldingen er til mennesker og skal
 * kunne skrives om fritt; klienten skiller tilfellene på koden. Uten det ville
 * en språkvask på serveren stille brutt logikk i appen.
 */
export class HttpFeil extends Error {
  status: number
  kode?: string
  constructor(status: number, melding: string, kode?: string) {
    super(melding)
    this.status = status
    this.kode = kode
  }
}

export class Ruter {
  #ruter: Rute[] = []
  #før?: (req: IncomingMessage, res: ServerResponse) => boolean

  constructor(valg: { før?: (req: IncomingMessage, res: ServerResponse) => boolean } = {}) {
    this.#før = valg.før
  }

  legg(metode: string, mønster: string, handler: Handler) {
    this.#ruter.push({
      metode,
      deler: mønster.split('/').filter(Boolean),
      handler,
    })
  }

  /**
   * Finner ruten som passer, og kjører den.
   *
   * Returnerer false når ingen rute traff, slik at den som kaller kan gjøre noe
   * annet med forespørselen — i vårt tilfelle å prøve å svare med en fil.
   */
  async håndter(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    // Adressen kommer utenfra, og `new URL` kaster på det den ikke forstår —
    // «//» er nok. Uten dette ville én slik forespørsel, også fra en enhet som
    // ikke er godkjent, endt som en ubehandlet avvisning og tatt med seg hele
    // prosessen.
    let url: URL
    try {
      url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'lokal'}`)
    } catch {
      send(res, 400, { error: 'Ugyldig adresse.' })
      return true
    }
    const deler = url.pathname.split('/').filter(Boolean)

    for (const rute of this.#ruter) {
      if (rute.metode !== req.method && !(req.method === 'HEAD' && rute.metode === 'GET')) {
        continue
      }
      const mønster = rute.deler
      if (!passer(mønster, deler)) continue

      try {
        if (this.#før && this.#før(req, res)) return true
        await rute.handler({ req, res, params: parametre(mønster, deler), url })
      } catch (feil) {
        if (res.headersSent) {
          // Svaret er alt på vei ut, og det er ingenting igjen å si i det.
          console.error('[api]', feil)
          res.destroy()
        } else if (feil instanceof HttpFeil) {
          send(res, feil.status, {
            error: feil.message,
            ...(feil.kode ? { code: feil.kode } : {}),
          })
        } else {
          // Detaljene hører i loggen, ikke i svaret: en feilmelding fra basen
          // kan si mer om serveren enn den som spør har noe med.
          console.error('[api]', feil)
          send(res, 500, { error: 'Serverfeil.' })
        }
      }
      return true
    }
    return false
  }
}

function passer(mønster: string[], faktisk: string[]): boolean {
  if (mønster.length !== faktisk.length) return false
  return mønster.every((m, i) => m.startsWith(':') || m === faktisk[i])
}

/**
 * Verdiene til `:navn`-plassholderne.
 *
 * Kaster 400 på en prosentkoding som ikke lar seg lese (`%E0`). Det skjer inne
 * i ruterens egen feilhåndtering, slik at det blir et svar og ikke en krasj.
 */
function parametre(mønster: string[], faktisk: string[]): Record<string, string> {
  const params: Record<string, string> = {}
  for (let i = 0; i < mønster.length; i++) {
    if (!mønster[i].startsWith(':')) continue
    try {
      params[mønster[i].slice(1)] = decodeURIComponent(faktisk[i])
    } catch {
      throw new HttpFeil(400, 'Ugyldig adresse.')
    }
  }
  return params
}

/** Nedre grense for gzip på JSON-svar: under 1 KB er gevinsten mindre enn hodene. */
const GZIP_GRENSE = 1024

export function send(
  res: ServerResponse,
  status: number,
  kropp: unknown,
  hoder?: Record<string, string>,
  req?: IncomingMessage,
) {
  const rå = Buffer.from(JSON.stringify(kropp), 'utf8')
  const vilGzip =
    rå.length >= GZIP_GRENSE &&
    /\bgzip\b/i.test(String(req?.headers['accept-encoding'] ?? ''))
  const data = vilGzip ? gzipSync(rå, { level: 1 }) : rå
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': data.length,
    ...(vilGzip ? { 'content-encoding': 'gzip', vary: 'accept-encoding' } : {}),
    ...hoder,
  })
  res.end(req?.method === 'HEAD' ? undefined : data)
}

/**
 * Leser hele kroppen inn i minnet, med et tak.
 *
 * Taket er der for å hindre at én forespørsel spiser minnet på en Raspberry Pi.
 * Åtti megabyte er romslig for et orienteringskart og fortsatt langt under det
 * en Pi med to gigabyte kan bære.
 */
export const MAKS_KROPP = 80 * 1024 * 1024

/**
 * Taket for JSON. En løyperevisjon med alle poster, beskrivelser og strekk er
 * noen hundre kilobyte; ingenting som er JSON trenger plassen en kartfil gjør.
 */
export const MAKS_JSON = 16 * 1024 * 1024

export async function lesKropp(
  req: IncomingMessage,
  maks = MAKS_KROPP,
): Promise<Buffer> {
  const biter: Buffer[] = []
  let størrelse = 0

  for await (const bit of req) {
    størrelse += bit.length
    if (størrelse > maks) {
      throw new HttpFeil(413, 'Fila er for stor.')
    }
    biter.push(bit as Buffer)
  }
  return Buffer.concat(biter)
}

export async function lesJson<T>(
  req: IncomingMessage,
  maks = MAKS_JSON,
): Promise<T> {
  const kropp = await lesKropp(req, maks)
  if (kropp.length === 0) throw new HttpFeil(400, 'Tom forespørsel.')
  let verdi: unknown
  try {
    verdi = JSON.parse(kropp.toString('utf8'))
  } catch {
    throw new HttpFeil(400, 'Ugyldig JSON.')
  }
  // `null` er gyldig JSON, men ingen av endepunktene tar imot det — og det
  // første feltoppslaget ville ellers kastet og kommet ut som en serverfeil.
  if (verdi === null || typeof verdi !== 'object') {
    throw new HttpFeil(400, 'Ugyldig JSON.')
  }
  return verdi as T
}
