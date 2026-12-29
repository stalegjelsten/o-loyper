import { useEffect, useRef, type RefObject } from 'react'
import { Marker, MercatorCoordinate, type Map as MapLibreMap } from 'maplibre-gl'
import {
  dreieplan,
  dreiningVed,
  fartsbiter,
  følgeutsnitt,
  iSegmenter,
  kortnavnene,
  løypaTil,
  mmPerMeter,
  posisjonVedTid,
  retningVed,
  sporetVed,
  stablLapper,
  strekktid,
  tidsmerker,
  utsnitt as sporutsnitt,
  varighet,
  vinkelsteg,
  type Avspillingsspor,
  type Dreiesteg,
  type Følgeutsnitt,
  type Tidsmerke,
} from '../lib/avspilling'
import { mmToSynth, synthToMm } from '../lib/geo'
import { dekketAvLinjene } from '../lib/helskjerm'
import {
  demp,
  kamerasted,
  levendeMål,
  NEDE,
  roligPlan,
  rundtLøperen,
  vinkel,
  type Glidende,
  type Kameraflate,
  type Kameramål,
  type Kameraplan,
  type Skråkamera,
} from '../lib/kamera'
import { jevntSpor } from '../lib/jevnspor'
import { sporVed, type Tidspunkt } from '../lib/lopsspor'
import { synligeMinutter } from '../lib/engangsspor'
import type { OcadMapResult } from '../lib/ocadMap'
import { dekketAvAvspillingen } from './Avspilling'
import { friSikt, SKRÅ, terrenghøyde } from '../lib/terreng'
import { settKildedata } from './kartkilde'
import { terrengetI, vedTerreng } from './kartlagTerreng'
import { LØPERPIL_BILDE, type Avspillingslag, type Kartspor } from './MapView'

/**
 * Luften (andel av bredden og høyden på hver side) rundt strekkene i
 * utsnittet kartet står stille på mens en løper følges, og hvor nær kanten
 * (andel av halve bredden eller høyden fra midten) løperen kan komme før et
 * nytt utsnitt lages.
 */
const FØLG_MARG = 0.1
const FØLG_KANT = 0.92
/** Kartet zoomes ikke så langt inn at det viser mindre enn så mange mm i høyden. */
const FØLG_MIN_HØYDE_MM = 40
/** Hvor lenge (ms, veggtid) kameraet bruker på å gli til et nytt utsnitt, mens tiden går og stoppet. */
const FØLG_OVERGANG_MS = 2000
const FØLG_OVERGANG_STOPPET_MS = 900
/** Myk inn og ut. */
const innOgUt = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)

/** Dreieplanen for et spor, regnet én gang per utgave av punktene og passeringene. */
const dreieplaner = new WeakMap<readonly Tidspunkt[], { passeringer: unknown; plan: Dreiesteg[] }>()
function planFor(spor: Avspillingsspor): Dreiesteg[] {
  const husket = dreieplaner.get(spor.punkter)
  if (husket && husket.passeringer === spor.passeringer) return husket.plan
  const plan = dreieplan(spor)
  dreieplaner.set(spor.punkter, { passeringer: spor.passeringer, plan })
  return plan
}

/**
 * Punktene som tegnes i avspillingen: sporet uten rykkene fra GPS-en
 * (`jevntSpor`), regnet én gang per utgave av punktene.
 */
const jevnede = new WeakMap<readonly Tidspunkt[], readonly Tidspunkt[]>()
function jevnet(punkter: readonly Tidspunkt[]): readonly Tidspunkt[] {
  let jevne = jevnede.get(punkter)
  if (!jevne) jevnede.set(punkter, (jevne = jevntSpor(punkter)))
  return jevne
}

/** Kartets millimeter per meter i sporet, husket per utgave av punktene. */
const skalaer = new WeakMap<readonly Tidspunkt[], number>()
function mmPerM(punkter: readonly Tidspunkt[]): number {
  let skala = skalaer.get(punkter)
  // Uten meter kjennes ikke målestokken: 0,1 mm er en meter i 1:10 000.
  if (skala === undefined) skalaer.set(punkter, (skala = mmPerMeter([{ punkter }]) ?? 0.1))
  return skala
}

/**
 * Kameraet bak løperen (`valg.kamera` `bakfra` og `3d`): stedet som står ved `NEDE`
 * (kartets mm), målestokken (logaritmen av piksler per mm) og retningen som er opp.
 * Det huskes utenfor effekten, så det ikke hopper når valgene endres.
 */
interface Bakkamera {
  følg: string
  x: Glidende
  y: Glidende
  s: Glidende
  opp: Glidende
  /** Der stedet står på skjermen, som glir når linja eller vinduet endrer størrelse. */
  sx: Glidende
  sy: Glidende
  /** I 3D: hvor bratt det ser ned (radianer), og høyden på bakken det ser på (meter, som den tegnes). */
  skrå: Glidende
  bakke: Glidende
  mål: Kameramål | null
  /** Målestokken brukeren har zoomet til, holdt fra strekk til strekk. */
  valgt: number | null
  /** Kameraet er kommet fram til løperen: da klippes et langt hopp, framfor å fare over kartet. */
  framme: boolean
  sist: number
}
const iRo = (v: number): Glidende => ({ v, fart: 0 })
/** I 3D følger høyden snittet av bakken så mange sekunder rundt løperen, så kameraet ikke dupper over hver haug. */
const BAKKE_SNITT_S = 3
/** Så ofte (ms) måles det som dekker kartet, mens kameraet går. */
const MÅL_DEKKET_MS = 200

/** Så lenge (ms, veggtid) står merket når en løper stempler. */
const STEMPLING_VARER_MS = 2600
/** Flere stemplinger enn dette på én gang (felles start mot den første posten) merkes ikke. */
const MAKS_STEMPLINGER = 12

/** Det som blir større på en TV: bredden på sporene, prikkene og pilene. */
const SKALERES = [
  ['spor-kant', 'line-width'],
  ['spor-kant', 'line-gap-width'],
  ['spor-linje', 'line-width'],
  ['spor-hode-kant', 'line-width'],
  ['spor-hode-kant', 'line-gap-width'],
  ['spor-hode-linje', 'line-width'],
  ['spor-hode-ende', 'circle-radius'],
  ['spor-hode-ende', 'circle-stroke-width'],
  ['spor-merke', 'icon-size'],
  ['spor-hode-merke', 'icon-size'],
  ['spor-hode-pil', 'icon-size'],
] as const
/** Målene slik stilen har dem, per kart, så de kan settes tilbake. */
const egneMål = new WeakMap<MapLibreMap, { mål: Map<string, unknown>; skala: number }>()

function skalerSporene(map: MapLibreMap, skala: number) {
  let egne = egneMål.get(map)
  if (!egne && skala === 1) return
  if (!egne) egneMål.set(map, (egne = { mål: new Map(), skala: 1 }))
  if (egne.skala === skala) return
  for (const [lag, mål] of SKALERES) {
    if (!map.getLayer(lag)) continue
    const nøkkel = `${lag}/${mål}`
    const ikon = mål === 'icon-size'
    if (!egne.mål.has(nøkkel)) {
      egne.mål.set(nøkkel, (ikon ? map.getLayoutProperty(lag, mål) : map.getPaintProperty(lag, mål)) ?? 1)
    }
    const eget = egne.mål.get(nøkkel)
    const nytt = skala === 1 ? eget : ['*', eget, skala]
    // Uttrykket er stilens eget ganget med et tall, så typen kjennes ikke her.
    if (ikon) map.setLayoutProperty(lag, mål, nytt as never)
    else map.setPaintProperty(lag, mål, nytt as never)
  }
  egne.skala = skala
}

/** Minste tid mellom to utgaver av linjene bak løperne i avspillingen; løperne selv tegnes for hvert bilde. */
const TEGNEPAUSE_MS = 100

/**
 * Loggsporene i kartet, og avspillingen av dem: linjene, løperne med
 * navnelapper, og kameraet som følger en løper eller kursen.
 *
 * Et linjelag framfor markører: et spor kan ha tusenvis av punkter, og skal
 * ligge under prikkene og postene, ikke oppå dem.
 */
export function useSporlag(
  mapRef: RefObject<MapLibreMap | null>,
  følgZoomRef: RefObject<{ følg: string | null; tillegg: number }>,
  lag: { spor: Kartspor[] | undefined; avspilling: Avspillingslag | null | undefined; mapData: OcadMapResult },
): void {
  const { spor, avspilling, mapData } = lag
  // Rekkefølgen navnelappene står i (`stablLapper`), husket utenfor
  // effekten: den kjøres på nytt når valgene endres (som halen), og da
  // skulle ikke lappene bytte plass.
  const lappstabelRef = useRef<string[]>([])
  // Tiden linjene i `spor` står ved, med sporene og starten de er tegnet
  // med. Kjøres effekten på nytt med de samme sporene (som når halen
  // endres), står linjene der fortsatt til de nye er tegnet, og biten ved
  // løperen fortsetter fra dem: ellers lå hele halen i begge lagene et
  // øyeblikk, og de gjennomsiktige strekene blafret mørkere.
  const bakkameraRef = useRef<Bakkamera | null>(null)
  const sporlagetRef = useRef<{ t: number; felles: boolean; spor: readonly Avspillingsspor[] } | null>(null)
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    // Streken står på tvers av sporet: vinkelen er retningen sporet går
    // (med klokka fra nord i MapLibres rom), og bildet er vannrett.
    const vinkelFor = (m: { x: number; y: number; dx: number; dy: number }): number => {
      const lengde = Math.hypot(m.dx, m.dy)
      if (!(lengde > 0)) return 0
      const a = MercatorCoordinate.fromLngLat(mmToSynth(m.x, m.y, mapData.crs))
      const b = MercatorCoordinate.fromLngLat(mmToSynth(m.x + m.dx / lengde, m.y + m.dy / lengde, mapData.crs))
      return (Math.atan2(b.x - a.x, -(b.y - a.y)) * 180) / Math.PI
    }
    const tidsmerke = (m: Tidsmerke, farge: string): GeoJSON.Feature => ({
      type: 'Feature',
      properties: { farge, merke: true, vinkel: vinkelFor(m) },
      geometry: { type: 'Point', coordinates: mmToSynth(m.x, m.y, mapData.crs) },
    })
    const tegnet = (liste: readonly Kartspor[], hode: boolean): GeoJSON.FeatureCollection => {
      const features: GeoJSON.Feature[] = []
      for (const s of liste) {
        // Én LineString per segment framfor en MultiLineString: filteret på
        // geometritypen under skal ikke avhenge av hva MapLibre kaller den.
        const linjer = s.biter ?? s.segmenter.map((punkter) => ({ farge: s.farge, punkter }))
        for (const { farge, punkter } of linjer) {
          if (punkter.length < 2) continue
          features.push({
            type: 'Feature',
            properties: { farge, hode, fart: s.biter !== undefined },
            geometry: {
              type: 'LineString',
              coordinates: punkter.map((p) => mmToSynth(p.x, p.y, mapData.crs)),
            },
          })
        }
        for (const m of s.minutter ?? []) features.push(tidsmerke(m, s.farge))
        // Der sporet slutter, står en prikk: det er der hen var sist. Under
        // avspillingen er det løperen, og prikken er større.
        const sisteSeg = s.segmenter.at(-1)
        const siste = sisteSeg?.at(-1)
        if (siste) {
          features.push({
            type: 'Feature',
            properties: { farge: s.farge, hode },
            geometry: {
              type: 'Point',
              coordinates: mmToSynth(siste.x, siste.y, mapData.crs),
            },
          })
        }
      }
      return { type: 'FeatureCollection', features }
    }

    if (avspilling) {
      const { klokke, valg } = avspilling
      // På en TV tegnes løperne og sporene større (`tvSkala`).
      const større = avspilling.skala ?? 1
      skalerSporene(map, større)
      // Løperne slik de tegnes. Kameraet (`dreieplan`, `følgeutsnitt`) regnes
      // av `avspilling.spor`, som de er: tidene er de samme i begge.
      const løpere = avspilling.spor.map((s) => ({ ...s, punkter: jevnet(s.punkter) }))
      // Navnet står ved hver løper, som i Livelox: en lapp i løperens farge,
      // med navnet forkortet (`kortnavn`), så lappene ikke dekker kartet.
      // Kartet har ingen skrifter (glyphs), så lappene er elementer over det.
      const lapper = new Map<string, Marker>()
      // Punktet det er felles start fra, når brukeren har pekt ut et.
      let startmerke: Marker | null = null
      if (valg.startpunkt && !valg.strekk) {
        const el = document.createElement('div')
        el.className = 'avspilling-startpunkt'
        el.title = 'Fellesstart herfra'
        startmerke = new Marker({ element: el })
          .setLngLat(mmToSynth(valg.startpunkt.x, valg.startpunkt.y, mapData.crs))
          .addTo(map)
      }
      const etterFart = valg.farge === 'fart'
      /**
       * Sporet i fargene for farten, med en ytterkant i løperens farge rundt
       * hele, så løperne kan skilles (`LØPERKANT_BREDDE` i MapView).
       */
      const fartslinjer = (punkter: readonly Tidspunkt[], farge: string, skala: [number, number]): GeoJSON.Feature[] => {
        const linje = (p: readonly { x: number; y: number }[], properties: GeoJSON.GeoJsonProperties): GeoJSON.Feature => ({
          type: 'Feature',
          properties: { hode: true, ...properties },
          geometry: { type: 'LineString', coordinates: p.map((q) => mmToSynth(q.x, q.y, mapData.crs)) },
        })
        return [
          ...iSegmenter(punkter)
            .filter((seg) => seg.length > 1)
            .flatMap((seg) => [linje(seg, { bareKant: true }), linje(seg, { bareKant: true, kant: farge })]),
          ...fartsbiter(punkter, skala).map((bit) => linje(bit.punkter, { farge: bit.farge, utenKant: true })),
        ]
      }
      const korte = kortnavnene(avspilling.spor)
      const fulle = new Map(avspilling.spor.map((s) => [s.id, s.navn]))
      // Står løperne samlet (felles start fra en post), skyves lappene ned
      // under hverandre, så hvert navn kan leses (`stablLapper`). I
      // skjermpiksler, så det virker også på et dreid kart.
      // Størrelsen på lappene måles én gang: å lese den for hvert bilde
      // ville tvunget nettleseren til å legge ut sida på nytt hver gang.
      const størrelse = new Map<string, { bredde: number; høyde: number }>()
      const ordneLapper = () => {
        const bokser = [...lapper].map(([id, lapp]) => {
          const p = map.project(lapp.getLngLat())
          const str = størrelse.get(id) ?? { bredde: 30, høyde: 16 }
          return { id, x: p.x + 10 * større, y: p.y, ...str }
        })
        const dy = stablLapper(bokser, lappstabelRef.current)
        lappstabelRef.current = [...dy.keys()]
        for (const [id, lapp] of lapper) lapp.setOffset([10 * større, dy.get(id) ?? 0])
      }
      map.on('move', ordneLapper)
      // Avspillingen tegnes i to lag, så den går jevnt uten å sende alle
      // sporene til MapLibre for hvert bilde:
      //
      // - `spor`: linjene bak løperne fram til `linjeT`, byttet høyst hvert
      //   `TEGNEPAUSE_MS`, og først når forrige utgave står i kartet
      //   (`isSourceLoaded`), så en treg telefon ikke får en kø av dem.
      // - `spor-hode`: for hvert bilde biten fra der linjene står i kartet
      //   (`tegnetT`) fram til løperen, og prikken. Det er få punkter.
      //
      // Biten begynner der linjene som alt står i kartet, slutter, ikke der
      // de som er på vei slutter: da blir det aldri et hull ved løperen.
      const absolutt = (punkter: readonly Tidspunkt[], t: number) => (valg.felles ? punkter[0].t + t : t)
      /** Løperen står og venter på de andre ved en post (felles start fra hver post). */
      // Hele løpet til alle på én gang (sammenligningen): merkene ville dekket sporene.
      const utenMerker = Boolean(valg.panel) && !valg.strekk
      let ramme: number | null = null
      let kameraGår = false
      const venter = (s: Pick<Avspillingsspor, 'pauser'>, t: number) => s.pauser?.some(([fra, til]) => t > fra && t < til) ?? false

      // Når en løper stempler, sprer en ring seg fra posten i løperens farge.
      // Er det løperen kartet følger (eller den eneste), står strekktiden ved
      // siden av, og hvor langt bak den beste det var. Bare mens tiden går,
      // ikke når den flyttes for hånd.
      const strekktidene = avspilling.spor.map((s) => {
        const p = s.passeringer
        if (!p) return []
        return p.koder.map((_, i) => {
          const tider = strekktid(s, { løype: løypaTil(p), i }, null)
          const par = s.poster ? `${s.poster[i]}>${s.poster[i + 1]}` : `${løypaTil(p)}:${i}`
          return tider ? { par, til: tider[1], tid: tider[1] - tider[0] } : null
        })
      })
      const besteTid = new Map<string, number>()
      const antallTider = new Map<string, number>()
      for (const st of strekktidene.flat()) {
        if (!st) continue
        besteTid.set(st.par, Math.min(besteTid.get(st.par) ?? Infinity, st.tid))
        antallTider.set(st.par, (antallTider.get(st.par) ?? 0) + 1)
      }
      const stemplinger = new Map<Marker, ReturnType<typeof setTimeout>>()
      let stempletTil: number | null = null
      const merkStemplinger = (t: number) => {
        const fra = stempletTil
        stempletTil = t
        // Et hopp på mer enn et sekund på skjermen er tiden flyttet for hånd, eller en pause.
        if (!klokke.spiller || fra === null || t <= fra || t - fra > Math.max(1000, klokke.fart * 1000)) return
        const nå: { s: Avspillingsspor; i: number; tid: number }[] = []
        avspilling.spor.forEach((s, n) => {
          if (s.punkter.length === 0) return
          const [a, b] = [absolutt(s.punkter, fra), absolutt(s.punkter, t)]
          strekktidene[n].forEach((st, i) => {
            if (st && st.til > a && st.til <= b) nå.push({ s, i, tid: st.tid })
          })
        })
        if (nå.length > MAKS_STEMPLINGER) return
        for (const { s, i, tid } of nå) {
          const st = strekktidene[avspilling.spor.indexOf(s)][i]!
          const plass = avspilling.postplass?.get(s.poster?.[i + 1] ?? '') ?? posisjonVedTid(s.punkter, st.til)
          const el = document.createElement('div')
          el.className = 'avspilling-stempling'
          el.style.setProperty('--farge', s.farge)
          const ring = document.createElement('span')
          ring.className = 'avspilling-stempling-ring'
          el.append(ring)
          if (valg.følg === s.id || avspilling.spor.length === 1) {
            const lapp = document.createElement('span')
            lapp.className = 'avspilling-stempling-tid'
            lapp.textContent = varighet(tid)
            const bak = tid - (besteTid.get(st.par) ?? tid)
            if ((antallTider.get(st.par) ?? 0) > 1) {
              const liten = document.createElement('small')
              liten.textContent = Math.round(bak / 1000) > 0 ? `+${varighet(bak)}` : 'best'
              lapp.append(' ', liten)
            }
            el.append(lapp)
          }
          const merke = new Marker({ element: el, subpixelPositioning: true })
            .setLngLat(mmToSynth(plass.x, plass.y, mapData.crs))
            .addTo(map)
          stemplinger.set(
            merke,
            setTimeout(() => {
              merke.remove()
              stemplinger.delete(merke)
            }, STEMPLING_VARER_MS),
          )
        }
      }
      let tegnetT: number | null = null
      const arvet = sporlagetRef.current
      const arvetT = arvet && arvet.spor === avspilling.spor && arvet.felles === valg.felles ? arvet.t : null
      let ventendeT: number | null = null
      let sistLinjer = -Infinity
      const tegnLinjer = (t: number) => {
        const liste = løpere.flatMap((s) => {
          if (s.punkter.length === 0) return []
          const punkter = sporetVed(s.punkter, t, valg)
          return [{ s, punkter, segmenter: iSegmenter(punkter) }]
        })
        // Et spor uten fart (uten meter) tegnes i løperens farge, også når de andre farges etter farten.
        const iFart = (s: Pick<Avspillingsspor, 'fartsskala'>) => etterFart && Boolean(s.fartsskala)
        const data = tegnet(
          liste.filter(({ s }) => !iFart(s)).map(({ s, segmenter }) => ({ id: s.id, farge: s.farge, segmenter })),
          true,
        )
        // Prikkene ved løperne står i `spor-hode`.
        data.features = data.features.filter((f) => f.geometry.type !== 'Point')
        // En liten prikk hvert 15. sekund (`TIDSMERKE_MS`): avstanden mellom
        // dem viser farten underveis.
        for (const { s, punkter } of liste) {
          if (punkter.length < 2 || utenMerker) continue
          for (const m of tidsmerker(punkter, s.punkter[0].t, punkter[0].t, punkter[punkter.length - 1].t)) {
            if (!venter(s, m.t)) data.features.push(tidsmerke(m, s.farge))
          }
        }
        for (const { s, punkter } of liste) {
          if (iFart(s)) data.features.push(...fartslinjer(punkter, s.farge, s.fartsskala!))
        }
        const ok = settKildedata(map, 'spor', data)
        if (ok) {
          ventendeT = t
          sistLinjer = performance.now()
        }
        return ok
      }
      // Kameraet når en løper følges. Det panorerer ikke etter løperen, men
      // står stille på et utsnitt med de neste strekkene (`følgeutsnitt`):
      // zoomet så hele strekket synes når løperen tar fatt på det, flere
      // strekk når de står i samme område, og dreid etter planen
      // (`dreieplan`). Når løperen er gjennom strekkene, nær kanten, eller
      // kartet skal dreies, glir kameraet til det neste utsnittet (midten,
      // zoomen og dreiningen samlet). Zoomer brukeren selv, huskes forskjellen
      // og legges på de neste utsnittene (`følgZoomRef`).
      let utsnittNå: (Følgeutsnitt & { steg: number | null }) | null = null
      let målZoom: number | null = null
      let brukerZoomer = false
      /** Ruta utsnittet er laget for: får kartet en annen størrelse (TV-visningen), lages det et nytt. */
      let utsnittsrute = ''
      const følgZoom = følgZoomRef.current
      if (følgZoom.følg !== valg.følg) {
        følgZoom.følg = valg.følg ?? null
        følgZoom.tillegg = 0
      }
      // --- Kameraet bak løperen («Bakfra») ---
      //
      // Det følger hen hele tiden og flytter kartet for hvert bilde, mykt og
      // uten å gå forbi (`demp`). Mens en finger eller musa er nede i kartet,
      // eller brukeren zoomer, står det: ellers ville hver flytting herfra
      // avbrutt brukerens. Zoomen brukeren velger, holdes etterpå.
      const bakfra = Boolean(valg.følg) && (valg.kamera === 'bakfra' || valg.kamera === '3d')
      if (!bakfra || bakkameraRef.current?.følg !== valg.følg) bakkameraRef.current = null
      const roligBevegelse = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
      /** Fingrene (eller musa) som er nede i kartet. */
      const nede = new Set<number>()
      let zoomer = false
      let dekketNå: { flate: Kameraflate; sx: number; sy: number; b: number; h: number; målt: number } | null = null
      let plan: { nøkkel: string; plan: Kameraplan } | null = null
      /** Én helling for hele løpet, regnet én gang per målestokk (`jevnSkrå`). */
      let skråplan: { nøkkel: string; skrå: number } | null = null
      const bakfraKamera = (løper: { punkter: readonly Tidspunkt[]; passeringer?: Avspillingsspor['passeringer'] }, t: number): boolean => {
        if (løper.punkter.length < 2) return false
        const nå = performance.now()
        if (nede.size > 0 || zoomer) {
          if (bakkameraRef.current) bakkameraRef.current.sist = nå
          return true
        }
        // Avstanden mellom to millimeter i MapLibres rom, så målestokken blir en zoom.
        const her = posisjonVedTid(løper.punkter, t)
        const m0 = MercatorCoordinate.fromLngLat(mmToSynth(her.x, her.y, mapData.crs))
        const m1 = MercatorCoordinate.fromLngLat(mmToSynth(her.x + 1, her.y, mapData.crs))
        const mm = Math.hypot(m1.x - m0.x, m1.y - m0.y)
        if (!(mm > 0)) return false
        const pxPerMm = (zoom: number) => mm * 512 * 2 ** zoom
        if (!dekketNå || nå - dekketNå.målt > MÅL_DEKKET_MS) {
          const beholder = map.getContainer()
          const linjer = dekketAvLinjene(beholder)
          const over = dekketAvAvspillingen()
          const [topp, bunn] = [over.topp + linjer.topp, over.bunn + linjer.bunn]
          const b = Math.max(80, beholder.clientWidth - over.høyre)
          const h = Math.max(80, beholder.clientHeight - topp - bunn)
          dekketNå = {
            flate: { b, h, min: pxPerMm(map.getMinZoom()), maks: pxPerMm(map.getMaxZoom()) },
            sx: b / 2,
            sy: topp + h * NEDE,
            b: beholder.clientWidth,
            h: beholder.clientHeight,
            målt: nå,
          }
        }
        const { flate, sx, sy, b, h } = dekketNå
        let k = bakkameraRef.current
        if (!k) {
          // Fra der kartet står nå.
          const l = map.unproject([sx, sy])
          const [x, y] = synthToMm(l.lng, l.lat, mapData.crs)
          const o = map.unproject([sx, sy - 100])
          const [ox, oy] = synthToMm(o.lng, o.lat, mapData.crs)
          k = bakkameraRef.current = {
            følg: valg.følg!,
            x: iRo(x),
            y: iRo(y),
            s: iRo(Math.log(pxPerMm(map.getZoom()))),
            opp: iRo(Math.atan2(oy - y, ox - x)),
            sx: iRo(sx),
            sy: iRo(sy),
            skrå: iRo(((90 - map.getPitch()) * Math.PI) / 180),
            bakke: iRo(map.getCenterElevation()),
            mål: null,
            valgt: null,
            framme: false,
            sist: nå,
          }
        }
        const dt = Math.min(0.1, Math.max(0, (nå - k.sist) / 1000))
        k.sist = nå
        const fart = klokke.fart
        const levende = valg.kameraslag === 'levende'
        const poster = (løper.passeringer?.tider ?? []).filter((p): p is number => p !== null).sort((p, q) => p - q)
        // 3D: terrenget er i kartet, og kameraet ser skrått ned på det.
        const land = valg.kamera === '3d' ? terrengetI(map) : undefined
        const i3d: Skråkamera | null = land
          ? {
              brenn: (0.5 * map.getContainer().clientHeight) / Math.tan((map.getVerticalFieldOfView() * Math.PI) / 360),
              skrå: levende ? k.skrå.v : SKRÅ,
            }
          : null
        if (levende) k.mål = levendeMål(løper.punkter, poster, t, fart, flate, k.mål, k.opp.v, i3d)
        else {
          const nøkkel = [fart, flate.b, flate.h, flate.min, flate.maks, i3d?.brenn].join()
          if (plan?.nøkkel !== nøkkel) plan = { nøkkel, plan: roligPlan(løper.punkter, poster, fart, flate, i3d) }
          k.mål = { ...kamerasted(løper.punkter, t, fart), opp: plan.plan.opp(t), skala: plan.plan.skala }
        }
        const s = Math.log(k.valgt ?? k.mål.skala)
        // Den korteste veien rundt.
        const opp = k.opp.v + vinkel(k.mål.opp - k.opp.v)
        const borte = (Math.hypot(k.mål.x - k.x.v, k.mål.y - k.y.v) * Math.exp(k.s.v)) / flate.h
        if (borte < 0.3) k.framme = true
        // Hellingen og høyden på bakken i 3D.
        let skrå = Math.PI / 2
        let bakke = 0
        if (land && i3d) {
          const meter = 1 / mmPerM(løper.punkter)
          const høydeVed = (x: number, y: number) => terrenghøyde(land.terreng, x, y) * land.overdriv
          const lengst = Math.min(70, Math.max(20, 5 * fart)) * 1000
          const sikt = (tid: number, retning: number, skala: number, andeler: readonly number[]) =>
            friSikt(
              høydeVed,
              andeler.map((a) => posisjonVedTid(løper.punkter, tid + lengst * a)),
              [-Math.cos(retning), -Math.sin(retning)],
              (i3d.brenn / skala) * meter,
              meter,
            )
          if (levende) {
            // Brattere der løypa ellers ble skjult eller sett fra siden, fra litt bak løperen til godt foran.
            skrå = sikt(t, k.opp.v, Math.exp(k.s.v), [0, -0.15, 0.15, 0.3, 0.45, 0.6, 0.8, 1])
            bakke = høydeVed(k.mål.x, k.mål.y)
          } else {
            // Én helling for hele løpet, bratt nok nesten overalt, så kameraet
            // ikke hever og senker seg underveis. I trinn av målestokken, så den
            // ikke regnes på nytt for hvert hakk på hjulet.
            const skala = 1.2 ** Math.round(Math.log(k.valgt ?? k.mål.skala) / Math.log(1.2))
            const nøkkel = [plan!.nøkkel, skala, land.overdriv].join()
            if (skråplan?.nøkkel !== nøkkel) {
              const [a, b] = [løper.punkter[0].t, løper.punkter[løper.punkter.length - 1].t]
              const alle = Array.from({ length: 80 }, (_, n) => {
                const tid = a + ((b - a) * (n + 0.5)) / 80
                return sikt(tid, plan!.plan.opp(tid), skala, [0, 0.3, 0.6, 1])
              }).sort((p, q) => p - q)
              skråplan = { nøkkel, skrå: alle[64] }
            }
            skrå = skråplan.skrå
            bakke = rundtLøperen(løper.punkter, t, fart, BAKKE_SNITT_S, (p) => høydeVed(p.x, p.y))
          }
        }
        if (roligBevegelse || (!levende && k.framme && borte > 1)) {
          Object.assign(k, { x: iRo(k.mål.x), y: iRo(k.mål.y), s: iRo(s), opp: iRo(opp), sx: iRo(sx), sy: iRo(sy) })
          Object.assign(k, { bakke: iRo(bakke), ...(roligBevegelse ? { skrå: iRo(skrå) } : {}) })
        } else {
          const tid = 0.6 + 0.6 * Math.min(1, Math.max(0, borte - 0.5))
          demp(k.x, k.mål.x, tid, dt)
          demp(k.y, k.mål.y, tid, dt)
          demp(k.s, s, k.valgt ? 0.3 : levende ? 2 : 3, dt)
          demp(k.opp, opp, levende ? 2.2 : 3.5, dt)
          demp(k.sx, sx, 0.6, dt)
          demp(k.sy, sy, 0.6, dt)
          demp(k.skrå, skrå, levende ? 2.2 : 1.6, dt)
          demp(k.bakke, bakke, levende ? 0.6 : 1.2, dt)
        }
        // Midten av kartet, regnet fra stedet som skal stå ved (sx, sy).
        const zoom = Math.log2(Math.exp(k.s.v) / (mm * 512))
        const bearing = vinkelFor({ x: k.x.v, y: k.y.v, dx: Math.cos(k.opp.v), dy: Math.sin(k.opp.v) })
        if (land) {
          // Skrått ovenfra er ikke bildet en ren dreining: stedet settes med luft
          // rundt kartet i stedet, og høyden er kameraets egen, ikke bakkens.
          map.setCenterClampedToGround(false)
          map.jumpTo({
            center: mmToSynth(k.x.v, k.y.v, mapData.crs),
            zoom,
            bearing,
            pitch: Math.max(0, 90 - (k.skrå.v * 180) / Math.PI),
            elevation: k.bakke.v,
            padding: {
              top: Math.max(0, 2 * k.sy.v - h),
              bottom: Math.max(0, h - 2 * k.sy.v),
              left: Math.max(0, 2 * k.sx.v - b),
              right: Math.max(0, b - 2 * k.sx.v),
            },
          })
          return (
            Math.hypot(k.mål.x - k.x.v, k.mål.y - k.y.v) * Math.exp(k.s.v) > 0.1 ||
            Math.abs(s - k.s.v) + Math.abs(opp - k.opp.v) + Math.abs(skrå - k.skrå.v) > 0.001 ||
            Math.abs(bakke - k.bakke.v) > 0.02 ||
            Math.abs(sx - k.sx.v) + Math.abs(sy - k.sy.v) > 0.2
          )
        }
        const r = (bearing * Math.PI) / 180
        const [dx, dy] = [k.sx.v - b / 2, k.sy.v - h / 2]
        const verden = 512 * 2 ** zoom
        const p = MercatorCoordinate.fromLngLat(mmToSynth(k.x.v, k.y.v, mapData.crs))
        map.jumpTo({
          center: new MercatorCoordinate(
            p.x - (dx * Math.cos(r) - dy * Math.sin(r)) / verden,
            p.y - (dx * Math.sin(r) + dy * Math.cos(r)) / verden,
          ).toLngLat(),
          zoom,
          bearing,
        })
        return (
          Math.hypot(k.mål.x - k.x.v, k.mål.y - k.y.v) * Math.exp(k.s.v) > 0.1 ||
          Math.abs(s - k.s.v) > 0.001 ||
          Math.abs(opp - k.opp.v) > 0.001 ||
          Math.abs(sx - k.sx.v) + Math.abs(sy - k.sy.v) > 0.2
        )
      }
      const vedNed = (e: PointerEvent) => {
        nede.add(e.pointerId)
      }
      const vedOpp = (e: PointerEvent) => {
        if (nede.delete(e.pointerId) && nede.size === 0 && ramme === null) ramme = requestAnimationFrame(bilde)
      }
      // Hjulet: MapLibres egen zoom begynner i neste bilde, og flyttingen herfra
      // ville avbrutt den. Kameraet zoomer derfor selv, rundt løperen.
      const vedHjul = (e: WheelEvent) => {
        const k = bakkameraRef.current
        if (!k || !dekketNå) return
        e.preventDefault()
        e.stopPropagation()
        const piksler = e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 40 : 1)
        const { min, maks } = dekketNå.flate
        const ny = (k.valgt ?? Math.exp(k.s.v)) * 2 ** (-piksler * (e.ctrlKey ? 0.01 : 0.002))
        k.valgt = Math.min(maks, Math.max(min, ny))
        if (ramme === null) ramme = requestAnimationFrame(bilde)
      }
      const vedBrukerZoom = (e: { originalEvent?: unknown }) => {
        if (bakfra && e.originalEvent) zoomer = true
      }
      const vedZoomSlutt = () => {
        if (!zoomer) return
        zoomer = false
        const k = bakkameraRef.current
        if (k && map.getPitch() > 0) {
          // I 3D er midten av kartet der løperen står (`padding`), så fingrene har bare endret målestokken.
          const m0 = MercatorCoordinate.fromLngLat(mmToSynth(k.x.v, k.y.v, mapData.crs))
          const m1 = MercatorCoordinate.fromLngLat(mmToSynth(k.x.v + 1, k.y.v, mapData.crs))
          const skala = Math.hypot(m1.x - m0.x, m1.y - m0.y) * 512 * 2 ** map.getZoom()
          Object.assign(k, { s: iRo(Math.log(skala)), valgt: skala })
        } else if (k) {
          // Videre fra der kartet står, i målestokken brukeren valgte.
          const midt = map.project(mmToSynth(k.x.v, k.y.v, mapData.crs))
          const opp = map.unproject([midt.x, midt.y])
          const nær = map.unproject([midt.x + 100, midt.y])
          const [ax, ay] = synthToMm(opp.lng, opp.lat, mapData.crs)
          const [bx, by] = synthToMm(nær.lng, nær.lat, mapData.crs)
          const skala = 100 / Math.hypot(bx - ax, by - ay)
          const l = map.unproject([k.sx.v, k.sy.v])
          const [x, y] = synthToMm(l.lng, l.lat, mapData.crs)
          const o = map.unproject([k.sx.v, k.sy.v - 100])
          const [ox, oy] = synthToMm(o.lng, o.lat, mapData.crs)
          Object.assign(k, {
            x: iRo(x),
            y: iRo(y),
            s: iRo(Math.log(skala)),
            opp: iRo(Math.atan2(oy - y, ox - x)),
            valgt: skala,
            framme: false,
          })
        }
        if (ramme === null) ramme = requestAnimationFrame(bilde)
      }
      const flaten = map.getCanvasContainer()
      if (bakfra) {
        flaten.addEventListener('pointerdown', vedNed, { capture: true })
        flaten.addEventListener('wheel', vedHjul, { capture: true, passive: false })
        window.addEventListener('pointerup', vedOpp, { capture: true })
        window.addEventListener('pointercancel', vedOpp, { capture: true })
        map.on('zoomstart', vedBrukerZoom)
        map.on('zoomend', vedZoomSlutt)
      }
      const vedZoomStart = (e: { originalEvent?: unknown }) => {
        if (valg.følg && e.originalEvent) brukerZoomer = true
      }
      map.on('zoomstart', vedZoomStart)
      const følgKamera = (
        fulgt: { x: number; y: number },
        fulgtSpor: Avspillingsspor | null,
        t: number,
      ) => {
        if (brukerZoomer) {
          brukerZoomer = false
          if (målZoom !== null) følgZoom.tillegg += map.getZoom() - målZoom
          utsnittNå = null
        }
        const dekket = dekketAvAvspillingen()
        const beholder = map.getContainer()
        const b = Math.max(1, beholder.clientWidth - dekket.høyre)
        const h = Math.max(1, beholder.clientHeight - dekket.topp - dekket.bunn)
        const rute = `${Math.round(b / 40)}x${Math.round(h / 40)}`
        if (rute !== utsnittsrute) utsnittNå = null
        utsnittsrute = rute
        const midt = { x: beholder.clientWidth / 2, y: beholder.clientHeight / 2 }
        const offset: [number, number] = [b / 2 - midt.x, dekket.topp + h / 2 - midt.y]
        const løper = mmToSynth(fulgt.x, fulgt.y, mapData.crs)
        // Hvordan kartets mm står på skjermen nå: piksler per mm, og hvilken
        // vei i kartet som er opp.
        const p0 = map.project(løper)
        const pX = map.project(mmToSynth(fulgt.x + 1, fulgt.y, mapData.crs))
        const pY = map.project(mmToSynth(fulgt.x, fulgt.y + 1, mapData.crs))
        const a1 = { x: pX.x - p0.x, y: pX.y - p0.y }
        const a2 = { x: pY.x - p0.x, y: pY.y - p0.y }
        const det = a1.x * a2.y - a1.y * a2.x
        const skala = Math.sqrt(Math.abs(det))
        if (!(skala > 0)) return
        // Skjermens opp (0, −1) i kartets mm.
        let opp = { x: a2.x / det, y: -a1.x / det }

        const b0 = map.getBearing()
        let mål = b0
        let steg: number | null = null
        let stopp = Infinity
        const tAbs = fulgtSpor ? absolutt(fulgtSpor.punkter, t) : t
        if (valg.følgRetning !== false && fulgtSpor) {
          const plan = planFor(fulgtSpor)
          const nå = dreiningVed(plan, tAbs)
          if (nå) {
            steg = nå.i
            stopp = plan[nå.i + 1]?.fra ?? Infinity
            const til = map.project(mmToSynth(fulgt.x + nå.steg.dx, fulgt.y + nå.steg.dy, mapData.crs))
            mål = b0 + (Math.atan2(til.x - p0.x, -(til.y - p0.y)) * 180) / Math.PI
            opp = { x: nå.steg.dx, y: nå.steg.dy }
          }
        }
        const lengde = Math.hypot(opp.x, opp.y)
        if (!(lengde > 0)) return
        opp = { x: opp.x / lengde, y: opp.y / lengde }

        // Er løperen nær kanten av utsnittet, gjennom strekkene i det, eller
        // skal kartet dreies, lages et nytt.
        const nærKanten = (u: Følgeutsnitt) => {
          const dx = fulgt.x - u.midt.x
          const dy = fulgt.y - u.midt.y
          const du = dx * opp.y - dy * opp.x
          const dv = dx * opp.x + dy * opp.y
          return Math.abs(du) * u.pxPerMm > (b / 2) * FØLG_KANT || Math.abs(dv) * u.pxPerMm > (h / 2) * FØLG_KANT
        }
        const nytt =
          !utsnittNå ||
          utsnittNå.steg !== steg ||
          tAbs < utsnittNå.fra ||
          tAbs > utsnittNå.til ||
          nærKanten(utsnittNå)
        if (!nytt) return
        // Zoomet brukeren inn, er det som om kartet var så mye mindre.
        const f = 2 ** følgZoom.tillegg
        const u = fulgtSpor
          ? følgeutsnitt(fulgtSpor, tAbs, stopp, opp, b / f, h / f, {
              marg: FØLG_MARG,
              minHøydeMm: FØLG_MIN_HØYDE_MM / f,
            })
          : { fra: tAbs, til: tAbs, midt: { x: fulgt.x, y: fulgt.y }, pxPerMm: skala / f }
        utsnittNå = { ...u, pxPerMm: u.pxPerMm * f, steg }
        målZoom = map.getZoom() + Math.log2(utsnittNå.pxPerMm / skala)
        map.easeTo({
          center: mmToSynth(utsnittNå.midt.x, utsnittNå.midt.y, mapData.crs),
          zoom: målZoom,
          bearing: b0 + vinkelsteg(b0, mål),
          offset,
          duration: klokke.spiller ? FØLG_OVERGANG_MS : FØLG_OVERGANG_STOPPET_MS,
          easing: innOgUt,
        })
      }
      const tegnHoder = (t: number) => {
        const features: GeoJSON.Feature[] = []
        const hoder: { id: string; farge: string; x: number; y: number }[] = []
        for (const [nr, s] of løpere.entries()) {
          if (s.punkter.length === 0) continue
          const til = absolutt(s.punkter, t)
          if (til < s.punkter[0].t) continue
          const slutt = Math.min(til, s.punkter[s.punkter.length - 1].t)
          const linjerTil = tegnetT ?? arvetT
          let fra = linjerTil === null ? s.punkter[0].t : absolutt(s.punkter, linjerTil)
          if (valg.hale !== null) fra = Math.max(fra, slutt - valg.hale)
          fra = Math.max(fra, s.punkter[0].t)
          const bit = fra < slutt ? sporutsnitt(s.punkter, fra, slutt) : sporVed(s.punkter, slutt, 0).slice(-1)
          const hode = bit.at(-1)
          if (!hode) continue
          hoder.push({ id: s.id, farge: s.farge, x: hode.x, y: hode.y })
          if (etterFart && s.fartsskala) {
            features.push(...fartslinjer(bit, s.farge, s.fartsskala))
          } else {
            for (const seg of iSegmenter(bit)) {
              if (seg.length < 2) continue
              features.push({
                type: 'Feature',
                properties: { farge: s.farge, hode: true },
                geometry: { type: 'LineString', coordinates: seg.map((p) => mmToSynth(p.x, p.y, mapData.crs)) },
              })
            }
          }
          for (const m of tidsmerker(bit, s.punkter[0].t, fra, slutt)) {
            if (!utenMerker && !venter(s, m.t)) features.push(tidsmerke(m, s.farge))
          }
          // En pil i løpsretningen mens hen løper, og en prikk når hen venter eller er framme.
          const løper = til > s.punkter[0].t && til < s.punkter[s.punkter.length - 1].t && !venter(s, til)
          const retning = løper ? retningVed(s.punkter, slutt, mmPerM(avspilling.spor[nr].punkter)) : null
          features.push({
            type: 'Feature',
            properties: {
              farge: s.farge,
              hode: true,
              ...(retning ? { pil: LØPERPIL_BILDE + s.farge, vinkel: vinkelFor({ x: hode.x, y: hode.y, ...retning }) } : {}),
            },
            geometry: { type: 'Point', coordinates: mmToSynth(hode.x, hode.y, mapData.crs) },
          })
        }
        const ok = settKildedata(map, 'spor-hode', { type: 'FeatureCollection', features })
        // Kameraet for løperen som følges (`følgKamera`). Ikke mens kartet
        // dreies eller zoomes (av brukeren, eller på vei til et utsnitt): en
        // flytting herfra ville avbrutt det.
        const fulgt = valg.følg ? hoder.find((h) => h.id === valg.følg) : null
        const fulgtSpor = fulgt ? avspilling.spor.find((s) => s.id === fulgt.id) : null
        kameraGår = false
        if (fulgt && bakfra) {
          const løper = løpere.find((s) => s.id === fulgt.id)!
          const siste = løper.punkter[løper.punkter.length - 1].t
          kameraGår = bakfraKamera(løper, Math.min(siste, Math.max(løper.punkter[0].t, absolutt(løper.punkter, t))))
        } else if (
          fulgt &&
          !map.dragRotate.isActive() &&
          !map.touchZoomRotate.isActive() &&
          !map.isRotating() &&
          !map.isZooming()
        ) {
          følgKamera(fulgt, fulgtSpor ?? null, t)
        } else if (!fulgt) {
          utsnittNå = null
        }
        const synlige = new Set(hoder.map((h) => h.id))
        for (const [id, lapp] of lapper) {
          if (!synlige.has(id)) {
            lapp.remove()
            lapper.delete(id)
          }
        }
        for (const h of hoder) {
          const [lng, lat] = mmToSynth(h.x, h.y, mapData.crs)
          let lapp = lapper.get(h.id)
          if (!lapp) {
            const el = document.createElement('div')
            el.className = 'avspilling-lapp'
            el.textContent = korte.get(h.id) ?? ''
            el.title = fulle.get(h.id) ?? ''
            el.style.setProperty('--farge', h.farge)
            if (avspilling.onFølg) {
              // Et trykk på navnet lar kartet følge løperen, og et til slipper hen.
              el.classList.add('trykkbar')
              if (valg.følg === h.id) el.classList.add('følges')
              el.title = `${fulle.get(h.id) ?? ''} – ${valg.følg === h.id ? 'slutt å følge' : 'la kartet følge løperen'}`
              el.addEventListener('click', (e) => {
                e.stopPropagation()
                avspilling.onFølg?.(valg.følg === h.id ? null : h.id)
              })
            }
            lapp = new Marker({ element: el, anchor: 'left', offset: [10 * større, 0], subpixelPositioning: true }).setLngLat([lng, lat]).addTo(map)
            lapper.set(h.id, lapp)
            størrelse.set(h.id, { bredde: el.offsetWidth || 30, høyde: (el.offsetHeight || 15) + 1 })
          } else {
            lapp.setLngLat([lng, lat])
          }
        }
        ordneLapper()
        return ok
      }
      // Ett bilde: linjene byttes når det er tid og forrige utgave står,
      // og biten ved løperen tegnes alltid. Mens tiden går, eller linjene er
      // på vei, går det et nytt bilde neste gang skjermen tegnes.
      //
      // Det går aldri mer enn én løkke: et bilde som kalles direkte (når
      // kartet er lastet, `vedLast`) mens et annet står i kø, avlyser det.
      // Ellers ble den ene løkka foreldreløs, og fortsatte etter at effekten
      // var ryddet med de gamle sporene — også løpere som var skjult — så de
      // blinket inn og ut mot den nye løkka. `aktiv` stopper det som likevel
      // står i kø når effekten er ryddet.
      // Mens kameraet bak løperen glir på plass, går det også et bilde til.
      let aktiv = true
      const bilde = () => {
        if (ramme !== null) cancelAnimationFrame(ramme)
        ramme = null
        if (!aktiv) return
        if (ventendeT !== null && map.getSource('spor') && map.isSourceLoaded('spor')) {
          tegnetT = ventendeT
          sporlagetRef.current = { t: tegnetT, felles: valg.felles, spor: avspilling.spor }
          ventendeT = null
        }
        const t = klokke.t
        if (
          ventendeT === null &&
          tegnetT !== t &&
          (!klokke.spiller || tegnetT === null || t < tegnetT || performance.now() - sistLinjer >= TEGNEPAUSE_MS)
        ) {
          tegnLinjer(t)
        }
        tegnHoder(t)
        merkStemplinger(t)
        if (klokke.spiller || ventendeT !== null || kameraGår) ramme = requestAnimationFrame(bilde)
      }
      const tegn = () => {
        if (!map.getSource('spor') || !map.getSource('spor-hode')) return false
        bilde()
        return true
      }
      const ikkeKlart = !tegn()
      const vedLast = () => {
        tegn()
      }
      if (ikkeKlart) map.once('load', vedLast)
      const av = klokke.abonner(() => {
        if (ramme === null) ramme = requestAnimationFrame(bilde)
      })
      // Drar brukeren kartet et annet sted, slippes løperen som følges.
      const vedDrag = (e: { originalEvent?: unknown }) => {
        if (valg.følg && e.originalEvent) avspilling.onFølg?.(null)
      }
      // Terrenget er kommet: kameraet tar det i bruk, også når tiden står.
      const avTerreng = vedTerreng(map, () => {
        if (ramme === null) ramme = requestAnimationFrame(bilde)
      })
      // Dreier brukeren kartet selv mens en løper følges, slås automatisk dreining av.
      const vedRoter = (e: { originalEvent?: unknown }) => {
        // I 3D tar den som drar med høyre museknapp, over kameraet, og løperen slippes.
        if (valg.følg && valg.kamera === '3d' && e.originalEvent instanceof MouseEvent) {
          avspilling.onFølg?.(null)
          return
        }
        // To fingre som zoomer, vrir også litt: kameraet bak løperen snur kartet tilbake selv.
        if (valg.følg && !bakfra && valg.følgRetning !== false && e.originalEvent) {
          avspilling.onFølgRetning?.(false)
        }
      }
      map.on('dragstart', vedDrag)
      map.on('rotatestart', vedRoter)
      return () => {
        aktiv = false
        av()
        avTerreng()
        // Slippes løperen i 3D, står kartet der det er, på bakken.
        if (bakfra && terrengetI(map)) map.setCenterClampedToGround(true)
        map.off('dragstart', vedDrag)
        map.off('rotatestart', vedRoter)
        map.off('zoomstart', vedZoomStart)
        flaten.removeEventListener('pointerdown', vedNed, { capture: true })
        flaten.removeEventListener('wheel', vedHjul, { capture: true })
        window.removeEventListener('pointerup', vedOpp, { capture: true })
        window.removeEventListener('pointercancel', vedOpp, { capture: true })
        map.off('zoomstart', vedBrukerZoom)
        map.off('zoomend', vedZoomSlutt)
        map.off('move', ordneLapper)
        if (ramme !== null) cancelAnimationFrame(ramme)
        if (ikkeKlart) map.off('load', vedLast)
        for (const lapp of lapper.values()) lapp.remove()
        for (const [merke, ur] of stemplinger) {
          clearTimeout(ur)
          merke.remove()
        }
        startmerke?.remove()
        try {
          settKildedata(map, 'spor-hode', { type: 'FeatureCollection', features: [] })
        } catch {
          // Kartet kan allerede være revet ned i tidligere opprydding.
        }
      }
    }

    sporlagetRef.current = null
    const data = tegnet(spor ?? [], false)
    const vedLast = () => {
      settKildedata(map, 'spor', data)
    }
    const venter = !settKildedata(map, 'spor', data)
    if (venter) map.once('load', vedLast)
    return () => {
      if (venter) map.off('load', vedLast)
    }
  }, [spor, avspilling, mapData])
}

/** Et stemplingsmerke i kartet, se lib/stemplingsmerker.ts: i kartets millimeter. */
export interface Kartstempling {
  x: number
  y: number
  navn: string
  tid: string
}

/**
 * Stemplingsmerkene i en engangsløype på eget kart: en prikk der løperen var
 * ved stemplingen, med navnet og tiden ved siden av. Kartet har ingen
 * skrifter, så merkene er elementer over det, som navnelappene i avspillingen.
 * De slipper trykk og drag gjennom seg, så poster kan legges rett på dem.
 */
export function useStemplingsmerker(
  mapRef: RefObject<MapLibreMap | null>,
  merker: readonly Kartstempling[] | undefined,
  mapData: OcadMapResult,
): void {
  useEffect(() => {
    const map = mapRef.current
    if (!map || !merker || merker.length === 0) return
    const lagt = merker.map((m) => {
      const el = document.createElement('div')
      el.className = 'stemplingsmerke'
      const prikk = document.createElement('span')
      prikk.className = 'stemplingsmerke-prikk'
      const lapp = document.createElement('span')
      lapp.className = 'stemplingsmerke-lapp'
      lapp.textContent = `${m.navn} · ${m.tid}`
      el.append(prikk, lapp)
      return new Marker({ element: el, anchor: 'left', offset: [-5, 0], subpixelPositioning: true })
        .setLngLat(mmToSynth(m.x, m.y, mapData.crs))
        .addTo(map)
    })
    return () => {
      for (const m of lagt) m.remove()
    }
  }, [mapRef, merker, mapData])
}

/**
 * Tallet ved minuttmerkene på sporet (`Kartspor.minutter`), der det er plass:
 * alle når kartet er zoomet inn, ellers hvert femte eller tiende. De slipper
 * trykk gjennom seg, som stemplingsmerkene.
 */
export function useMinuttall(
  mapRef: RefObject<MapLibreMap | null>,
  spor: readonly Kartspor[] | undefined,
  mapData: OcadMapResult,
): void {
  useEffect(() => {
    const map = mapRef.current
    const minutter = spor?.flatMap((s) => s.minutter ?? []) ?? []
    if (!map || minutter.length === 0) return
    const tall = minutter.map((m) => {
      const el = document.createElement('div')
      el.className = 'minuttall'
      el.textContent = `${m.minutt}`
      el.title = `${m.minutt} minutter`
      return {
        minutt: m.minutt,
        lagt: false,
        merke: new Marker({ element: el, anchor: 'left', offset: [7, 0], subpixelPositioning: true }).setLngLat(
          mmToSynth(m.x, m.y, mapData.crs),
        ),
      }
    })
    const ordne = () => {
      const synlige = synligeMinutter(
        tall.map((m) => {
          const p = map.project(m.merke.getLngLat())
          return { x: p.x, y: p.y, minutt: m.minutt }
        }),
      )
      for (const m of tall) {
        const vis = synlige.has(m.minutt)
        if (vis === m.lagt) continue
        m.lagt = vis
        if (vis) m.merke.addTo(map)
        else m.merke.remove()
      }
    }
    ordne()
    map.on('moveend', ordne)
    return () => {
      map.off('moveend', ordne)
      for (const m of tall) m.merke.remove()
    }
  }, [mapRef, spor, mapData])
}
