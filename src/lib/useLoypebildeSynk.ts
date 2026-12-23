import { useEffect, useRef, useState } from 'react'
import * as db from './db'
import { ENGANGSBILDE_MAKS_PIKSLER } from './engangsloype'
import type { Kartinfo } from './kartinfo'
import type { Paatrykk } from './kartnorm'
import type { Kartkropp } from './kartkropp'
import { erLøypebildeId, MAKS_LØYPEBILDE_BYTE, MAKS_LØYPEBILDER } from './loypebilder'
import { hentLøypebildemerker, sendLøypebilde, slettLøypebilde, type ServerConfig } from './server'
import { iTegnekø } from './tegneko'
import type { Sidevalg } from './trykk/loypePdf'
import type { Arkivkartbilde, Utskriftsmotor } from './trykk/utskriftMotor'
import type { Utskriftsvalg } from './trykk/utskriftsvalg'
import type { EventData, Georef, Rasterplassering } from './types'
import { merke } from './useArkivkartSynk'

/**
 * Flest piksler bildene prøves med: et bilde som ikke lar seg tegne eller
 * blir for stort, prøves tynnere. Det første gir et A3-ark i 300 dpi, det
 * siste et A4-ark i 250.
 */
const PIKSELTAK = [Math.min(18_000_000, ENGANGSBILDE_MAKS_PIKSLER), 12_000_000, 6_100_000]

/** Én løype som skal tegnes: siden utskriften gir den, og merket av alt bildet tegnes av. */
export interface Løypebildeplan {
  løypeId: string
  side: Sidevalg
  fv: string
}

/**
 * Hva som skal tegnes for hver løype, og merket. Merket regnes av kartet,
 * georefereringen, arbeidsområdet og siden utskriften gir løypa — med bare
 * den ene løypa i løypefila, så en endring i én løype ikke tegner de andre
 * på nytt. Løyper uten en id som kan stå i en adresse, eller uten noe å
 * tegne, er ikke med. Høyst `MAKS_LØYPEBILDER`.
 */
export async function planleggLøypebilder(
  event: EventData,
  paatrykk: Paatrykk,
  georef: Georef,
  kart: { kartRevId: string; raster?: Rasterplassering; kropp?: Kartkropp | null },
  valg: { husket?: Record<string, Utskriftsvalg>; kartinfo?: Kartinfo | null; løpsdato?: string | null },
): Promise<Løypebildeplan[]> {
  // Utskriftsvalgene og layouten hører til utskriften, som lastes når den trengs.
  const { løypebildeside } = await import('./trykk/engangsbilder')
  const ut: Løypebildeplan[] = []
  for (const c of event.courses) {
    if (ut.length >= MAKS_LØYPEBILDER) break
    if (!erLøypebildeId(c.id)) continue
    const side = løypebildeside(event, c.id, paatrykk, valg)
    if (!side) continue
    const fv = await merke({
      // 2: hele arket, ikke bare kartfeltet.
      v: 2,
      kartRevId: kart.kartRevId,
      raster: kart.raster ?? null,
      kropp: kart.kropp ?? null,
      georef,
      side: { ...side, event: { ...side.event, courses: side.event.courses.filter((x) => x.id === c.id) } },
    })
    ut.push({ løypeId: c.id, side, fv })
  }
  return ut
}

/** Tegner bildet, så tynt som må til for at nettleseren skal klare det og fila ikke blir for stor. */
async function tegnBilde(motor: Utskriftsmotor, side: Sidevalg, georef: Georef): Promise<Arkivkartbilde> {
  if (!motor.løypebilde) throw new Error('Nettleseren kan ikke tegne kartet.')
  let feil: unknown = null
  for (const tak of PIKSELTAK) {
    try {
      const bilde = await motor.løypebilde(side, georef, tak)
      if (bilde.jpeg.length <= MAKS_LØYPEBILDE_BYTE) return bilde
      feil = new Error('Bildet ble for stort.')
    } catch (f) {
      feil = f
    }
  }
  throw feil instanceof Error ? feil : new Error('Fikk ikke tegnet kartet.')
}

/**
 * Løypebildene, se lib/loypebilder.ts: holder bildet av hver løype på
 * serveren likt løypene i versjonen som gjelder, kartet og utskriften her,
 * så et kartarkiv kan vise løypa slik den skrives ut. Går som arkivkartet
 * (`useArkivkartSynk`): når noen som kan føre for laget, har et delt og
 * georeferert arrangement åpent, bare for løypene der serveren ikke alt har
 * det samme merket, og en feil her merkes ikke av resten av appen.
 */
export function useLøypebildeSynk(valg: {
  server: ServerConfig
  delingskode: string | undefined
  kanSkrive: boolean
  georef: Georef | null
  /** Løypene i versjonen som gjelder (ikke utkastet): det serveren gir ut. */
  event: EventData | undefined
  paatrykk: Paatrykk
  /** Utskriftsvalgene som er husket for arrangementet, lest når det tegnes. */
  husket: () => Record<string, Utskriftsvalg> | undefined
  kartinfo: Kartinfo | null | undefined
  løpsdato: string | undefined
  kartRevId: string | undefined
  kartRaster: Rasterplassering | undefined
  kartkropp: Kartkropp | null | undefined
  /** Når synken sist gikk gjennom: det som ikke kom fram, prøves igjen da. */
  sistSynk: string | undefined
}): void {
  const {
    server, delingskode, kanSkrive, georef, event, paatrykk, husket, kartinfo, løpsdato,
    kartRevId, kartRaster, kartkropp, sistSynk,
  } = valg
  const huskRef = useRef(husket)
  huskRef.current = husket

  /** Det som sist gikk opp (eller alt lå der): delingskoden og alle merkene. */
  const sendt = useRef<string | null>(null)
  const jobber = useRef(false)
  /** Merkene til bilder som ikke lot seg tegne her; de prøves ikke igjen før merket endres. */
  const feilet = useRef(new Set<string>())
  /** Noe ble endret mens det ble tegnet: da går det en runde til etterpå. */
  const igjen = useRef(false)
  const [runde, setRunde] = useState(0)

  useEffect(() => {
    if (!kanSkrive || !georef || !delingskode || !kartRevId || !event) return
    if (jobber.current) {
      igjen.current = true
      return
    }
    jobber.current = true
    igjen.current = false
    void (async () => {
      try {
        const husk = huskRef.current()
        const planer = await planleggLøypebilder(
          event,
          paatrykk,
          georef,
          { kartRevId, raster: kartRaster, kropp: kartkropp },
          { ...(husk ? { husket: husk } : {}), kartinfo: kartinfo ?? null, løpsdato: løpsdato ?? null },
        )
        const nøkkel = `${delingskode}\n${planer.map((p) => `${p.løypeId}:${p.fv}`).join(',')}`
        if (sendt.current === nøkkel) return
        // Uten svar ventes det til neste synk: da ville opplastingen heller ikke nådd fram.
        const påServeren = await hentLøypebildemerker(server, delingskode)
        const mangler = planer.filter((p) => påServeren.get(p.løypeId) !== p.fv && !feilet.current.has(p.fv))
        const borte = [...påServeren.keys()].filter((id) => !planer.some((p) => p.løypeId === id))
        for (const id of borte) await slettLøypebilde(server, delingskode, id)
        if (mangler.length > 0) {
          await iTegnekø(async () => {
            const { workerMotor } = await import('./trykk/utskriftMotor')
            const motor = workerMotor(
              async () => {
                const kart = await db.getMap(kartRevId)
                if (!kart) throw new Error('Fant ikke kartfila for arrangementet.')
                return kart.buffer
              },
              kartRaster,
              kartkropp ?? undefined,
            )
            try {
              for (const p of mangler) {
                let bilde
                try {
                  bilde = await tegnBilde(motor, p.side, georef)
                } catch (feil) {
                  feilet.current.add(p.fv)
                  console.warn(`[løypebilder] «${p.løypeId}» ble ikke tegnet:`, feil)
                  continue
                }
                await sendLøypebilde(server, delingskode, p.løypeId, { fv: p.fv, hjørner: bilde.hjørner }, bilde.jpeg)
              }
            } finally {
              motor.avslutt()
            }
          })
        }
        sendt.current = nøkkel
      } catch (feil) {
        // Uten dekning, eller uten tilgang (en gjest). Prøves igjen ved neste synk.
        console.warn('[løypebilder] ble ikke sendt:', feil)
      } finally {
        jobber.current = false
        if (igjen.current) setRunde((n) => n + 1)
      }
    })()
  }, [
    kanSkrive, georef, delingskode, kartRevId, kartRaster, kartkropp, event, paatrykk, kartinfo, løpsdato,
    server, sistSynk, runde,
  ])
}
