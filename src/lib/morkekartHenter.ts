/**
 * Henter mørkekartet (`lib/kartmorke.ts`) til kartet på skjermen.
 *
 * Det tegnes i utskriftsarbeideren, slik det gjøres for PDF-en, så numrene
 * står likt på skjermen og på arket. Det tar et øyeblikk, og gjøres i
 * bakgrunnen litt etter at kartet er åpnet; til da står numrene uten hensyn
 * til kartet, og flytter seg når det kommer.
 */
import { useEffect, useState } from 'react'
import * as db from './db'
import { finnFerdigMørke, huskFerdigMørke } from './ferdigkart'
import { erLåst } from './kartfilrett'
import type { Mørkekart } from './kartmorke'

/** Så lenge ventes det etter at kartet er åpnet, så åpningen ikke må dele maskinen. */
const VENT_MS = 1500

/** De siste kartversjonene, så løypeleggeren og hovedkartet deler ett. */
const bufret = new Map<string, Promise<Mørkekart | null>>()
const MAKS_BUFRET = 2

/**
 * Kartfiler som bare ligger i minnet, ikke på enheten: avspillingen fra «Se
 * sporene» (`åpneAvspilling` i App). Bare den siste, så minnet ikke vokser.
 */
const iMinnet = new Map<string, ArrayBuffer>()

/** Gir mørket i en kartfil som ikke er lagret på enheten. */
export function kartIMinnet(kartRevId: string, buffer: ArrayBuffer) {
  iMinnet.clear()
  iMinnet.set(kartRevId, buffer)
}

function hentMørkekart(kartRevId: string): Promise<Mørkekart | null> {
  let p = bufret.get(kartRevId)
  if (p) return p
  p = (async () => {
    // Mørket er husket fra forrige gang (lib/ferdigkart.ts), så kartfila
    // slipper å leses en gang til. Ikke for en låst kartfil: det er et bilde av kartet.
    const kanHuskes = async () => {
      if (iMinnet.has(kartRevId)) return false
      const rev = await db.getRevision(kartRevId)
      return Boolean(rev) && !erLåst(rev!)
    }
    const ferdig = (await kanHuskes()) ? await finnFerdigMørke(kartRevId) : null
    if (ferdig) return ferdig
    const { workerMotor } = await import('./trykk/utskriftMotor')
    const motor = workerMotor(async () => {
      const minne = iMinnet.get(kartRevId)
      if (minne) return minne.slice(0)
      const kart = await db.getMap(kartRevId)
      if (!kart) throw new Error('Fant ikke kartfila.')
      return kart.buffer
    })
    try {
      const mørke = (await motor.mørkekart?.()) ?? null
      if (mørke) void huskFerdigMørke(kartRevId, mørke, kanHuskes)
      return mørke
    } finally {
      motor.avslutt()
    }
  })().catch((feil: unknown) => {
    console.warn('[kart] fant ikke mørket i kartet:', feil)
    return null
  })
  bufret.set(kartRevId, p)
  while (bufret.size > MAKS_BUFRET) bufret.delete(bufret.keys().next().value!)
  return p
}

/**
 * Mørkekartet for en OCAD-kartversjon, eller null mens det tegnes. Bildekart
 * (og ingen kartversjon) gir null: der plasseres numrene uten hensyn til kartet.
 */
export function useMørkekart(kartRevId: string | undefined): Mørkekart | null {
  const [mørke, setMørke] = useState<{ id: string; m: Mørkekart | null } | null>(null)
  useEffect(() => {
    if (!kartRevId) return
    let avbrutt = false
    const ferdig = bufret.has(kartRevId)
    const t = setTimeout(
      () => {
        void hentMørkekart(kartRevId).then((m) => {
          if (!avbrutt) setMørke({ id: kartRevId, m })
        })
      },
      ferdig ? 0 : VENT_MS,
    )
    return () => {
      avbrutt = true
      clearTimeout(t)
    }
  }, [kartRevId])
  return kartRevId && mørke?.id === kartRevId ? mørke.m : null
}
