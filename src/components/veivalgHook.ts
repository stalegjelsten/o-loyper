import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { erPoengløype } from '../lib/etikett'
import { løypehindre, lovligeStrekk, stigningsgrunnlag, type Strekkvei } from '../lib/veivalg'
import { settLovligeVeier, type Løypeutkast } from '../lib/loypelegging'
import { nyVeivalgsarbeider, type Veivalgsarbeider } from '../lib/veivalgArbeider'
import { løypestigning, stigningsoppsett, veioppgaver, type Løypestigning } from '../lib/veivalgsoppgaver'
import { relieffEpsg } from '../lib/trykk/relieff'
import type { Affin } from '../lib/worldfil'
import type { Course, EventData, LovligVei, Punkt } from '../lib/types'

/** Kartet veiene regnes av, og hvor det ligger i terrenget. */
export interface Veivalgskart {
  /** Et kort merke for kartfila, likt på alle enhetene i laget. */
  merke: string
  /** Hvorfor kartet ikke kan brukes til å finne lovlige veier, eller `null`. */
  hvorforIkke: string | null
  projeksjon: { epsg: number; affin: Affin } | null
}

/** Så lenge løypa står i ro før veiene regnes, så ikke hvert grep starter et søk. */
const VENT_MS = 350

const nøkkel = (grunnlag: string, fraId: string, tilId: string) => `${grunnlag}|${fraId}|${tilId}`

export interface Veivalgsmotor {
  /** Den lovlige veien på et strekk i løypa: lagret, eller regnet uten å være lagret. */
  lovlig: (fraId: string, tilId: string) => Pick<LovligVei, 'punkter' | 'ingen' | 'egen'> | undefined
  /** Strekkene i løypa, med hva som er ferskt og hva som mangler. */
  strekk: Strekkvei[]
  regner: { ferdig: number; av: number } | null
  /** Noe blir regnet av seg selv straks: da skal ikke skjemaet be brukeren gjøre det. */
  venter: boolean
  /** Noe i den lovlige veien må løypeleggeren selv ta stilling til. */
  trengerSvar: boolean
  feil: string | null
  /** Regner alle strekkene i løypa på nytt, også når det er kartet som er endret. */
  regnPåNytt: () => void
  hvorforIkke: string | null
  /** Arbeideren, som `useVeivalgene` deler. */
  hentArbeider: () => Veivalgsarbeider
  stigning: {
    /** Det siste som er regnet for løypa, eller `null`. */
    siste: Løypestigning | null
    /** Om `siste` fortsatt gjelder løypa slik den er nå. */
    fersk: boolean
    /** Merket stigningen i løypa må ha for å være fersk. */
    grunnlag: string
    regner: boolean
    feil: string | null
    regn: () => Promise<Løypestigning | null>
  }
}

/**
 * Regner korteste lovlige vei og stigningen for løypa som er åpen, i en egen
 * arbeider (lib/veivalg.worker.ts).
 *
 * En løype som måles langs lovlig vei, får strekkene regnet av seg selv når en
 * post, et påtrykk eller merkingen er endret (`auto`). Resultatet legges inn i
 * steget som alt er gjort (`byttUt`), så det ikke blir sitt eget steg å angre.
 * Er det kartet som er byttet, røres ingenting før brukeren ber om det: ellers
 * endret lengden seg uten at noen hadde rørt løypa. `foreslå` regner alle
 * strekkene i løypa, til forslaget i verktøyet «Veivalg».
 */
export function useVeivalg({
  event,
  løype,
  kart,
  hentKart,
  auto,
  foreslå,
  byttUt,
  gjør,
}: {
  event: EventData
  løype: Course | null
  kart: Veivalgskart
  hentKart: () => Promise<ArrayBuffer>
  auto: boolean
  foreslå: boolean
  byttUt: (endring: (u: Løypeutkast) => Løypeutkast) => void
  gjør: (endring: (u: Løypeutkast) => Løypeutkast) => void
}): Veivalgsmotor {
  const arbeider = useRef<Veivalgsarbeider | null>(null)
  const husket = useRef(new Map<string, Punkt[] | null>())
  const [versjon, setVersjon] = useState(0)
  const [regner, setRegner] = useState<Veivalgsmotor['regner']>(null)
  const [feil, setFeil] = useState<string | null>(null)
  const [stigninger, setStigninger] = useState<ReadonlyMap<string, Løypestigning>>(new Map())
  const [regnerStigning, setRegnerStigning] = useState(false)
  const [stigningfeil, setStigningfeil] = useState<{ løypeId: string; tekst: string } | null>(null)
  const nå = useRef({ event, løype, kart, hentKart, byttUt, gjør })
  nå.current = { event, løype, kart, hentKart, byttUt, gjør }

  const hentArbeider = useCallback(
    () => (arbeider.current ??= nyVeivalgsarbeider(() => nå.current.hentKart())),
    [],
  )
  // Et nytt kart leses på nytt, og arbeideren stopper når løypeleggeren lukkes.
  useEffect(() => {
    setFeil(null)
    return () => {
      arbeider.current?.stopp()
      arbeider.current = null
    }
  }, [kart.merke])

  const finnHusket = useCallback((s: Strekkvei): Punkt[] | null | undefined => {
    const her = husket.current.get(nøkkel(s.grunnlag, s.fra.id, s.til.id))
    if (her !== undefined) return her
    const motsatt = husket.current.get(nøkkel(s.grunnlag, s.til.id, s.fra.id))
    return motsatt && [...motsatt].reverse()
  }, [])

  /** Regner strekkene som ikke er regnet før. Kaster når kartet ikke kan leses. */
  const regn = useCallback(
    async (ev: EventData, l: Course, strekk: readonly Strekkvei[], signal?: AbortSignal) => {
      const mangler = strekk.filter((s) => !s.merket && finnHusket(s) === undefined)
      if (mangler.length === 0) return
      const perId = new Map(mangler.map((s) => [`${s.fra.id}\0${s.til.id}`, s]))
      let ferdig = 0
      setRegner({ ferdig, av: mangler.length })
      try {
        await hentArbeider().veier(
          veioppgaver(ev, l, mangler),
          løypehindre(ev, l),
          ev.mapScale / 1000,
          (id, vei) => {
            const s = perId.get(id)
            if (!s) return
            husket.current.set(nøkkel(s.grunnlag, s.fra.id, s.til.id), vei ? vei.punkter : null)
            setRegner({ ferdig: ++ferdig, av: mangler.length })
          },
          signal,
        )
      } finally {
        setRegner(null)
        setVersjon((v) => v + 1)
      }
    },
    [finnHusket, hentArbeider],
  )

  /** Utkastet med det som er regnet, lagt inn i løypene som måles langs lovlig vei. */
  const medHuskede = useCallback(
    (u: Løypeutkast, bare?: { løypeId: string; også: ReadonlySet<Strekkvei['status']> }): Løypeutkast => {
      let ut = u
      for (const l of u.event.courses) {
        if (l.lengdemåling !== 'lovlig' || (bare && l.id !== bare.løypeId)) continue
        const nye = lovligeStrekk(ut.event, l, nå.current.kart.merke).flatMap((s) => {
          const skal = bare ? bare.også.has(s.status) : s.status === 'mangler' || s.status === 'endret'
          if (!skal || s.vei?.egen) return []
          const punkter = finnHusket(s)
          if (punkter === undefined) return []
          return [{ fraId: s.fra.id, tilId: s.til.id, vei: punkter && { punkter }, grunnlag: s.grunnlag }]
        })
        ut = settLovligeVeier(ut, l.id, nye)
      }
      return ut
    },
    [finnHusket],
  )

  const strekk = useMemo(
    () => (løype && !erPoengløype(løype) ? lovligeStrekk(event, løype, kart.merke) : []),
    [event, løype, kart.merke],
  )
  const perPar = useMemo(() => new Map(strekk.map((s) => [`${s.fra.id}\0${s.til.id}`, s])), [strekk])

  // Regner i bakgrunnen: løypene som måles langs lovlig vei, og forslagene til veivalg.
  useEffect(() => {
    if (kart.hvorforIkke || (!auto && !foreslå)) return
    const avbrudd = new AbortController()
    const venter = window.setTimeout(async () => {
      try {
        setFeil(null)
        if (auto) {
          for (const l of event.courses) {
            if (l.lengdemåling !== 'lovlig' || erPoengløype(l)) continue
            const trengs = lovligeStrekk(event, l, kart.merke).filter(
              (s) => (s.status === 'mangler' || s.status === 'endret') && !s.vei?.egen,
            )
            await regn(event, l, trengs, avbrudd.signal)
            if (avbrudd.signal.aborted) return
          }
          nå.current.byttUt((u) => medHuskede(u))
        }
        if (foreslå && løype) await regn(event, løype, strekk.filter((s) => s.status !== 'fersk'), avbrudd.signal)
      } catch (e) {
        if (!avbrudd.signal.aborted) setFeil(e instanceof Error ? e.message : String(e))
      }
    }, VENT_MS)
    return () => {
      window.clearTimeout(venter)
      avbrudd.abort()
    }
  }, [event, løype, strekk, kart.merke, kart.hvorforIkke, auto, foreslå, regn, medHuskede])

  const regnPåNytt = useCallback(() => {
    const { event: ev, løype: l, kart: k } = nå.current
    if (!l || k.hvorforIkke) return
    void (async () => {
      try {
        setFeil(null)
        await regn(ev, l, lovligeStrekk(ev, l, k.merke).filter((s) => s.status !== 'fersk' && !s.vei?.egen))
        nå.current.gjør((u) => medHuskede(u, { løypeId: l.id, også: new Set(['mangler', 'endret', 'kart']) }))
      } catch (e) {
        setFeil(e instanceof Error ? e.message : String(e))
      }
    })()
  }, [regn, medHuskede])

  const georef = kart.projeksjon ? `${kart.projeksjon.epsg}:${kart.projeksjon.affin.map((v) => v.toFixed(3)).join()}` : ''
  const grunnlag = useMemo(
    () => (løype && !erPoengløype(løype) ? stigningsgrunnlag(event, løype, kart.merke, georef) : ''),
    [event, løype, kart.merke, georef],
  )
  const regnStigning = useCallback(async (): Promise<Løypestigning | null> => {
    const { event: ev, løype: l, kart: k } = nå.current
    if (!l) return null
    setStigningfeil(null)
    setRegnerStigning(true)
    try {
      if (!k.projeksjon) throw new Error('Kartet er ikke georeferert, så høydene kan ikke hentes.')
      if (!relieffEpsg(k.projeksjon.epsg)) {
        throw new Error('Kartet må være georeferert i UTM 32, 33 eller 35 for å regne stigningen.')
      }
      const alle = lovligeStrekk(ev, l, k.merke)
      if (!k.hvorforIkke) {
        // Strekkene uten et tegnet veivalg regnes langs korteste lovlige vei. Går
        // ikke det, er streken det nest beste.
        await regn(ev, l, alle.filter((s) => s.status !== 'fersk')).catch(() => undefined)
      }
      const per = new Map(alle.map((s) => [`${s.fra.id}\0${s.til.id}`, s]))
      const oppsett = stigningsoppsett(ev, l, (a, b) => {
        const s = per.get(`${a.id}\0${b.id}`)
        return s && s.status !== 'fersk' ? finnHusket(s) : undefined
      })
      const varianter = await hentArbeider().stigning({
        epsg: k.projeksjon.epsg,
        affin: k.projeksjon.affin,
        baner: oppsett.par.map((p) => p.bane),
        rekker: oppsett.rekker,
      })
      const s = løypestigning(
        oppsett,
        varianter,
        ev.mapScale,
        stigningsgrunnlag(ev, l, k.merke, `${k.projeksjon.epsg}:${k.projeksjon.affin.map((v) => v.toFixed(3)).join()}`),
      )
      setStigninger((m) => new Map(m).set(l.id, s))
      return s
    } catch (e) {
      setStigningfeil({ løypeId: l.id, tekst: e instanceof Error ? e.message : String(e) })
      return null
    } finally {
      setRegnerStigning(false)
    }
  }, [regn, finnHusket, hentArbeider])

  const siste = (løype && stigninger.get(løype.id)) ?? null
  const måles = løype?.lengdemåling === 'lovlig' && !kart.hvorforIkke
  const gamle = strekk.filter((s) => !s.merket && s.status !== 'fersk')
  const venter = måles && auto && !feil && gamle.some((s) => !s.vei?.egen && s.status !== 'kart')
  const trengerSvar =
    måles && gamle.some((s) => (s.vei?.egen ? s.status === 'endret' : s.status === 'kart' || !auto || Boolean(feil)))
  return useMemo(
    () => ({
      lovlig: (fraId, tilId) => {
        const s = perPar.get(`${fraId}\0${tilId}`)
        if (!s) return undefined
        if (s.vei && (s.status === 'fersk' || s.vei.egen)) return s.vei
        const punkter = finnHusket(s)
        if (punkter === undefined) return s.vei
        return punkter ? { punkter } : { punkter: [], ingen: true }
      },
      strekk,
      regner,
      venter,
      trengerSvar,
      feil,
      regnPåNytt,
      hvorforIkke: kart.hvorforIkke,
      hentArbeider,
      stigning: {
        siste,
        fersk: siste?.grunnlag === grunnlag,
        grunnlag,
        regner: regnerStigning,
        feil: stigningfeil && stigningfeil.løypeId === løype?.id ? stigningfeil.tekst : null,
        regn: regnStigning,
      },
    }),
    // `versjon` teller opp når noe nytt er husket.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [perPar, finnHusket, versjon, strekk, regner, venter, trengerSvar, feil, regnPåNytt, kart.hvorforIkke, hentArbeider, siste, grunnlag, regnerStigning, stigningfeil, løype?.id, regnStigning],
  )
}
