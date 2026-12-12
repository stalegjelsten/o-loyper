/// <reference lib="webworker" />
import { kartforskjell, type Affin, type Forskjell } from './kartforskjell'
import { lesKartobjekter } from './kartfletting'

/**
 * Leser kartfilene og finner forskjellene mellom dem, utenfor hovedtråden. Et
 * orienteringskart har titusenvis av objekter, og lesingen alene tar sekunder.
 * Filene holdes lest, så en ny forskyvning eller et bytte av side ikke leser
 * dem på nytt.
 */

type Lest = Awaited<ReturnType<typeof lesKartobjekter>>
const lest = new Map<string, Lest>()

export type Forskjellsforespørsel =
  | { last: string; buffer: ArrayBuffer; id: number }
  | { sammenlign: number; før: string; etter: string; affin: Affin }
  | { glem: string }

export type Forskjellssvar =
  | { lastet: number; ok: true }
  | { lastet: number; ok: false; error: string }
  | { svar: number; ok: true; forskjeller: Forskjell[] }
  | { svar: number; ok: false; error: string }

const svar = (s: Forskjellssvar) => self.postMessage(s)

self.onmessage = async (ev: MessageEvent<Forskjellsforespørsel>) => {
  const d = ev.data
  if ('glem' in d) {
    lest.delete(d.glem)
    return
  }
  if ('last' in d) {
    try {
      lest.set(d.last, await lesKartobjekter(d.buffer))
      svar({ lastet: d.id, ok: true })
    } catch (e) {
      svar({ lastet: d.id, ok: false, error: e instanceof Error ? e.message : String(e) })
    }
    return
  }
  try {
    const før = lest.get(d.før)
    const etter = lest.get(d.etter)
    if (!før || !etter) throw new Error('Kartfila er ikke lest.')
    const forskjeller = kartforskjell(før.objekter, etter.objekter, d.affin, {
      navnFør: før.navn,
      navnEtter: etter.navn,
      målestokk: før.målestokk,
      // Kan symbolet ikke dreies i den ene fila, betyr vinkelen ingenting.
      faste: new Set([...før.faste, ...etter.faste]),
    })
    svar({ svar: d.sammenlign, ok: true, forskjeller })
  } catch (e) {
    svar({ svar: d.sammenlign, ok: false, error: e instanceof Error ? e.message : String(e) })
  }
}
