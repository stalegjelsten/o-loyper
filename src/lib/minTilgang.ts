import { useCallback, useEffect, useState } from 'react'
import { hentMinTilgang, type ServerConfig } from './server'
import { lesLenkemodus } from './gjestelenke'
import { harRett, lesNivå, type MinTilgang, type Rett } from './tilgang'

/**
 * Nivået denne brukeren har i arrangementet som er åpent.
 *
 * Serveren er fasiten og avviser det man ikke har lov til (se `KREVER` i
 * `server/src/api.ts`). Det appen gjør med nivået, er å la være å tilby det som
 * uansett ville blitt avvist: en postutsetter skal ikke tegne en løype i en
 * time og så få vite at den ikke kan lagres.
 *
 * Siste svar huskes på enheten, så verktøyene ikke dukker opp og forsvinner
 * hver gang appen åpnes uten dekning.
 */

const nøkkel = (eventId: string, kode: string, brukerId?: string | null) =>
  `tilgang:${eventId}:${kode}:${brukerId ?? ''}`

function husket(eventId: string, kode: string, brukerId?: string | null): MinTilgang | null {
  try {
    const rå = localStorage.getItem(nøkkel(eventId, kode, brukerId))
    if (!rå) return null
    const lest = JSON.parse(rå) as Partial<MinTilgang>
    const nivå = lesNivå(lest.nivå)
    return nivå ? lesTilgang(lest, nivå) : null
  } catch {
    return null
  }
}

function lesTilgang(svar: Partial<MinTilgang>, nivå: MinTilgang['nivå']): MinTilgang {
  return medGjest(
    {
      nivå,
      styrt: svar.styrt === true,
      bruker: svar.bruker ?? null,
      ...(svar.privat === true ? { privat: true as const } : {}),
    },
    svar.gjest,
  )
}

/** Tar med hva en gjestelenke gir, når svaret sier det. Se `lib/gjestelenke.ts`. */
function medGjest(tilgang: MinTilgang, gjest: unknown): MinTilgang {
  if (!gjest || typeof gjest !== 'object') return tilgang
  const { modus, navn, løp } = gjest as { modus?: unknown; navn?: unknown; løp?: unknown }
  const lest = lesLenkemodus(modus)
  return lest
    ? {
        ...tilgang,
        gjest: { modus: lest, navn: typeof navn === 'string' ? navn : '', ...(løp === true ? { løp: true } : {}) },
      }
    : tilgang
}

function husk(eventId: string, kode: string, brukerId: string | null | undefined, tilgang: MinTilgang) {
  try {
    localStorage.setItem(nøkkel(eventId, kode, brukerId), JSON.stringify(tilgang))
  } catch {
    // Fullt eller stengt lager. Da spørres serveren neste gang.
  }
}

/**
 * Har brukeren retten?
 *
 * For et lokalt arrangement (`delt = false`), eller en server uten brukerstyrt
 * tilgang (`styrt = false`), gjelder alle retter. For et delt arrangement der
 * tilgangssvaret ennå ikke er mottatt (`tilgang === null`), feiler sjekken
 * lukket (bare `'se'` er tillatt) til serveren eller egen cache bekrefter nivået.
 */
export function kanMed(tilgang: MinTilgang | null, rett: Rett, delt = false): boolean {
  if (!tilgang) return !delt || rett === 'se'
  if (!tilgang.styrt) return true
  return harRett(tilgang.nivå, rett)
}

export function useMinTilgang(
  server: ServerConfig,
  eventId: string | undefined,
  kode: string | undefined,
  brukerId?: string | null,
): { tilgang: MinTilgang | null; kan: (rett: Rett) => boolean; hentPåNytt: () => void } {
  const delt = Boolean(eventId && kode)
  const [tilgang, setTilgang] = useState<MinTilgang | null>(() =>
    eventId && kode ? husket(eventId, kode, brukerId) : null,
  )
  const [runde, setRunde] = useState(0)

  useEffect(() => {
    if (!eventId || !kode) {
      setTilgang(null)
      return
    }
    setTilgang(husket(eventId, kode, brukerId))
    let avbrutt = false
    hentMinTilgang(server, kode)
      .then((svar) => {
        if (avbrutt) return
        const nivå = lesNivå(svar?.nivå)
        if (!nivå) return
        const ny = lesTilgang(svar, nivå)
        husk(eventId, kode, brukerId, ny)
        setTilgang(ny)
      })
      .catch(() => {
        // Uten dekning: det som er husket for denne brukeren/koden står; uten
        // husket svar forblir tilgangen null (fail-closed på skriveretter).
      })
    return () => {
      avbrutt = true
    }
  }, [server, eventId, kode, brukerId, runde])

  // Eieren kan ha endret nivået mens appen lå i lomma.
  useEffect(() => {
    const vedFramhenting = () => {
      if (document.visibilityState === 'visible') setRunde((n) => n + 1)
    }
    document.addEventListener('visibilitychange', vedFramhenting)
    return () => document.removeEventListener('visibilitychange', vedFramhenting)
  }, [])

  const kan = useCallback((rett: Rett) => kanMed(tilgang, rett, delt), [tilgang, delt])
  const hentPåNytt = useCallback(() => setRunde((n) => n + 1), [])
  return { tilgang, kan, hentPåNytt }
}
