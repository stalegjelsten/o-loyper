/// <reference lib="webworker" />
import { lesKartobjekter } from './kartfletting'
import type { Kartutkast } from './kartobjekt'
import { flyttUtkast, type Flytting } from './utkastflytting'

/**
 * Flytter et kartutkast fra én kartfil til en annen, utenfor hovedtråden: å
 * lese to kart tar sekunder på en telefon. Filene holdes lest, så et utkast som
 * ble endret imens, flyttes på nytt uten å lese dem igjen.
 */

type Lest = Awaited<ReturnType<typeof lesKartobjekter>>
const lest = new Map<string, Lest>()

export type Flytteforespørsel =
  | { last: string; buffer: ArrayBuffer }
  | { flytt: Kartutkast; fra: string; til: string; sammeRekke: boolean; start?: Kartutkast; navn: string }

export type Flyttesvar = { ok: true; flytting: Flytting | null } | { ok: false; error: string }

const svar = (s: Flyttesvar) => self.postMessage(s)

self.onmessage = async (ev: MessageEvent<Flytteforespørsel>) => {
  const d = ev.data
  try {
    if ('last' in d) {
      lest.set(d.last, await lesKartobjekter(d.buffer, { alleTyper: true }))
      svar({ ok: true, flytting: null })
      return
    }
    const fra = lest.get(d.fra)
    const til = lest.get(d.til)
    if (!fra || !til) throw new Error('Kartfila er ikke lest.')
    svar({
      ok: true,
      flytting: flyttUtkast(d.flytt, {
        gammelt: fra.objekter,
        nytt: til.objekter,
        symboler: til.symboler,
        sammeRekke: d.sammeRekke,
        start: d.start,
        navn: d.navn,
      }),
    })
  } catch (e) {
    svar({ ok: false, error: e instanceof Error ? e.message : String(e) })
  }
}
