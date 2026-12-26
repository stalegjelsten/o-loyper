import { useCallback, useEffect, useMemo, useRef } from 'react'
import * as db from './db'
import { mmToWgs84 } from './geo'
import { byggKlokkeoppsett } from './klokke'
import {
  hentKlokkekartmerke,
  hentKoblingskode,
  sendKlokkekart,
  sendKlokkeoppsett,
  type ServerConfig,
} from './server'
import type { Control, ControlState, ControlStatus, Georef, Rasterplassering } from './types'

/**
 * Koblingen til Garmin-klokka: holder posisjonene og kartbildene på serveren
 * like det appen har, så lenge en klokke er koblet, og gir funksjonen som
 * kobler en ny klokke.
 */
export function useKlokkeSynk(valg: {
  server: ServerConfig
  /** Delingsnøkkelen, når arrangementet er delt. */
  delingskode: string | undefined
  eventId: string | undefined
  /**
   * Om en klokke er koblet herfra (`StoredEvent.klokke`), eller et klokkeløp
   * trenger kartet (`StoredEvent.klokkeløpskart`).
   */
  koblet: boolean
  georef: Georef | null
  alleControls: Control[]
  statuses: Map<string, ControlStatus>
  steg: ControlState[]
  kartRevId: string | undefined
  kartRaster: Rasterplassering | undefined
  /** Når synken sist gikk gjennom: det som ikke kom fram, prøves igjen da. */
  sistSynk: string | undefined
  signatur: string | undefined
  /** Om brukeren får koble en klokke til arrangementet. */
  kanKoble: boolean
  endreArrangement: (id: string, endring: { klokke: true }) => Promise<unknown>
}): () => Promise<{ kode: string; utløper: string }> {
  const {
    server,
    delingskode,
    eventId,
    koblet,
    georef,
    alleControls,
    statuses,
    steg,
    kartRevId,
    kartRaster,
    sistSynk,
    signatur,
    kanKoble,
    endreArrangement,
  } = valg

  // Klokka henter postene fra serveren, og serveren kan ikke regne ut hvor de
  // ligger: georefereringen finnes bare her. Enheten som koblet klokka laster
  // derfor opp posisjonene, og på nytt hver gang de endrer seg — en ring som
  // dras på plass, en ny løypeversjon, et trinn som slås av. Se lib/klokke.ts.
  const klokkeoppsett = useMemo(() => {
    if (!koblet || !georef) return null
    try {
      return byggKlokkeoppsett(alleControls, statuses, steg, (x, y) =>
        mmToWgs84(georef, x, y),
      )
    } catch {
      // Et koordinatsystem vi ikke kan regne i. Da er det heller ingen
      // posisjoner å gi klokka.
      return null
    }
  }, [koblet, georef, alleControls, statuses, steg])
  const klokkeoppsettTekst = useMemo(
    () => (klokkeoppsett ? JSON.stringify(klokkeoppsett) : null),
    [klokkeoppsett],
  )
  /** Det som sist gikk opp, så en avkryssing ikke sender alt på nytt. */
  const klokkeSendt = useRef<string | null>(null)
  useEffect(() => {
    if (!klokkeoppsett || !klokkeoppsettTekst || !delingskode) return
    const merke = `${delingskode}\n${klokkeoppsettTekst}`
    if (klokkeSendt.current === merke) return
    klokkeSendt.current = merke
    void sendKlokkeoppsett(server, delingskode, klokkeoppsett).catch(() => {
      // Uten dekning. `sistSynk` under gjør at det prøves igjen ved neste
      // synk som går gjennom.
      if (klokkeSendt.current === merke) klokkeSendt.current = null
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [klokkeoppsettTekst, delingskode, server, sistSynk])

  // Kartbildene rundt postene, se lib/klokkekart.ts. Tegnes på nytt når kartet
  // byttes eller en post flyttes — ikke når en status endres, for klokka
  // tegner postene selv. Å tegne kartet tar noen sekunder, og gjøres i
  // utskriftsarbeideren så appen ikke stopper opp imens.
  const klokkekartSendt = useRef<string | null>(null)
  const klokkekartJobber = useRef(false)
  useEffect(() => {
    if (!klokkeoppsett || !georef || !delingskode || !kartRevId) return
    if (klokkekartJobber.current) return
    const ider = new Set(klokkeoppsett.punkter.map((p) => p.id))
    let avbrutt = false
    void (async () => {
      const [{ planleggKlokkebilder, tegnKlokkebilder }, { workerMotor }] = await Promise.all([
        import('./klokkebilder'),
        import('./trykk/utskriftMotor'),
      ])
      const plan = await planleggKlokkebilder(alleControls, statuses, ider, georef, kartRevId)
      if (!plan || avbrutt) return
      const merke = `${delingskode}\n${plan.kart.v}\n${plan.kart.fv ?? ''}`
      if (klokkekartSendt.current === merke) return
      klokkekartJobber.current = true
      // Har serveren alt bildene med dette merket — fra forrige gang appen var
      // åpen, eller fra en annen på laget — er det ingenting å tegne. Mangler
      // det store settet, prøves det igjen. Uten svar ventes det til neste
      // synk: da ville opplastingen heller ikke nådd fram.
      // Kartflisene har sitt eget merke, og tegnes bare når serveren ikke har
      // dem: de er mange, og endres sjelden.
      let tegnFliser = Boolean(plan.kart.fv)
      try {
        const påServer = await hentKlokkekartmerke(server, delingskode)
        if (påServer.fv && påServer.fv === plan.kart.fv) tegnFliser = false
        if (påServer.v === plan.kart.v && påServer.stor && !tegnFliser) {
          klokkekartSendt.current = merke
          klokkekartJobber.current = false
          return
        }
      } catch {
        klokkekartJobber.current = false
        return
      }
      if (avbrutt) {
        klokkekartJobber.current = false
        return
      }
      const motor = workerMotor(async () => {
        const kart = await db.getMap(kartRevId)
        if (!kart) throw new Error('Fant ikke kartfila for arrangementet.')
        return kart.buffer
      }, kartRaster)
      try {
        const tegnet = await tegnKlokkebilder(plan, motor, { fliser: tegnFliser })
        await sendKlokkekart(
          server,
          delingskode,
          tegnet.kart,
          tegnet.bilder,
          tegnet.store,
          tegnet.fliser,
        )
        klokkekartSendt.current = merke
      } catch (feil) {
        // Uten dekning, eller et kart som ikke lar seg tegne. Prøves igjen ved
        // neste synk; klokka viser pila så lenge.
        console.warn('[klokke] kartbildene ble ikke sendt:', feil)
      } finally {
        motor.avslutt()
        klokkekartJobber.current = false
      }
    })()
    return () => {
      avbrutt = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [klokkeoppsettTekst, georef, delingskode, kartRevId, server, sistSynk])

  /**
   * Kobler en klokke: laster opp posisjonene, og ber om koden som tastes på
   * klokka. Posisjonene først — en klokke som er koblet til et arrangement
   * uten posisjoner, har ingenting å vise.
   */
  const kobleKlokke = useCallback(async () => {
    const kode = delingskode
    if (!eventId || !kode || !georef) {
      throw new Error('Arrangementet må være delt og kartet georeferert.')
    }
    if (!kanKoble) {
      throw new Error('Du har ikke tilgang til å koble en klokke til arrangementet.')
    }
    const oppsett = byggKlokkeoppsett(alleControls, statuses, steg, (x, y) =>
      mmToWgs84(georef, x, y),
    )
    await sendKlokkeoppsett(server, kode, oppsett)
    const svar = await hentKoblingskode(server, kode, signatur)
    await endreArrangement(eventId, { klokke: true })
    return svar
  }, [eventId, delingskode, georef, alleControls, statuses, steg, server, signatur, endreArrangement, kanKoble])

  return kobleKlokke
}
