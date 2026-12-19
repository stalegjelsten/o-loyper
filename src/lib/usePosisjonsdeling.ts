import { useCallback, useEffect, useRef, useState } from 'react'
import {
  dagensDato,
  delerIDag,
  skalSende,
  tilMidnatt,
  type DeltPosisjon,
  type Posisjonsmelding,
} from './posisjon'
import { fjernPosisjon, hentPosisjoner, sendPosisjon, type ServerConfig } from './server'

/** Hvor ofte lagets posisjoner hentes mens appen er framme. */
const HENT_MS = 15_000

export interface Posisjonsdeling {
  /** Posisjonene laget deler, slik serveren sist ga dem. Se lib/posisjon.ts. */
  lagPosisjoner: DeltPosisjon[]
  /** Om denne enheten deler posisjonen sin nå. */
  delerPosisjon: boolean
  /** Neste posisjon sendes uten å vente, f.eks. når delingen nettopp er slått på eller av. */
  glemSendt: () => void
}

/**
 * Posisjonene laget deler: henter de andres, og sender enhetens egen så
 * lenge delingen står på.
 */
export function usePosisjonsdeling(valg: {
  server: ServerConfig
  /** Delingsnøkkelen, når arrangementet er delt. */
  delingskode: string | undefined
  /** Om brukeren får føre noe for laget. Innsyn deler ikke: serveren tar ikke imot. */
  kanDele: boolean
  /** Dagen delingen ble slått på (`StoredEvent.delerPosisjon`; `true` i eldre utgaver). */
  lagretDato: string | boolean | undefined
  gps: GeolocationPosition | null
  enhetId: string | undefined
  signatur: string | undefined
  rolle: Posisjonsmelding['rolle'] | undefined
  /** Kalles hver gang posisjonene er vurdert, så «2 min siden» følger med. */
  vedKlokke: () => void
}): Posisjonsdeling {
  const { server, delingskode, kanDele, lagretDato, gps, enhetId, signatur, rolle } = valg
  const vedKlokke = useRef(valg.vedKlokke)
  vedKlokke.current = valg.vedKlokke
  const [lagPosisjoner, setLagPosisjoner] = useState<DeltPosisjon[]>([])

  /**
   * Dagen i dag, som byttes ved midnatt.
   *
   * Delingen av posisjon gjelder bare ut dagen den ble slått på. Uten en
   * tilstand som skifter ved midnatt, ville en telefon som lå stille på et
   * bord fortsatt å sende til noe annet fikk den til å tegne på nytt.
   */
  const [idag, setIdag] = useState(() => dagensDato())
  useEffect(() => {
    const timer = window.setTimeout(() => setIdag(dagensDato()), tilMidnatt() + 1000)
    return () => clearTimeout(timer)
  }, [idag])
  // Samme regel som `delerIDag`, målt mot `idag` så den skifter ved midnatt.
  const delerPosisjon = kanDele && lagretDato === idag

  useEffect(() => {
    setLagPosisjoner([])
    if (!delingskode) return
    let avbrutt = false
    const hent = () => {
      if (document.visibilityState !== 'visible') return
      // Klokka går også når hentingen feiler — det er den som gjør de sist
      // kjente posisjonene bleke og til slutt tar dem bort.
      vedKlokke.current()
      hentPosisjoner(server, delingskode)
        .then((liste) => {
          if (!avbrutt) {
            setLagPosisjoner(liste)
            vedKlokke.current()
          }
        })
        // Uten dekning står de sist kjente igjen, og blir bleke av seg selv.
        .catch(() => {})
    }
    hent()
    const timer = window.setInterval(hent, HENT_MS)
    document.addEventListener('visibilitychange', hent)
    return () => {
      avbrutt = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', hent)
    }
  }, [delingskode, server])

  /** Det som sist ble sendt, så GPS-en ikke sender hver eneste fiks. */
  const sistSendt = useRef<{ lat: number; lon: number; tid: number } | null>(null)
  useEffect(() => {
    if (!delerPosisjon || !delingskode || !gps || !enhetId || !signatur) return
    // Midnatt kan ha passert siden siste tegning; da er delingen over.
    if (!delerIDag(lagretDato)) return
    const ny = { lat: gps.coords.latitude, lon: gps.coords.longitude }
    const tid = Date.now()
    if (!skalSende(sistSendt.current, ny, tid)) return
    sistSendt.current = { ...ny, tid }
    void sendPosisjon(server, delingskode, enhetId, {
      navn: signatur,
      ...(rolle ? { rolle } : {}),
      lat: ny.lat,
      lon: ny.lon,
      nøyaktighet: gps.coords.accuracy,
    }).catch(() => {
      // Gikk den ikke, prøves det igjen ved neste fiks framfor å vente et minutt.
      sistSendt.current = null
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [delerPosisjon, delingskode, gps, enhetId, signatur, rolle, server])

  // Den som slutter å dele — med bryteren, eller fordi dagen er over — skal
  // være borte fra kartet nå, ikke om et kvarter.
  const delteFør = useRef<{ deler: boolean; kode?: string }>({ deler: false })
  useEffect(() => {
    const før = delteFør.current
    delteFør.current = { deler: delerPosisjon, kode: delingskode }
    if (!før.deler || (delerPosisjon && før.kode === delingskode) || !før.kode || !enhetId) return
    sistSendt.current = null
    void fjernPosisjon(server, før.kode, enhetId).catch(() => {})
    setLagPosisjoner((l) => l.filter((p) => p.enhet !== enhetId))
  }, [delerPosisjon, delingskode, enhetId, server])

  // Et nytt navn eller en ny rolle skal ut med en gang, ikke om et minutt.
  useEffect(() => {
    sistSendt.current = null
  }, [signatur, rolle, delingskode])

  const glemSendt = useCallback(() => {
    sistSendt.current = null
  }, [])

  return { lagPosisjoner, delerPosisjon, glemSendt }
}
