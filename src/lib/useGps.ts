import { useEffect, useRef, useState, type RefObject } from 'react'
import { erFersk, ferskI, gpsFeiltekst } from './gpsalder'

export interface Gps {
  /** Den siste posisjonen enheten ga, også når den er blitt gammel. */
  gps: GeolocationPosition | null
  gpsError: string | null
  /** Om posisjonen fortsatt er til å stole på: det skjermen tegner etter. */
  gpsFersk: boolean
  /**
   * Når appen fikk posisjonen i `gps`. En ref fordi det leses i øyeblikket
   * noe stedfestes, se `erFersk` i gpsalder.ts.
   */
  gpsMottatt: RefObject<number>
}

/** Følger GPS-en så lenge appen er åpen, og holder rede på om posisjonen er fersk. */
export function useGps(): Gps {
  const [gps, setGps] = useState<GeolocationPosition | null>(null)
  const [gpsError, setGpsError] = useState<string | null>(null)
  const gpsMottatt = useRef(0)
  const [gpsFersk, setGpsFersk] = useState(false)

  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setGpsError('Enheten har ikke posisjonstjeneste.')
      return
    }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        gpsMottatt.current = Date.now()
        setGps(pos)
        setGpsFersk(true)
        setGpsError(null)
      },
      (err) => setGpsError(gpsFeiltekst(err)),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [])

  // Nettleseren sier ikke fra når posisjonene slutter å komme, så alderen må
  // følges herfra. Uret holder når appen er framme; kommer den fram igjen
  // etter å ha ligget i lomma, sjekkes det med en gang — tidsur står stille
  // mens telefonen sover. Se lib/gpsalder.ts.
  useEffect(() => {
    if (!gps) return
    const sjekk = () => setGpsFersk(erFersk(gpsMottatt.current, Date.now()))
    const ur = window.setTimeout(sjekk, ferskI(gpsMottatt.current, Date.now()) + 50)
    document.addEventListener('visibilitychange', sjekk)
    return () => {
      clearTimeout(ur)
      document.removeEventListener('visibilitychange', sjekk)
    }
  }, [gps])

  return { gps, gpsError, gpsFersk, gpsMottatt }
}
