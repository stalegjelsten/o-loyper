import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import type * as db from './db'
import { LØPSSPOR, erLøpsspor, type Løpssporinfo, medPuls } from './lopsspor'
import {
  Avspillingsklokke,
  HALE_STANDARD,
  avspillingsfarge,
  avspillingsklasser,
  avspillingsstartFraSøk,
  egenKlasse,
  fartForStrekk,
  fartsskala,
  fraPunkt,
  gjeldendeFarge,
  iPanelet,
  iDrag,
  iStrekk,
  klasserIUtvalget,
  lesAvspillingsstart,
  medFart,
  plassfarger,
  sporIUtvalget,
  tidslinje,
  ulikeFarger,
  vegvalg,
  type Avspillingsspor,
  type Avspillingsvalg,
  type Klasseutvalg,
  løypaIAvspillingen,
  løypaTil,
} from './avspilling'
import { fellespauser, fraStart, medJustertStart, samletVedPostene } from './avspillingstid'
import { RADIUS_STANDARD, byggLøpsløype, type Løpsløype } from './klokkelop'
import { gaflingskoder, løpsløyper, MAKS_GAFLINGER } from './klokkelopgafling'
import { finnVariant } from './gafling'
import { haversineM, mmToWgs84, wgs84ToMm } from './geo'
import {
  giLøpssporNavn,
  hentKlokkeløp,
  hentLøpsspor,
  skjulLøpsspor,
  slettLøpsspor,
  type ServerConfig,
} from './server'
import type { Kameraslag } from './kamera'
import { Sporkartlag } from './sporkartlag'
import { finnPasseringer, medNærmestePasseringer } from './stempling'
import { FILSPOR, erFilspor, type Sporkilde, type Sporvalg } from './loggspor'
import type { Kartfokus } from '../components/MapView'
import type { ControlStatus, EventData, Georef } from './types'
import type { Loggspor } from './posisjon'
import type { Bruker } from './tilgang'

/** Startene brukeren har justert (`medJustertStart`), i ms per spor. Bare på enheten: det er hvordan denne brukeren ser løpet. */
const STARTJUSTERING = 'avspilling.start'
/** Så mange justerte starter huskes, de nyeste. */
const MAKS_STARTJUSTERINGER = 200

function lesStartjustering(): Record<string, number> {
  try {
    const rå: unknown = JSON.parse(localStorage.getItem(STARTJUSTERING) ?? '{}')
    if (typeof rå !== 'object' || rå === null) return {}
    return Object.fromEntries(Object.entries(rå).filter(([, ms]) => typeof ms === 'number' && Number.isFinite(ms)))
  } catch {
    return {}
  }
}

/** Kameraet brukeren har valgt for løperen som følges, husket på enheten. */
const KAMERA = 'avspilling.kamera'
export interface Kameravalg {
  kamera: 'oversikt' | 'bakfra' | '3d'
  slag: Kameraslag
  /** Hvor mye høydene overdrives i 3D: 1 er slik terrenget er. */
  høyder: number
}
/** Valgene for høydene i 3D. */
export const HØYDER_3D = [1, 1.5, 2] as const

function lesKamera(): Kameravalg {
  try {
    const [kamera, slag, høyder] = (localStorage.getItem(KAMERA) ?? '').split(',')
    return {
      kamera: kamera === 'bakfra' || kamera === '3d' ? kamera : 'oversikt',
      slag: slag === 'levende' ? 'levende' : 'rolig',
      høyder: HØYDER_3D.find((h) => String(h) === høyder) ?? 1,
    }
  } catch {
    return { kamera: 'oversikt', slag: 'rolig', høyder: 1 }
  }
}

/**
 * Avspillingen av sporene: hvilke spor som spilles, klassen og strekket som
 * er valgt, og publikumsvisningen («Som publikum» og gjesten fra «Se sporene»).
 *
 * Klokka står utenfor React, og kartet lytter på den selv, se
 * lib/avspilling.ts. Her ligger bare hvilke spor som spilles og valgene.
 * Det avspillingen deler med resten av appen — sporene, valgene, området og
 * løypa i kartet — eies av App og kommer inn her.
 */
export function useAvspilling(valg: {
  /** Valgene i avspillingen; `null` når den ikke er åpen. Eies av App, som også nullstiller dem. */
  avspillingsvalg: Avspillingsvalg | null
  setAvspillingsvalg: Dispatch<SetStateAction<Avspillingsvalg | null>>
  /** Arrangementet som er åpent: valgene i avspillingen gjelder bare det. */
  arrangementId: string | undefined
  event: EventData | undefined
  georef: Georef | null
  /** Kartet ligger der Kartverket har høydemodellen, så det kan vises i 3D (`kanTerreng`). */
  kan3D: boolean
  statuses: Map<string, ControlStatus>
  server: ServerConfig
  delingskode: string | undefined
  kanFøre: boolean
  /** Løpet er åpnet fra «Se sporene» (`StoredEvent.avspilling`). */
  bareAvspilling: boolean
  innlogget: Bruker | null
  /** Appen er bare avspillingen (gjesten fra resultatsida). */
  avspillingsside: boolean
  /** «Som publikum» i Spor. */
  forhåndsvisPublikum: boolean
  publikumsvisning: boolean
  somPublikum: boolean
  setSomPublikum: (på: boolean) => void
  setPublikumsfane: (fane: 'kart' | 'resultater') => void
  område: string
  setOmråde: (område: 'spor') => void
  setView: (view: 'kart') => void
  /** Løypa kartet viser i avspillingen, eller `alle`: hooken setter den (`løypaIAvspillingen`). */
  setSporløype: (id: string) => void
  spor: Loggspor[]
  filspor: db.Filspor[]
  løpsspor: Løpssporinfo[]
  setLøpsspor: Dispatch<SetStateAction<Løpssporinfo[]>>
  /** Alle sporene med punktene som er hentet: lagets, filene og løpssporene. */
  alleSpor: readonly Sporkilde[]
  sporliste: Sporvalg[]
  visteSpor: Set<string>
  setVisteSpor: Dispatch<SetStateAction<Set<string>>>
  /** Sporene brukeren nettopp slo på i «Loggspor» eller lastet opp. Tømmes når de er framme. */
  nyeSpor: readonly string[]
  setNyeSpor: Dispatch<SetStateAction<readonly string[]>>
  oppdaterLøpsspor: () => Promise<unknown>
  setSporFeil: (feil: string | null) => void
  setSporDialog: (åpen: boolean) => void
}) {
  const {
    avspillingsvalg,
    setAvspillingsvalg,
    arrangementId,
    event,
    georef,
    kan3D,
    statuses,
    server,
    delingskode,
    kanFøre,
    bareAvspilling,
    innlogget,
    avspillingsside,
    forhåndsvisPublikum,
    publikumsvisning,
    somPublikum,
    setSomPublikum,
    setPublikumsfane,
    område,
    setOmråde,
    setView,
    setSporløype,
    spor,
    filspor,
    løpsspor,
    setLøpsspor,
    alleSpor,
    sporliste,
    visteSpor,
    setVisteSpor,
    nyeSpor,
    setNyeSpor,
    oppdaterLøpsspor,
    setSporFeil,
    setSporDialog,
  } = valg
  /** Strekket eller draget adressen ba om (fra resultatsida). */
  const [startvalg] = useState(() => avspillingsstartFraSøk(location.search))
  /**
   * Om klassen i velgeren er valgt av appen (`flest`, `egen`) eller av
   * brukeren (`selv`), se der avspillingen åpner i en klasse.
   */
  const klasseValgt = useRef<'ingen' | 'flest' | 'egen' | 'selv'>('ingen')
  const [avspillingsklasse, setAvspillingsklasse] = useState<string>('alle')
  const [klasseutvalg, setKlasseutvalg] = useState<Klasseutvalg>('klasse')
  // Klassen, løperen og strekket hører til arrangementet de ble valgt i: et
  // annet kan ha løyper med de samme id-ene.
  useEffect(() => {
    klasseValgt.current = 'ingen'
    setAvspillingsklasse('alle')
    setKlasseutvalg('klasse')
    setAvspillingsvalg(null)
  }, [arrangementId, setAvspillingsvalg])
  /** Kodene til klokkeløpene i arrangementet, til resultatsida i forhåndsvisningen. */
  const [løpskoder, setLøpskoder] = useState<Map<string, string>>(new Map())

  const avspillingsklokke = useMemo(() => new Avspillingsklokke(), [])
  useEffect(() => () => avspillingsklokke.pause(), [avspillingsklokke])
  /**
   * Løypene i løypefila slik klokka ville fått dem, til å stemple spor som
   * ikke har tider ved postene (lastet opp i «Loggspor»). Se `finnPasseringer`.
   */
  const stemplingsløyper = useMemo((): Løpsløype[] => {
    if (avspillingsvalg === null || !georef || !event) return []
    return event.courses.flatMap((løype) => {
      try {
        // Hver gafling for seg, så strekkene er de løperen løp.
        return løpsløyper(event, løype, gaflingskoder(event, løype).slice(0, MAKS_GAFLINGER), (l) =>
          byggLøpsløype(l, event.controls, statuses, (x, y) => mmToWgs84(georef, x, y)),
        )
      } catch {
        return []
      }
    })
  }, [avspillingsvalg !== null, georef, event, statuses]) // eslint-disable-line react-hooks/exhaustive-deps
  /**
   * Postene i hver løype (start, poster, mål) som id-er i løypefila, i samme
   * rekkefølge som tidene i passeringene (`byggLøpsløype`). Med dem kjennes
   * like løyper og felles strekk igjen når klasser slås sammen.
   */
  const stemplede = useMemo(() => {
    const slag = new Map((event?.controls ?? []).map((c) => [c.id, c.kind]))
    return (ider: readonly string[]) =>
      ider.filter((id) => {
        const k = slag.get(id)
        return k === 'start' || k === 'normal' || k === 'finish'
      })
  }, [event])
  const løypeposter = useMemo(
    () => new Map((event?.courses ?? []).map((c) => [c.id, stemplede(c.controlIds)])),
    [event, stemplede],
  )
  const alleAvspillingsspor = useMemo((): Avspillingsspor[] => {
    if (!avspillingsvalg || !georef) return []
    const iLista = new Set(sporliste.map((v) => v.enhet))
    // Sporene som er skjult for alle, spilles ikke av (se `navngiLøper`).
    for (const l of løpsspor) if (l.skjult) iLista.delete(LØPSSPOR + l.id)
    const passeringer = new Map(løpsspor.map((l) => [LØPSSPOR + l.id, l.passeringer ?? null]))
    return alleSpor
      .filter((s) => visteSpor.has(s.enhet) && iLista.has(s.enhet) && s.punkter.length > 0)
      .sort((a, b) => a.navn.localeCompare(b.navn, 'nb') || a.enhet.localeCompare(b.enhet))
      .map((s, n) => {
        // Meterne løpt, til strekkanalysen: kartets millimeter kjenner ikke målestokken.
        let m = 0
        const punkter = medPuls(
          medFart(
            s.punkter.map(([lat, lon, t], i) => {
              const [x, y] = wgs84ToMm(georef, lat, lon)
              if (i > 0) m += haversineM(s.punkter[i - 1][0], s.punkter[i - 1][1], lat, lon)
              return { x, y, t, m }
            }),
          ),
          s.puls,
        )
        // Et spor uten tider fra klokkeløpet stemples her, mot løypene i fila.
        // Klokkas stemplinger (der den kom innenfor radiusen) flyttes dit
        // sporet var nærmest posten, som for spor fra fil. I et løp som er
        // ferdig, har serveren alt gjort det.
        const fraKlokka = passeringer.get(s.enhet) ?? null
        const løypa = fraKlokka ? stemplingsløyper.find((l) => l.id === løypaTil(fraKlokka)) : undefined
        const fraServeren =
          fraKlokka && løypa ? medNærmestePasseringer(fraKlokka, løypa, s.punkter, RADIUS_STANDARD) : fraKlokka
        const beregnet = fraServeren
          ? null
          : finnPasseringer(stemplingsløyper, RADIUS_STANDARD, s.punkter)
        const pass = fraServeren ?? beregnet
        const løypeIFila = pass?.gafling ? event?.courses.find((c) => c.id === pass.løype) : undefined
        const variant = løypeIFila ? finnVariant(event!, løypeIFila, pass!.gafling) : null
        const poster = variant ? stemplede(variant.controlIds) : pass ? løypeposter.get(pass.løype) : undefined
        return {
          id: s.enhet,
          navn: s.navn,
          farge: avspillingsfarge(n),
          ...(poster ? { poster } : {}),
          passeringer: pass,
          beregnet: beregnet !== null,
          fartsskala: fartsskala(punkter),
          punkter,
        }
      })
  }, [avspillingsvalg !== null, georef, alleSpor, sporliste, visteSpor, løpsspor, stemplingsløyper, løypeposter]) // eslint-disable-line react-hooks/exhaustive-deps
  /**
   * Klassen øverst, i Spor og for publikum, siler løperne: bare de som løp
   * den, spilles, med fargene delt ut på nytt så de står lengst mulig fra
   * hverandre. «Vis» ved siden av slår sammen med
   * klassene som har samme løype, eller felles strekk, eller viser alle
   * sporene (`klassegruppe`). Klassene står i løypefila (`Course.klasser`,
   * `avspillingsklasser`), og løperen valgte sin på klokka eller ved
   * opplastingen (`Passeringer.klasse`). Løypa i kartet følger klassen, men
   * også strekket og løperen som er valgt (`løypaIAvspillingen`).
   */
  const klasseliste = useMemo(() => avspillingsklasser(event?.courses ?? []), [event])
  /**
   * Klokkeløpet publikum ville sett i forhåndsvisningen: det med det
   * nyeste sporet. Gjesten fra
   * «Se sporene» får bare sporene i ett løp, og spor uten løp (lastet opp i
   * «Loggspor») ser hen ikke.
   */
  const publikumsløp = useMemo(() => {
    let nyest: Løpssporinfo | null = null
    for (const s of løpsspor) if (s.løp && (!nyest || s.opprettet > nyest.opprettet)) nyest = s
    return nyest?.løp ?? null
  }, [løpsspor])
  const publikumsider = useMemo(
    () => new Set(løpsspor.filter((s) => publikumsløp && s.løp === publikumsløp).map((s) => LØPSSPOR + s.id)),
    [løpsspor, publikumsløp],
  )
  const flereLøp = useMemo(() => new Set(løpsspor.map((s) => s.løp).filter(Boolean)).size > 1, [løpsspor])
  const [startjustering, setStartjustering] = useState(lesStartjustering)
  /**
   * Sporene avspillingen velger fra: i forhåndsvisningen bare dem publikum
   * ser, med fargene delt ut på nytt, og med startene brukeren har justert.
   */
  const avspillingsgrunnlag = useMemo(
    () =>
      (forhåndsvisPublikum
        ? alleAvspillingsspor
            .filter((s) => publikumsider.has(s.id))
            // Publikum får ikke pulsen til løperne, se `fårPuls` på serveren.
            .map((s, n) => ({ ...s, farge: avspillingsfarge(n), punkter: s.punkter.map(({ p: _puls, ...q }) => q) }))
        : alleAvspillingsspor
      ).map((s) => medJustertStart(s, startjustering[s.id] ?? 0)),
    [forhåndsvisPublikum, alleAvspillingsspor, publikumsider, startjustering],
  )
  const valgtKlasse = klasseliste.find((k) => k.nøkkel === avspillingsklasse) ?? null
  const sporILøypa = useMemo(
    () =>
      valgtKlasse
        ? sporIUtvalget(avspillingsgrunnlag, valgtKlasse, løypeposter, klasseutvalg).map((s, n) => ({
            ...s,
            farge: avspillingsfarge(n),
          }))
        : avspillingsgrunnlag,
    [avspillingsgrunnlag, valgtKlasse, løypeposter, klasseutvalg],
  )
  /** Hvor mange klasser hvert utvalg gir, til velgeren: et valg som ikke gir flere, står ikke der. */
  const utvalgsstørrelse = useMemo(() => {
    const n = (u: Klasseutvalg) => (valgtKlasse ? klasserIUtvalget(klasseliste, valgtKlasse, løypeposter, u) : 0)
    return { lik: n('lik'), felles: n('felles') }
  }, [klasseliste, valgtKlasse, løypeposter])
  /** Utvalget slik velgeren viser det: et som ikke gir flere klasser, er det samme som det mindre. */
  const synligUtvalg: Klasseutvalg =
    klasseutvalg === 'felles' && utvalgsstørrelse.felles <= utvalgsstørrelse.lik
      ? 'lik'
      : klasseutvalg
  const visUtvalg: Klasseutvalg = synligUtvalg === 'lik' && utvalgsstørrelse.lik <= 1 ? 'klasse' : synligUtvalg
  /** Med et strekk valgt: sporene kuttet til strekket, og alle starter der samtidig. */
  const valgtStrekk = avspillingsvalg?.strekk ?? null
  /** Med et drag i en intervalløype valgt: sporene kuttet til det, uten pausene, og alle starter samtidig. */
  const valgtDrag = valgtStrekk ? null : (avspillingsvalg?.drag ?? null)
  /** Uten strekk, med et punkt pekt ut i kartet: sporene derfra, med felles start. */
  const startpunkt = valgtStrekk || valgtDrag ? null : (avspillingsvalg?.startpunkt ?? null)
  /**
   * Hele løpet med felles start: sporene klippes til starten, og med «Fra
   * hver post» venter løperne på hverandre ved postene (`samletVedPostene`).
   */
  const fellesValgt = avspillingsvalg?.felles ?? false
  const samle = fellesValgt && (avspillingsvalg?.samle ?? false)
  /** Løperne i sammenligningen: da er det bare dem kartet viser. */
  const panel = avspillingsvalg?.panel ?? null
  const sammenlignes = useMemo(
    () => iPanelet(avspillingsvalg),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [panel, avspillingsvalg?.valgte, avspillingsvalg?.duell],
  )
  /** Løperne som ikke tegnes i kartet. */
  const skjultIKartet = useMemo(
    () =>
      sammenlignes
        ? sporILøypa.filter((s) => !sammenlignes.includes(s.id)).map((s) => s.id)
        : (avspillingsvalg?.skjult ?? []),
    [sammenlignes, sporILøypa, avspillingsvalg?.skjult],
  )
  // Ingen venter på en som er skjult i kartet.
  const skjulte = samle ? skjultIKartet : undefined
  const kuttetTilStrekk = useMemo(
    () =>
      valgtStrekk
        ? iStrekk(sporILøypa, valgtStrekk)
        : valgtDrag
          ? iDrag(sporILøypa, valgtDrag)
          : startpunkt
            ? fraPunkt(sporILøypa, startpunkt)
            : samle
              ? (samletVedPostene(sporILøypa, new Set(skjulte ?? [])) ?? fraStart(sporILøypa))
              : fellesValgt
                ? fraStart(sporILøypa)
                : sporILøypa,
    [sporILøypa, valgtStrekk, valgtDrag, startpunkt, samle, skjulte, fellesValgt],
  )
  // Kartet viser strekket som velges: alt løperne løp på det, dreid så
  // strekket peker opp (se `fokus` i MapView). Et drag vises helt, med nord
  // opp. Tilbake i hele løpet står nord opp igjen, med alle sporene. Bare når
  // strekket eller draget byttes, ikke når nye spor kommer inn.
  const [avspillingsfokus, setAvspillingsfokus] = useState<Kartfokus | null>(null)
  /** Hvor mye større løperne tegnes: mer enn 1 bare på en TV. */
  const [sporskala, setSporskala] = useState(1)
  /**
   * Legger strekket, draget eller hele løpet midt i kartet som det nå er. Også
   * når TV-visningen endrer størrelsen. Usann når ingen spor er hentet ennå.
   */
  const tilpassKartet = (): boolean => {
    const punkter = kuttetTilStrekk.flatMap((s) => s.punkter.map((p) => ({ x: p.x, y: p.y })))
    if (punkter.length === 0) return false
    // Retningen er fra posten til posten, slik løperne løp: snittet av der
    // sporene begynner og slutter på strekket.
    const snitt = (ender: { x: number; y: number }[]) => ({
      x: ender.reduce((sum, p) => sum + p.x, 0) / ender.length,
      y: ender.reduce((sum, p) => sum + p.y, 0) / ender.length,
    })
    setAvspillingsfokus({
      punkter,
      retning: valgtStrekk
        ? [
            snitt(kuttetTilStrekk.map((s) => s.punkter[0])),
            snitt(kuttetTilStrekk.map((s) => s.punkter[s.punkter.length - 1])),
          ]
        : null,
    })
    return true
  }
  /** Strekket eller draget ble valgt før sporene var hentet, som fra resultatsida: kartet legges på plass med det første. */
  const venterPåSpor = useRef(false)
  const haddeStrekk = useRef(false)
  const haddePanel = useRef(panel)
  useEffect(() => {
    // Sammenligningen åpner med hele løpet i kartet, også når kartet fulgte en løper.
    const åpnet = panel !== null && haddePanel.current === null
    haddePanel.current = panel
    if (!valgtStrekk && !valgtDrag && !haddeStrekk.current && !åpnet) return
    haddeStrekk.current = valgtStrekk !== null || valgtDrag !== null
    venterPåSpor.current = !tilpassKartet()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valgtStrekk, valgtDrag, panel])
  useEffect(() => {
    if (venterPåSpor.current) venterPåSpor.current = !tilpassKartet()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kuttetTilStrekk])
  /** Vegvalgene på strekket som er valgt: sporene gruppert etter veien de tok. */
  const vegvalgene = useMemo(
    () => (valgtStrekk ? vegvalg(kuttetTilStrekk) : []),
    [kuttetTilStrekk, valgtStrekk],
  )
  /**
   * Strekk for strekk får løperne fargen etter tiden på strekket (grønt for
   * den raskeste, mot rødt), med «Vegvalg» fargen til vegvalget sitt, og
   * med «Løper» sin egen. Fargene står også mens strekket spilles av. På et
   * drag har de sin egen, til «Tid» er valgt.
   */
  const strekkfarge = avspillingsvalg && (valgtStrekk || valgtDrag) ? gjeldendeFarge(avspillingsvalg) : 'løper'
  const avspillingsspor = useMemo(() => {
    const farge =
      strekkfarge === 'vegvalg'
        ? new Map(vegvalgene.flatMap((v) => v.ider.map((id) => [id, v.farge] as const)))
        : strekkfarge === 'plass'
          ? plassfarger(kuttetTilStrekk)
          : null
    if (sammenlignes) {
      const ulike = ulikeFarger(sporILøypa, sammenlignes)
      return kuttetTilStrekk.map((s) => ({ ...s, farge: ulike.get(s.id) ?? s.farge }))
    }
    if (!farge) return kuttetTilStrekk
    return kuttetTilStrekk.map((s) => ({ ...s, farge: farge.get(s.id) ?? s.farge }))
  }, [kuttetTilStrekk, vegvalgene, strekkfarge, sammenlignes, sporILøypa])
  const felles =
    (avspillingsvalg?.felles ?? false) || valgtStrekk !== null || valgtDrag !== null || startpunkt !== null
  const [kameravalg, setKameravalg] = useState(lesKamera)
  const velgKamera = useCallback((valg: Kameravalg) => {
    setKameravalg(valg)
    try {
      localStorage.setItem(KAMERA, [valg.kamera, valg.slag, valg.høyder].join())
    } catch {
      // Uten lagring gjelder valget til sida lastes på nytt.
    }
  }, [])
  /**
   * Valgene slik kartet og linja tegner dem: et strekk har alltid felles
   * start, og sporet bak løperen er hele strekket. I sammenligningen er det
   * hele sporet.
   */
  const virkeligeValg = useMemo(
    () =>
      avspillingsvalg
        ? {
            ...avspillingsvalg,
            felles,
            // Uten høyder her er 3D det samme kameraet, flatt.
            kamera: kameravalg.kamera === '3d' && !kan3D ? 'bakfra' : kameravalg.kamera,
            kameraslag: kameravalg.slag,
            ...(avspillingsvalg.strekk || avspillingsvalg.panel ? { hale: null } : {}),
          }
        : null,
    [avspillingsvalg, felles, kameravalg, kan3D],
  )
  /** «Spill av» er trykket, og avspillingen starter når sporene er hentet. */
  const skalStarte = useRef(false)
  const forrigeFelles = useRef(felles ? (samle ? 'samle' : 'felles') : 'egen')
  useEffect(() => {
    const { fra, til } = tidslinje(avspillingsspor, felles)
    avspillingsklokke.pauser = fellespauser(avspillingsspor, felles)
    avspillingsklokke.settGrenser(fra, til)
    // Tiden betyr noe annet med felles start (fra hver sin start) enn uten
    // (klokketid), og når løperne venter ved postene, så den begynner forfra
    // når valget endres.
    const slag = felles ? (samle ? 'samle' : 'felles') : 'egen'
    if (forrigeFelles.current !== slag) {
      forrigeFelles.current = slag
      avspillingsklokke.sett(fra)
    }
    if (skalStarte.current && til > fra) {
      skalStarte.current = false
      // Et strekk (fra resultatsida) står med hele strekket tegnet, se under.
      if (valgtStrekk) {
        avspillingsklokke.sett(til)
      } else {
        avspillingsklokke.sett(fra)
        avspillingsklokke.spill()
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avspillingsspor, felles, samle, avspillingsklokke])
  // Et nytt strekk spilles fra posten.
  // Et nytt punkt for felles start spilles også forfra.
  // Et strekk spilles saktere: farten for hele løpet ville spilt det ferdig
  // på noen sekunder (`fartForStrekk`). Farten fra før kommer tilbake når
  // hele løpet velges igjen.
  const forrigeStrekk = useRef<Avspillingsvalg['strekk']>(valgtStrekk)
  const forrigeStartpunkt = useRef<unknown>(startpunkt)
  const fartFørStrekk = useRef<number | null>(null)
  useEffect(() => {
    if (forrigeStrekk.current === valgtStrekk && forrigeStartpunkt.current === startpunkt) return
    const fraHeleLøpet = !forrigeStrekk.current
    const nyttStrekk = forrigeStrekk.current !== valgtStrekk
    forrigeStrekk.current = valgtStrekk
    forrigeStartpunkt.current = startpunkt
    // Et strekk åpner med hele strekket tegnet for alle, stående: slik ses
    // vegvalgene og hvem som var raskest med en gang. «Spill av» begynner
    // ved posten.
    // I sammenligningen gjelder det samme for hele løpet.
    if (valgtStrekk || panel) {
      avspillingsklokke.pause()
      avspillingsklokke.sett(avspillingsklokke.til)
    } else {
      avspillingsklokke.sett(avspillingsklokke.fra)
    }
    if (!nyttStrekk) return
    if (valgtStrekk) {
      if (fraHeleLøpet) fartFørStrekk.current = avspillingsklokke.fart
      avspillingsklokke.settFart(fartForStrekk(avspillingsklokke.til - avspillingsklokke.fra))
    } else if (fartFørStrekk.current !== null) {
      avspillingsklokke.settFart(fartFørStrekk.current)
      fartFørStrekk.current = null
    }
  }, [valgtStrekk, startpunkt, panel, avspillingsklokke])
  // Et nytt drag begynner forfra, og fortsetter å gå når avspillingen gikk.
  const forrigeDrag = useRef(valgtDrag)
  useEffect(() => {
    if (forrigeDrag.current === valgtDrag) return
    forrigeDrag.current = valgtDrag
    if (!valgtStrekk) avspillingsklokke.sett(avspillingsklokke.fra)
  }, [valgtDrag, valgtStrekk, avspillingsklokke])
  const settStartpunkt = useCallback((punkt: { x: number; y: number } | null) => {
    setAvspillingsvalg((v) =>
      v ? { ...v, live: false, startpunkt: punkt, ...(punkt ? { strekk: null, drag: null } : {}) } : v,
    )
  }, [])
  /**
   * Starten til én løper, justert av brukeren: `sett` med ms (0 tar den bort),
   * eller `herfra` til der løperen er i avspillingen nå.
   */
  const justertStart = useMemo(() => {
    const sett = (id: string, ms: number) =>
      setStartjustering((før) => {
        const { [id]: _borte, ...resten } = før
        const ny = Object.fromEntries(
          Object.entries(ms ? { ...resten, [id]: ms } : resten).slice(-MAKS_STARTJUSTERINGER),
        )
        try {
          localStorage.setItem(STARTJUSTERING, JSON.stringify(ny))
        } catch {
          // Uten lagring gjelder den til sida lastes på nytt.
        }
        return ny
      })
    return {
      ms: startjustering,
      sett,
      herfra: (id: string) => {
        const nå = avspillingsspor.find((s) => s.id === id)?.punkter[0]
        const uendret = alleAvspillingsspor.find((s) => s.id === id)
        if (!nå || !uendret) return
        const start = uendret.passeringer?.tider[0] ?? uendret.punkter[0].t
        sett(id, Math.round((felles ? nå.t + avspillingsklokke.t : avspillingsklokke.t) - start))
        avspillingsklokke.sett(felles ? 0 : avspillingsklokke.t)
      },
    }
  }, [startjustering, avspillingsspor, alleAvspillingsspor, felles, avspillingsklokke])
  const følgLøper = useCallback((id: string | null) => {
    setAvspillingsvalg((v) =>
      v ? { ...v, følg: id, ...(id && v.følg !== id ? { følgRetning: true } : {}) } : v,
    )
  }, [])
  const følgRetning = useCallback(
    (på: boolean) => {
      setAvspillingsvalg((v) => (v ? { ...v, følgRetning: på } : v))
      // Bak løperen er kursen alltid opp: snur brukeren kartet, er det oversikten hen vil ha.
      if (!på && kameravalg.kamera === 'bakfra') velgKamera({ ...kameravalg, kamera: 'oversikt' })
    },
    [kameravalg, velgKamera],
  )
  // Sanntidsmodus: synkroniserer klokka med `valg.live` og poller serveren
  // hvert 5. sekund mens fanen er synlig, uten å laste kartet på nytt.
  const erLive = Boolean(avspillingsvalg?.live)
  const oppdaterLøpssporRef = useRef(oppdaterLøpsspor)
  oppdaterLøpssporRef.current = oppdaterLøpsspor
  useEffect(() => {
    avspillingsklokke.settLive(erLive)
    if (!erLive || !delingskode) return
    const hent = () => {
      if (document.visibilityState !== 'visible') return
      void oppdaterLøpssporRef.current()
    }
    hent()
    const timer = window.setInterval(hent, 5_000)
    document.addEventListener('visibilitychange', hent)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', hent)
    }
  }, [erLive, delingskode, avspillingsklokke])

  /** Det sammenligningen legger i kartet: ruta skriver, og kartet lytter (lib/sporkartlag.ts). */
  const sporkartlag = useMemo(() => new Sporkartlag(), [])
  const postplass = useMemo(
    () => new Map((event?.controls ?? []).map((c) => [c.id, { x: c.x, y: c.y }])),
    [event],
  )
  const avspillingslag = useMemo(
    () =>
      virkeligeValg && avspillingsspor.length > 0 && (avspillingsside || område === 'spor')
        ? {
            // Løperne som er skjult med øyet i lista, tegnes ikke; tidslinja regnes likevel av alle.
            spor: skjultIKartet.length
              ? avspillingsspor.filter((s) => !skjultIKartet.includes(s.id))
              : avspillingsspor,
            valg: virkeligeValg,
            klokke: avspillingsklokke,
            postplass,
            skala: sporskala,
            sammenligning: sporkartlag,
            onFølg: følgLøper,
            onFølgRetning: følgRetning,
            onStartpunkt: settStartpunkt,
          }
        : null,
    [virkeligeValg, avspillingsspor, avspillingsklokke, postplass, sporkartlag, sporskala, skjultIKartet, følgLøper, følgRetning, settStartpunkt, avspillingsside, område],
  )
  /**
   * 3D: kameraet bak løperen kan se skrått ned på terrenget, og kartet blir
   * stående i 3D når løperen slippes, eller når 3D slås på uten at noen følges
   * (`fri3D`). Da styrer brukeren det med musa og fingrene.
   */
  const [fri3D, setFri3D] = useState(false)
  const følges = Boolean(avspillingsvalg?.følg)
  const er3D = kan3D && avspillingslag !== null && kameravalg.kamera === '3d' && (følges || fri3D)
  useEffect(() => {
    if (kameravalg.kamera !== '3d' || avspillingslag === null) setFri3D(false)
    else if (følges) setFri3D(true)
  }, [kameravalg.kamera, følges, avspillingslag === null]) // eslint-disable-line react-hooks/exhaustive-deps
  const [terrengstatus, setTerrengstatus] = useState<'henter' | 'klart' | 'flatt' | null>(null)
  const terreng = useMemo(
    () =>
      kan3D && avspillingslag !== null
        ? {
            på: er3D,
            georef,
            overdriv: kameravalg.høyder,
            status: terrengstatus,
            onStatus: setTerrengstatus,
            onVeksle: () => {
              velgKamera({ ...kameravalg, kamera: er3D ? 'oversikt' : '3d' })
              setFri3D(!er3D)
            },
          }
        : null,
    [kan3D, avspillingslag === null, er3D, georef, kameravalg, terrengstatus, velgKamera], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const spillAv = useCallback(() => {
    setSporDialog(false)
    if (!avspillingsside) setOmråde('spor')
    setView('kart')
    setAvspillingsvalg((v) => v ?? { felles: false, hale: HALE_STANDARD })
    // Fra begynnelsen, når tidslinja er satt: se effekten over. Står
    // avspillingen alt, er den kanskje satt fra før, og da starter den nå.
    if (avspillingsvalg && avspillingsklokke.til > avspillingsklokke.fra) {
      avspillingsklokke.sett(avspillingsklokke.fra)
      avspillingsklokke.spill()
    } else {
      skalStarte.current = true
    }
  }, [avspillingsvalg, avspillingsklokke, avspillingsside])

  // Når brukeren går til Spor-området i hovedappen, slås tilgjengelige spor på
  // og avspillingen åpnes automatisk, slik at man slipper å innom dialogen først.
  // Når man forlater Spor til f.eks. Løyper eller Poster, pauses avspillingen.
  useEffect(() => {
    if (avspillingsside) return
    if (område !== 'spor') {
      avspillingsklokke.pause()
      return
    }
    // Lagets spor slått på i Poster teller ikke: løpet skal fram her.
    if (![...visteSpor].some((e) => erLøpsspor(e) || erFilspor(e))) {
      const tilgjengelige =
        løpsspor.length > 0
          ? løpsspor.map((s) => LØPSSPOR + s.id)
          : filspor.length > 0
            ? filspor.map((f) => FILSPOR + f.id)
            : spor.map((s) => s.enhet)
      if (tilgjengelige.some((e) => !visteSpor.has(e))) {
        setVisteSpor(new Set([...visteSpor, ...tilgjengelige]))
      }
    }
    if (alleSpor.some((s) => s.punkter.length > 0 || visteSpor.has(s.enhet))) {
      setAvspillingsvalg((v) => v ?? { felles: løpsspor.length > 1, hale: HALE_STANDARD })
    }
  }, [område, avspillingsside, løpsspor, filspor, spor, alleSpor, visteSpor, avspillingsklokke])
  // Kom gjesten fra «Se sporene» på resultatsida, åpner appen rett i
  // avspillingen av alle sporene i løpet (server/src/lopsside.ts).
  // `avspiltFor` gjør at den startes én gang per åpning.
  const avspiltFor = useRef<string | null>(null)
  /** Lista over sporene er hentet (eller feilet), så avspillingsvisningen kan si at den er tom. */
  const [løpssporHentet, setLøpssporHentet] = useState(false)
  useEffect(() => {
    if (!avspillingsside || !delingskode || avspiltFor.current === delingskode) return
    avspiltFor.current = delingskode
    hentLøpsspor(server, delingskode)
      .then((liste) => {
        setLøpsspor(liste)
        setVisteSpor((v) => new Set([...v, ...liste.map((s) => LØPSSPOR + s.id)]))
        // Løperne startet hver for seg, så felles start er det som gir noe å
        // se på med en gang: alle ute samtidig, og tiden er løpstid.
        if (liste.length === 0) return
        const { strekk, drag } = startvalg
        const harStrekk = strekk && liste.some((s) => s.passeringer && løypaTil(s.passeringer) === strekk.løype)
        const harDrag =
          drag && liste.some((s) => s.passeringer?.løype === drag.løype && drag.nr <= (s.passeringer.drag?.length ?? -1))
        setAvspillingsvalg(
          (v) =>
            v ?? {
              felles: true,
              hale: HALE_STANDARD,
              strekk: harStrekk ? strekk : null,
              ...(harDrag ? { drag } : {}),
            },
        )
        spillAv()
      })
      .catch((feil) => setSporFeil(`Fikk ikke hentet sporene${feil instanceof Error ? `: ${feil.message}` : '.'}`))
      .finally(() => setLøpssporHentet(true))
    // Én gang når gjesten er inne; `spillAv` skifter identitet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avspillingsside, delingskode, server])

  /** Avspillingen er framme, i Spor eller for publikum. */
  const iAvspillingen = publikumsvisning || område === 'spor'
  /**
   * Hvem som løp hva, etter lista fra serveren: den kommer samlet, før
   * punktene, som hentes spor for spor. Sporene uten tider der stemples i
   * appen, og kommer med etter hvert.
   */
  const løpt = useMemo((): Avspillingsspor[] => {
    const fraLista = løpsspor.flatMap((s): Avspillingsspor[] => {
      const id = LØPSSPOR + s.id
      if (!s.passeringer || s.skjult || !visteSpor.has(id)) return []
      if (forhåndsvisPublikum && !publikumsider.has(id)) return []
      return [{ id, navn: s.navn, farge: '', punkter: [], passeringer: s.passeringer }]
    })
    const iLista = new Set(fraLista.map((s) => s.id))
    return [...fraLista, ...avspillingsgrunnlag.filter((s) => !iLista.has(s.id))]
  }, [løpsspor, visteSpor, forhåndsvisPublikum, publikumsider, avspillingsgrunnlag])

  // Løypa i kartet er den samme i Spor og for publikum.
  const sporløype = useMemo(
    () => løypaIAvspillingen(event?.courses ?? [], avspillingsvalg, valgtKlasse, løpt) ?? 'alle',
    [event, avspillingsvalg, valgtKlasse, løpt],
  )
  useEffect(() => setSporløype(sporløype), [sporløype, setSporløype])

  // Har løpet flere klasser, åpner avspillingen i klassen den innloggede
  // løp, når hen har løpt, og ellers i den flest har løpt — framfor alle
  // løperne oppå hverandre. Én gang, når sporene er inne; kommer innloggingen
  // etter, byttes det til klassen hens så lenge ingen har valgt selv.
  useEffect(() => {
    if (!iAvspillingen || !event || avspillingsgrunnlag.length === 0) return
    if (klasseValgt.current === 'egen' || klasseValgt.current === 'selv') return
    // Publikum er ikke logget inn, så forhåndsvisningen har ingen egen klasse.
    const egen = forhåndsvisPublikum ? null : egenKlasse(løpt, innlogget?.navn, klasseliste)
    // Åpnet i et drag i en annen løype enn hens: det er det hen trykket på.
    if (egen && (!valgtDrag || egen.løype === valgtDrag.løype)) {
      klasseValgt.current = 'egen'
      setAvspillingsklasse(egen.nøkkel)
      return
    }
    if (klasseValgt.current === 'flest') return
    klasseValgt.current = 'flest'
    if (klasseliste.length < 2 || valgtStrekk || valgtDrag) return
    const antall = (k: (typeof klasseliste)[number]) => sporIUtvalget(løpt, k, løypeposter, 'klasse').length
    const flest = [...klasseliste].sort((a, b) => antall(b) - antall(a))[0]
    if (flest && antall(flest) > 0) setAvspillingsklasse(flest.nøkkel)
  }, [iAvspillingen, forhåndsvisPublikum, event, avspillingsgrunnlag, løpt, valgtStrekk, valgtDrag, innlogget, klasseliste, løypeposter])
  /** Klassevelgeren i avspillingen: et strekk som ikke er med lenger, slippes. */
  /** Løypene som er med i utvalget rundt klassen `nøkkel`; `null`: alle. */
  const løyperIUtvalget = useCallback(
    (nøkkel: string, u: Klasseutvalg) => {
      const k = klasseliste.find((x) => x.nøkkel === nøkkel)
      if (!k) return null
      return new Set(sporIUtvalget(avspillingsgrunnlag, k, løypeposter, u).flatMap((s) => (s.passeringer ? [løypaTil(s.passeringer)] : [])))
    },
    [klasseliste, avspillingsgrunnlag, løypeposter],
  )
  const velgAvspillingsløype = useCallback(
    (nøkkel: string) => {
      klasseValgt.current = 'selv'
      const med = løyperIUtvalget(nøkkel, klasseutvalg)
      setAvspillingsvalg((v) => (v?.strekk && med && !med.has(v.strekk.løype) ? { ...v, strekk: null } : v))
      // Draget i en annen løype enn klassens slippes.
      const løype = klasseliste.find((k) => k.nøkkel === nøkkel)?.løype
      setAvspillingsvalg((v) => (v?.drag && løype && v.drag.løype !== løype ? { ...v, drag: null } : v))
      setAvspillingsklasse(nøkkel)
    },
    [løyperIUtvalget, klasseutvalg, klasseliste],
  )
  const velgKlasseutvalg = useCallback(
    (u: Klasseutvalg) => {
      const med = løyperIUtvalget(avspillingsklasse, u)
      setAvspillingsvalg((v) => (v?.strekk && med && !med.has(v.strekk.løype) ? { ...v, strekk: null } : v))
      setKlasseutvalg(u)
    },
    [løyperIUtvalget, avspillingsklasse],
  )

  // Står et spor brukeren nettopp slo på eller lastet opp, utenfor klassen som
  // er valgt, vises alle klassene. Ellers ble det slått på uten at noe kom fram.
  useEffect(() => {
    const inne = avspillingsgrunnlag.filter((s) => nyeSpor.includes(s.id)).map((s) => s.id)
    if (inne.length === 0) return
    setNyeSpor((v) => v.filter((id) => !inne.includes(id)))
    if (inne.some((id) => !sporILøypa.some((s) => s.id === id))) velgAvspillingsløype('alle')
  }, [nyeSpor, setNyeSpor, avspillingsgrunnlag, sporILøypa, velgAvspillingsløype])

  /**
   * «Som publikum» av og på. Inn: sporene i klokkeløpet slås på, og
   * avspillingen starter med felles start i klassen flest har løpt, som for
   * gjesten. Ut: sporene, valgene og klassen man hadde i Spor, kommer tilbake.
   */
  const førPublikum = useRef<{
    viste: Set<string>
    valg: Avspillingsvalg | null
    klasse: string
    klasseValgt: (typeof klasseValgt)['current']
    utvalg: Klasseutvalg
  } | null>(null)
  const vekslPublikum = (på: boolean) => {
    if (på === somPublikum) return
    if (på) {
      førPublikum.current = {
        viste: visteSpor,
        valg: avspillingsvalg,
        klasse: avspillingsklasse,
        klasseValgt: klasseValgt.current,
        utvalg: klasseutvalg,
      }
      klasseValgt.current = 'ingen'
      setAvspillingsklasse('alle')
      setKlasseutvalg('klasse')
      setVisteSpor((v) => new Set([...v, ...publikumsider]))
      setAvspillingsvalg({ felles: true, hale: HALE_STANDARD })
      setPublikumsfane('kart')
      skalStarte.current = true
      if (delingskode) {
        hentKlokkeløp(server, delingskode)
          .then((liste) => setLøpskoder(new Map(liste.map((l) => [l.id, l.kode]))))
          .catch(() => setLøpskoder(new Map()))
      }
    } else {
      avspillingsklokke.pause()
      const før = førPublikum.current
      førPublikum.current = null
      if (før) {
        setVisteSpor(før.viste)
        setAvspillingsvalg(før.valg)
        setAvspillingsklasse(før.klasse)
        klasseValgt.current = før.klasseValgt
        setKlasseutvalg(før.utvalg)
      }
    }
    setSomPublikum(på)
  }
  // «Kart og spor», «Se sporene», et strekk eller et drag på resultatsida i
  // forhåndsvisningen: tilbake til avspillingen, og i det som ble trykket.
  useEffect(() => {
    if (!forhåndsvisPublikum) return
    const mottak = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.data?.type !== 'lop-kart') return
      const { strekk, drag } = lesAvspillingsstart(e.data)
      setPublikumsfane('kart')
      if (strekk || drag) {
        setAvspillingsvalg((v) => ({ ...(v ?? { felles: true, hale: HALE_STANDARD }), strekk, drag: strekk ? null : drag }))
        skalStarte.current = true
      }
    }
    window.addEventListener('message', mottak)
    return () => window.removeEventListener('message', mottak)
  }, [forhåndsvisPublikum])
  const publikumsresultater = publikumsløp ? løpskoder.get(publikumsløp) ?? null : null
  // Går man ut av Spor på annet vis, går forhåndsvisningen også.
  useEffect(() => {
    if (område !== 'spor' && somPublikum) vekslPublikum(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [område, somPublikum])

  /**
   * Nytt navn på løperen bak et spor på serveren, fra avspillingen. Bare for
   * den som kan føre, og ikke i avspillingen fra en gjestelenke.
   */
  const navngiLøper = useMemo(() => {
    if (!delingskode || !kanFøre || bareAvspilling) return undefined
    return {
      kan: (id: string) => erLøpsspor(id),
      gi: async (id: string, navn: string) => {
        const sporId = id.slice(LØPSSPOR.length)
        await giLøpssporNavn(server, delingskode, sporId, navn)
        setLøpsspor((l) => l.map((s) => (s.id === sporId ? { ...s, navn } : s)))
      },
      // Skjult for alle: på serveren, så gjester og resten av laget slipper
      // det også. Avspillingen tar det ut (`alleAvspillingsspor`).
      skjul: async (id: string, skjult: boolean) => {
        const sporId = id.slice(LØPSSPOR.length)
        await skjulLøpsspor(server, delingskode, sporId, skjult)
        setLøpsspor((l) => l.map((s) => (s.id === sporId ? { ...s, skjult } : s)))
        if (skjult) {
          setAvspillingsvalg((v) =>
            v ? { ...v, skjult: v.skjult?.filter((x) => x !== id), følg: v.følg === id ? null : v.følg } : v,
          )
        }
      },
      slett: async (id: string) => {
        const sporId = id.slice(LØPSSPOR.length)
        await slettLøpsspor(server, delingskode, sporId)
        setLøpsspor((l) => l.filter((s) => s.id !== sporId))
        setVisteSpor((v) => {
          if (!v.has(id)) return v
          const ny = new Set(v)
          ny.delete(id)
          return ny
        })
        setAvspillingsvalg((v) =>
          v ? { ...v, skjult: v.skjult?.filter((x) => x !== id), følg: v.følg === id ? null : v.følg } : v,
        )
      },
      skjulte: løpsspor.filter((s) => s.skjult).map((s) => ({ id: LØPSSPOR + s.id, navn: s.navn })),
    }
  }, [delingskode, kanFøre, bareAvspilling, server, løpsspor])

  const lukkAvspilling = useCallback(() => {
    skalStarte.current = false
    avspillingsklokke.pause()
    setAvspillingsvalg(null)
  }, [avspillingsklokke])

  return {
    navngiLøper,
    justertStart,
    kameravalg,
    velgKamera,
    terreng,
    setSporskala,
    tilpassKartet,
    postplass,
    sporkartlag,
    utvalgsstørrelse,
    avspillingslag,
    publikumsresultater,
    avspillingsspor,
    alleAvspillingsspor,
    vekslPublikum,
    sporILøypa,
    klasseliste,
    vegvalgene,
    valgtStrekk,
    valgtDrag,
    avspillingsklokke,
    avspillingsfokus,
    visUtvalg,
    velgKlasseutvalg,
    velgAvspillingsløype,
    valgtKlasse,
    spillAv,
    publikumsløp,
    løpssporHentet,
    lukkAvspilling,
    flereLøp,
    avspillingsklasse,
    avspillingsgrunnlag,
  }
}
