import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { banelengde, legNøkkel } from '../lib/legs'
import { settValg, type Løypeutkast } from '../lib/loypelegging'
import { veioppslag } from '../lib/strekkmal'
import { relieffEpsg } from '../lib/trykk/relieff'
import { løypehindre, strekkgrunnlag, veistatus } from '../lib/veivalg'
import { iSammeRekkefølge, medBokstaver, utenAvviste, type VistStrekk, type VistValg } from '../lib/veivalgsliste'
import { veioppgaver } from '../lib/veivalgsoppgaver'
import type { Veivalgsarbeider } from '../lib/veivalgArbeider'
import type { Control, Course, EventData, Punkt, Veialternativ } from '../lib/types'
import type { Veivalgskart } from './veivalgHook'

const punkttekst = (punkter: readonly Punkt[]) => punkter.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')
const parnøkkel = (fraId: string, tilId: string, via: readonly Punkt[]) => `${fraId}|${tilId}|${punkttekst(via)}`

/** Så mange veier huskes: nok til en hel løype, også etter at en post er dratt lenge omkring. */
const MAKS_HUSKET = 3000

/** Minnet for det som er regnet, som slipper de eldste når det blir fullt. */
class Minne<T> {
  private kart = new Map<string, T>()
  les(nøkkel: string): T | undefined {
    return this.kart.get(nøkkel)
  }
  sett(nøkkel: string, verdi: T): void {
    this.kart.delete(nøkkel)
    this.kart.set(nøkkel, verdi)
    if (this.kart.size > MAKS_HUSKET) this.kart.delete(this.kart.keys().next().value!)
  }
}

export interface Veivalgene {
  /** Strekkene i løypa, i rekkefølge, med veivalgene på hvert. */
  strekk: VistStrekk[]
  /** Hvor mange strekk det gjenstår å finne veivalg på. */
  igjen: number
  feil: string | null
  /** Hvorfor stigningen mangler, når den gjør det. */
  høydefeil: string | null
  /** Om det hjelper å prøve å hente høydene igjen. */
  kanHenteHøyder: boolean
  /** Prøver igjen etter en feil. */
  prøvIgjen: () => void
  /** Veien innom punktene, regnet med en gang. `null` når kartet ikke viser noen. */
  finn: (fraId: string, tilId: string, via: readonly Punkt[]) => Promise<Punkt[] | null>
  /** Nye forslag på et strekk, uten å ta dem i bruk. */
  foreslå: (fraId: string, tilId: string) => Promise<Veialternativ[]>
}

/**
 * Holder veivalgene i løypa som er åpen, oppdatert: lengdene følger med mens en
 * post dras, og appen foreslår veivalg på strekk som ikke har noen.
 *
 * Forslagene ligger bare her, ikke i utkastet, til løypeleggeren rører dem: ellers
 * ble løypa endret bare av å se på den. De som er lagret, regnes om når en post,
 * et påtrykk eller merkingen er endret, og legges da inn i steget som alt er
 * gjort (`byttUt`), som korteste lovlige vei (`useVeivalg`). Er det kartet som er
 * byttet, vises de nye lengdene uten at noe lagres.
 */
export function useVeivalgene({
  event,
  løype,
  par,
  fokus,
  kart,
  hentArbeider,
  på,
  foreslår,
  drar,
  dras,
  auto,
  byttUt,
}: {
  /** Løypene slik de vises, med draget som pågår. */
  event: EventData
  løype: Course | null
  /** Strekkene løperne velger vei på selv. */
  par: readonly (readonly [string, string])[]
  /** Strekkene som regnes først, og mens noe dras: de brukeren ser på (`legNøkkel`). */
  fokus: ReadonlySet<string>
  kart: Veivalgskart
  hentArbeider: () => Veivalgsarbeider
  på: boolean
  /** Foreslår veivalg der det ikke er noen, og henter høydene. */
  foreslår: boolean
  drar: boolean
  /** Veivalgene på et strekk mens en av dem dras i. */
  dras: { nøkkel: string; valg: Veialternativ[] } | null
  auto: boolean
  byttUt: (endring: (u: Løypeutkast) => Løypeutkast) => void
}): Veivalgene {
  const [versjon, setVersjon] = useState(0)
  const [feil, setFeil] = useState<string | null>(null)
  const [høydefeil, setHøydefeil] = useState<string | null>(null)
  /** Veiene som er regnet, etter hva de er regnet av. */
  const veier = useRef(new Minne<Punkt[] | null>())
  /** Den siste veien gjennom punktene, uansett hvor postene sto. */
  const siste = useRef(new Minne<Punkt[]>())
  const forslag = useRef(new Map<string, { grunnlag: string; valg: Veialternativ[] }>())
  const høyder = useRef(new Minne<{ opp: number; ned: number }>())
  const meterPerMm = event.mapScale / 1000
  const hvorforIkke = kart.hvorforIkke

  const perId = useMemo(() => new Map(event.controls.map((c) => [c.id, c])), [event.controls])
  const strekk = useMemo((): (VistStrekk & { lagret: boolean })[] => {
    if (!på || !løype) return []
    const oppslag = veioppslag(event, løype.id)
    const grunnlagFor = strekkgrunnlag(event, løype, kart.merke)
    return par.flatMap(([fraId, tilId]) => {
      const fra = perId.get(fraId)
      const til = perId.get(tilId)
      if (!fra || !til) return []
      const nøkkel = legNøkkel(fraId, tilId)
      const grunnlag = grunnlagFor(fra, til)
      const lagret = dras?.nøkkel === nøkkel ? dras.valg : oppslag.valg(fraId, tilId)
      const foreslått = forslag.current.get(nøkkel)
      const avvist = oppslag.avvist(fraId, tilId)
      const valg = lagret ?? (foreslår && foreslått ? utenAvviste(foreslått.valg, avvist, [fra, til], meterPerMm) : [])
      const vis = (v: Veialternativ): Omit<VistValg, 'bokstav'> => {
        let punkter = v.punkter
        let fersk = true
        let ulovlig = false
        if (v.rett) punkter = v.via
        else if (!hvorforIkke) {
          const regnet = veier.current.les(`${grunnlag}|${parnøkkel(fraId, tilId, v.via)}`)
          if (regnet) punkter = regnet
          else if (regnet === null) {
            punkter = v.via
            ulovlig = true
          } else if (v.grunnlag !== grunnlag) {
            punkter = siste.current.les(parnøkkel(fraId, tilId, v.via)) ?? v.punkter
            fersk = false
          }
        }
        const bane = [{ x: fra.x, y: fra.y }, ...punkter, { x: til.x, y: til.y }]
        return {
          valg: v,
          bane,
          lengdeM: banelengde(bane) * meterPerMm,
          stigning: høyder.current.les(punkttekst(bane)) ?? null,
          fersk,
          ulovlig,
        }
      }
      return [
        {
          nøkkel,
          fra,
          til,
          grunnlag,
          lagret: Boolean(lagret),
          luftM: banelengde([fra, til]) * meterPerMm,
          ...medBokstaver(fra, til, valg.map(vis)),
          foreslått: !lagret,
          avvist,
          // Nye forslag hentes først når det som dras, er sluppet.
          venter: !lagret && foreslår && !drar && !hvorforIkke && foreslått?.grunnlag !== grunnlag,
        },
      ]
    })
    // `versjon` teller opp når noe nytt er regnet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [på, foreslår, drar, event, løype, par, perId, kart.merke, hvorforIkke, dras, meterPerMm, versjon])

  const nå = useRef({ event, løype, strekk, fokus, drar, foreslår, kart, meterPerMm })
  nå.current = { event, løype, strekk, fokus, drar, foreslår, kart, meterPerMm }

  /** Oppgaven til arbeideren for et strekk, med postene der de er nå. */
  const oppgaveFor = useCallback((fra: Control, til: Control, via?: readonly Punkt[]) => {
    const { event: ev, løype: l } = nå.current
    if (!l) return null
    const [oppgave] = veioppgaver(ev, l, [{ fra, til, merket: false, status: 'mangler', grunnlag: '' }])
    if (!oppgave) return null
    return { oppgave: via ? { ...oppgave, via: [...via] } : oppgave, hindre: løypehindre(ev, l) }
  }, [])

  const regnVeier = useCallback(
    async (s: { fra: Control; til: Control; grunnlag: string }, viaer: readonly (readonly Punkt[])[]) => {
      const oppgaver = viaer.flatMap((via, i) => {
        const o = oppgaveFor(s.fra, s.til, via)
        return o ? [{ ...o.oppgave, id: String(i) }] : []
      })
      const første = oppgaveFor(s.fra, s.til)
      if (oppgaver.length === 0 || !første) return
      await hentArbeider().veier(oppgaver, første.hindre, nå.current.meterPerMm, (id, vei) => {
        const par = parnøkkel(s.fra.id, s.til.id, viaer[Number(id)]!)
        veier.current.sett(`${s.grunnlag}|${par}`, vei && vei.punkter)
        if (vei) siste.current.sett(par, vei.punkter)
      })
    },
    [hentArbeider, oppgaveFor],
  )

  const hentForslag = useCallback(
    async (s: { fra: Control; til: Control; grunnlag: string }): Promise<Veialternativ[]> => {
      const o = oppgaveFor(s.fra, s.til)
      if (!o) return []
      const funnet = await hentArbeider().forslag(o.oppgave, o.hindre, nå.current.meterPerMm)
      return funnet.map(({ via, punkter }) => {
        const par = parnøkkel(s.fra.id, s.til.id, via)
        veier.current.sett(`${s.grunnlag}|${par}`, punkter)
        siste.current.sett(par, punkter)
        return { via, punkter, grunnlag: s.grunnlag, auto: true as const }
      })
    },
    [hentArbeider, oppgaveFor],
  )

  /**
   * Én ting regnes om gangen, og det neste velges når den er ferdig, ut fra
   * hvordan løypa er da. Slik følger lengdene en post som dras, uten at gamle
   * plasser hoper seg opp i kø.
   */
  const iGang = useRef(false)
  const arbeid = useCallback(async () => {
    if (iGang.current) return
    iGang.current = true
    try {
      for (;;) {
        const { strekk: alle, fokus: f, drar: d, foreslår: skalForeslå, kart: k } = nå.current
        if (k.hvorforIkke) return
        const først = alle.filter((s) => f.has(s.nøkkel))
        const resten = d ? [] : alle.filter((s) => !f.has(s.nøkkel))
        // Spør minnet, ikke det som er tegnet: tegningen kan henge et steg etter.
        const mangler = (s: (typeof alle)[number]) =>
          s.valg.filter(
            (v) => !v.fersk && veier.current.les(`${s.grunnlag}|${parnøkkel(s.fra.id, s.til.id, v.valg.via)}`) === undefined,
          )
        const skalHa = (liste: typeof alle) =>
          skalForeslå && !d
            ? liste.find((s) => s.venter && forslag.current.get(s.nøkkel)?.grunnlag !== s.grunnlag)
            : undefined
        const vei = først.find((s) => mangler(s).length > 0)
        const nytt = vei ? undefined : skalHa(først)
        const annen = vei || nytt ? undefined : resten.find((s) => mangler(s).length > 0)
        const s = vei ?? nytt ?? annen ?? skalHa(resten)
        if (!s) return
        if (s === vei || s === annen) await regnVeier(s, mangler(s).map((v) => v.valg.via))
        else {
          const nye = await hentForslag(s)
          forslag.current.set(s.nøkkel, {
            grunnlag: s.grunnlag,
            valg: iSammeRekkefølge(s.valg.map((v) => v.bane), nye, [s.fra, s.til], nå.current.meterPerMm),
          })
        }
        setFeil(null)
        setVersjon((v) => v + 1)
        // Slipper til tegningen, så det neste velges av løypa slik den er blitt.
        await new Promise((ferdig) => setTimeout(ferdig, 0))
      }
    } catch (e) {
      setFeil(e instanceof Error ? e.message : String(e))
    } finally {
      iGang.current = false
    }
  }, [regnVeier, hentForslag])

  // Et annet kart: det som er regnet, gjelder ikke lenger.
  useEffect(() => {
    setFeil(null)
    setHøydefeil(null)
    forslag.current.clear()
  }, [kart.merke])

  const trengs = strekk.some((s) => s.venter || s.valg.some((v) => !v.fersk))
  useEffect(() => {
    if (på && trengs && !feil) void arbeid()
  }, [på, trengs, feil, strekk, arbeid])

  // --- Det som er lagret, får veiene som er regnet på nytt ---
  useEffect(() => {
    if (!auto || drar || dras || !løype || hvorforIkke) return
    const utdaterte = strekk.filter(
      (s) =>
        s.lagret &&
        s.valg.every((v) => v.fersk) &&
        s.valg.some((v) => !v.valg.rett && !v.ulovlig && ['mangler', 'endret'].includes(veistatus(v.valg, s.grunnlag))),
    )
    if (utdaterte.length === 0) return
    byttUt((u) =>
      utdaterte.reduce(
        (ut, s) =>
          settValg(
            ut,
            løype.id,
            s.fra.id,
            s.til.id,
            s.valg.map(({ valg, bane, ulovlig }) =>
              valg.rett || ulovlig ? valg : { ...valg, punkter: bane.slice(1, -1), grunnlag: s.grunnlag },
            ),
          ),
        u,
      ),
    )
  }, [auto, drar, dras, løype, hvorforIkke, strekk, byttUt])

  // --- Stigningen ---
  const projeksjon = kart.projeksjon
  const kanHenteHøyder = Boolean(projeksjon && relieffEpsg(projeksjon.epsg))
  const henterHøyder = useRef(false)
  const utenHøyde = useMemo(
    () =>
      foreslår && kanHenteHøyder && !høydefeil
        ? strekk
            .filter((s) => !drar || fokus.has(s.nøkkel))
            .flatMap((s) => s.valg.filter((v) => v.fersk && !v.stigning).map((v) => v.bane))
        : [],
    [foreslår, kanHenteHøyder, høydefeil, strekk, drar, fokus],
  )
  useEffect(() => {
    if (utenHøyde.length === 0 || !projeksjon || henterHøyder.current) return
    henterHøyder.current = true
    void (async () => {
      try {
        // Postene er med, så høydene for hele løypa hentes på én gang.
        const postene = nå.current.strekk.flatMap((s) => [s.fra, s.til]).map(({ x, y }) => ({ x, y }))
        const varianter = await hentArbeider().stigning({
          epsg: projeksjon.epsg,
          affin: projeksjon.affin,
          baner: [...utenHøyde, postene],
          rekker: utenHøyde.map((_, i) => [i]),
        })
        utenHøyde.forEach((bane, i) => høyder.current.sett(punkttekst(bane), varianter[i]?.[0] ?? { opp: 0, ned: 0 }))
      } catch (e) {
        setHøydefeil(e instanceof Error ? e.message : String(e))
      } finally {
        henterHøyder.current = false
        setVersjon((v) => v + 1)
      }
    })()
  }, [utenHøyde, projeksjon, hentArbeider])

  const finn = useCallback(
    async (fraId: string, tilId: string, via: readonly Punkt[]) => {
      const s = nå.current.strekk.find((q) => q.fra.id === fraId && q.til.id === tilId)
      if (!s) return null
      await regnVeier(s, [via])
      return veier.current.les(`${s.grunnlag}|${parnøkkel(fraId, tilId, via)}`) ?? null
    },
    [regnVeier],
  )
  const foreslå = useCallback(
    async (fraId: string, tilId: string) => {
      const s = nå.current.strekk.find((q) => q.fra.id === fraId && q.til.id === tilId)
      return s ? hentForslag(s) : []
    },
    [hentForslag],
  )

  return useMemo(
    () => ({
      strekk,
      igjen: strekk.filter((s) => s.venter).length,
      feil,
      høydefeil:
        høydefeil ??
        (foreslår && !kanHenteHøyder
          ? projeksjon
            ? 'Høydene finnes bare for kart i UTM 32, 33 eller 35.'
            : 'Kartet er ikke georeferert, så stigningen kan ikke regnes.'
          : null),
      prøvIgjen: () => {
        setFeil(null)
        setHøydefeil(null)
      },
      kanHenteHøyder,
      finn,
      foreslå,
    }),
    [strekk, feil, høydefeil, foreslår, kanHenteHøyder, projeksjon, finn, foreslå],
  )
}
