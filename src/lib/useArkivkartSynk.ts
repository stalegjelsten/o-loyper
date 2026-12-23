import { useEffect, useMemo, useRef } from 'react'
import * as db from './db'
import { ARKIVKART_KVALITET, arkivområde, type Mmboks } from './arkivkart'
import { posisjon } from './control'
import { haversineM, mmToWgs84 } from './geo'
import { hentArkivkartmerke, sendArkivkart, type ServerConfig } from './server'
import { iTegnekø } from './tegneko'
import type { Control, ControlStatus, Georef, Rasterplassering } from './types'

/** Hvor mange meter én kartmillimeter er, målt rundt et punkt i kartet. */
function meterPerMm(georef: Georef, x: number, y: number): number {
  const a = mmToWgs84(georef, x, y)
  const b = mmToWgs84(georef, x + 10, y)
  return haversineM(a.lat, a.lon, b.lat, b.lon) / 10
}

/** Et kort merke for innholdet, til å se om bildet må tegnes på nytt. */
export async function merke(innhold: unknown): Promise<string> {
  const data = new TextEncoder().encode(JSON.stringify(innhold))
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  let tekst = ''
  for (const b of hash.subarray(0, 9)) tekst += String.fromCharCode(b)
  return btoa(tekst).replace(/\+/g, '-').replace(/\//g, '_')
}

/**
 * Det som skal tegnes: området rundt postene (eller `null` for hele kartet),
 * og merket. Merket regnes av kartet, georefereringen og området, så bildet
 * bare tegnes på nytt når et av dem endres. `null` når georefereringen ikke
 * lar seg regne i.
 */
export async function planleggArkivkart(
  poster: { x: number; y: number }[],
  georef: Georef,
  kartRevId: string,
  raster: Rasterplassering | undefined,
): Promise<{ fv: string; område: Mmboks | null } | null> {
  let område: Mmboks | null = null
  try {
    const midt = poster[Math.floor(poster.length / 2)]
    if (midt) område = arkivområde(poster, meterPerMm(georef, midt.x, midt.y))
  } catch {
    return null
  }
  const fv = await merke({ kartRevId, georef, område, raster: raster ?? null, v: 1 })
  return { fv, område }
}

/**
 * Arkivkartet, se lib/arkivkart.ts: holder bildet av kartet på serveren likt
 * kartet og georefereringen her, så et kartarkiv kan bruke arrangementet som
 * bakgrunnskart. Går når noen som kan føre for laget, har et delt og
 * georeferert arrangement åpent. Det tegnes i utskriftsarbeideren, bare når
 * serveren ikke alt har det samme merket, og en feil her merkes ikke av
 * resten av appen.
 */
export function useArkivkartSynk(valg: {
  server: ServerConfig
  /** Delingsnøkkelen, når arrangementet er delt. */
  delingskode: string | undefined
  /** Om brukeren får føre for laget (retten `felt`), og en tjeneste kan hente bildet. */
  kanSkrive: boolean
  georef: Georef | null
  alleControls: Control[]
  statuses: Map<string, ControlStatus>
  kartRevId: string | undefined
  kartRaster: Rasterplassering | undefined
  /** Når synken sist gikk gjennom: det som ikke kom fram, prøves igjen da. */
  sistSynk: string | undefined
}): void {
  const { server, delingskode, kanSkrive, georef, alleControls, statuses, kartRevId, kartRaster, sistSynk } = valg

  // Bare posisjonene, så en avkryssing ikke setter i gang noe.
  const posterTekst = useMemo(
    () =>
      JSON.stringify(
        alleControls.map((c) => {
          const p = posisjon(c, statuses.get(c.id))
          return [p.x, p.y]
        }),
      ),
    [alleControls, statuses],
  )

  /** Det som sist gikk opp (eller alt lå der), etter delingskode og merke. */
  const sendt = useRef<string | null>(null)
  const jobber = useRef(false)
  /**
   * Merket til et bilde som ikke lot seg tegne her (for stort lerret for
   * telefonen, typisk). Det prøves ikke igjen før merket endres, så ikke hver
   * synk tegner et stort bilde forgjeves.
   */
  const feilet = useRef<string | null>(null)

  useEffect(() => {
    if (!kanSkrive || !georef || !delingskode || !kartRevId) return
    if (jobber.current) return
    const poster = (JSON.parse(posterTekst) as [number, number][]).map(([x, y]) => ({ x, y }))
    let avbrutt = false
    void (async () => {
      const plan = await planleggArkivkart(poster, georef, kartRevId, kartRaster)
      if (!plan || avbrutt || plan.fv === feilet.current) return
      const nøkkel = `${delingskode}\n${plan.fv}`
      if (sendt.current === nøkkel) return
      jobber.current = true
      try {
        // Har serveren alt bildet — fra forrige gang, eller fra en annen på
        // laget — er det ingenting å tegne. Uten svar ventes det til neste
        // synk: da ville opplastingen heller ikke nådd fram.
        if ((await hentArkivkartmerke(server, delingskode)) === plan.fv) {
          sendt.current = nøkkel
          return
        }
        if (avbrutt) return
        // Én tegning om gangen, se lib/tegneko.ts.
        await iTegnekø(async () => {
          const { workerMotor } = await import('./trykk/utskriftMotor')
          const motor = workerMotor(async () => {
            const kart = await db.getMap(kartRevId)
            if (!kart) throw new Error('Fant ikke kartfila for arrangementet.')
            return kart.buffer
          }, kartRaster)
          try {
            let bilde
            try {
              bilde = await motor.arkivkart!(georef, plan.område, ARKIVKART_KVALITET)
            } catch (feil) {
              feilet.current = plan.fv
              console.warn('[arkivkart] ble ikke tegnet:', feil)
              return
            }
            const { jpeg, ...info } = bilde
            await sendArkivkart(server, delingskode, { fv: plan.fv, ...info }, jpeg)
            sendt.current = nøkkel
          } finally {
            motor.avslutt()
          }
        })
      } catch (feil) {
        // Uten dekning, eller uten tilgang (en gjest). Prøves igjen ved neste synk.
        console.warn('[arkivkart] ble ikke sendt:', feil)
      } finally {
        jobber.current = false
      }
    })()
    return () => {
      avbrutt = true
    }
  }, [kanSkrive, georef, delingskode, kartRevId, kartRaster, posterTekst, server, sistSynk])
}
