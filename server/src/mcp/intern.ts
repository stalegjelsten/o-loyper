import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable, Writable } from 'node:stream'
import type { Bruker } from '../../../src/lib/tilgang.ts'
import type { Adgang } from '../adgang.ts'
import type { Ruter } from '../http.ts'

/**
 * Kall på API-et som en bruker, fra innsiden av serveren.
 *
 * MCP-verktøyene gjør ingenting selv: hvert av dem er ett eller flere kall
 * på de samme rutene appen bruker, med forespørsler merket som brukerens
 * (`Adgang.somBruker`). Hva assistenten får gjøre, avgjøres dermed av
 * `lukket`, `KREVER` og rutene selv, ikke av en liste til som kunne glidd fra
 * dem. Får brukeren ikke gjøre noe i appen, får ikke assistenten det heller.
 */

export interface Svar {
  status: number
  data: unknown
}

export type Apikall = (metode: string, sti: string, kropp?: unknown) => Promise<Svar>

export function lagApikall(ruter: Ruter, adgang: Adgang, bruker: Bruker): Apikall {
  return async (metode, sti, kropp) => {
    const data = kropp === undefined ? [] : [Buffer.from(JSON.stringify(kropp), 'utf8')]
    const req = Readable.from(data) as unknown as IncomingMessage
    Object.assign(req, {
      method: metode,
      url: sti,
      headers: {
        host: 'intern',
        ...(kropp === undefined ? {} : { 'content-type': 'application/json' }),
      },
      socket: { remoteAddress: '127.0.0.1' },
    })
    adgang.somBruker(req, bruker)

    const res = new Svarsamler()
    const traff = await ruter.håndter(req, res as unknown as ServerResponse)
    if (!traff) return { status: 404, data: { error: 'Ukjent adresse.' } }
    if (!res.writableFinished) {
      await new Promise<void>((ok, feil) => {
        res.once('finish', ok)
        res.once('error', feil)
        res.once('close', ok)
      })
    }
    return { status: res.statusCode, data: res.json() }
  }
}

/** Det rutene trenger av et svar, samlet i minnet. */
class Svarsamler extends Writable {
  statusCode = 200
  headersSent = false
  #hoder = new Map<string, unknown>()
  #biter: Buffer[] = []

  writeHead(status: number, hoder?: Record<string, unknown>) {
    this.statusCode = status
    for (const [navn, verdi] of Object.entries(hoder ?? {})) this.#hoder.set(navn.toLowerCase(), verdi)
    this.headersSent = true
    return this
  }

  setHeader(navn: string, verdi: unknown) {
    this.#hoder.set(navn.toLowerCase(), verdi)
    return this
  }

  getHeader(navn: string) {
    return this.#hoder.get(navn.toLowerCase())
  }

  override _write(bit: Buffer | string, _koding: BufferEncoding, ferdig: () => void) {
    this.headersSent = true
    this.#biter.push(typeof bit === 'string' ? Buffer.from(bit) : bit)
    ferdig()
  }

  json(): unknown {
    const tekst = Buffer.concat(this.#biter).toString('utf8')
    if (!tekst) return null
    try {
      return JSON.parse(tekst)
    } catch {
      return tekst
    }
  }
}
