import { useEffect, useRef, type RefObject } from 'react'
import { Marker, MercatorCoordinate, type Map as MapLibreMap } from 'maplibre-gl'
import {
  dreieplan,
  dreiningVed,
  fartsbiter,
  følgeutsnitt,
  iSegmenter,
  kortnavnene,
  sporetVed,
  stablLapper,
  tidsmerker,
  utsnitt as sporutsnitt,
  vinkelsteg,
  type Avspillingsspor,
  type Dreiesteg,
  type Følgeutsnitt,
  type Tidsmerke,
} from '../lib/avspilling'
import { mmToSynth } from '../lib/geo'
import { jevntSpor } from '../lib/jevnspor'
import { sporVed, type Tidspunkt } from '../lib/lopsspor'
import { synligeMinutter } from '../lib/engangsspor'
import type { OcadMapResult } from '../lib/ocadMap'
import { dekketAvAvspillingen } from './Avspilling'
import { settKildedata } from './kartkilde'
import type { Avspillingslag, Kartspor } from './MapView'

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
  const sporlagetRef = useRef<{ t: number; felles: boolean; spor: readonly Avspillingsspor[] } | null>(null)
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    // Streken står på tvers av sporet: vinkelen er retningen sporet går
    // (med klokka fra nord i MapLibres rom), og bildet er vannrett.
    const tidsmerke = (m: Tidsmerke, farge: string): GeoJSON.Feature => {
      const her = mmToSynth(m.x, m.y, mapData.crs)
      let vinkel = 0
      const lengde = Math.hypot(m.dx, m.dy)
      if (lengde > 0) {
        const a = MercatorCoordinate.fromLngLat(her)
        const b = MercatorCoordinate.fromLngLat(
          mmToSynth(m.x + m.dx / lengde, m.y + m.dy / lengde, mapData.crs),
        )
        vinkel = (Math.atan2(b.x - a.x, -(b.y - a.y)) * 180) / Math.PI
      }
      return {
        type: 'Feature',
        properties: { farge, merke: true, vinkel },
        geometry: { type: 'Point', coordinates: her },
      }
    }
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
          return { id, x: p.x + 10, y: p.y, ...str }
        })
        const dy = stablLapper(bokser, lappstabelRef.current)
        lappstabelRef.current = [...dy.keys()]
        for (const [id, lapp] of lapper) lapp.setOffset([10, dy.get(id) ?? 0])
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
        const data = tegnet(
          liste.map(({ s, segmenter }) => ({ id: s.id, farge: s.farge, segmenter })),
          true,
        )
        // Prikkene ved løperne står i `spor-hode`.
        data.features = data.features.filter((f) => f.geometry.type !== 'Point')
        // En liten prikk hvert 15. sekund (`TIDSMERKE_MS`): avstanden mellom
        // dem viser farten underveis.
        for (const { s, punkter } of liste) {
          if (punkter.length < 2) continue
          for (const m of tidsmerker(punkter, s.punkter[0].t, punkter[0].t, punkter[punkter.length - 1].t)) {
            data.features.push(tidsmerke(m, s.farge))
          }
        }
        if (etterFart) {
          // Linja i fargen for farten, over linja i løperens farge: den samme
          // linja ligger under, så et spor uten fart (uten meter) synes likevel.
          for (const { s, punkter } of liste) {
            if (!s.fartsskala) continue
            for (const bit of fartsbiter(punkter, s.fartsskala)) {
              data.features.push({
                type: 'Feature',
                properties: { farge: bit.farge, hode: true },
                geometry: {
                  type: 'LineString',
                  coordinates: bit.punkter.map((p) => mmToSynth(p.x, p.y, mapData.crs)),
                },
              })
            }
          }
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
      const følgZoom = følgZoomRef.current
      if (følgZoom.følg !== valg.følg) {
        følgZoom.følg = valg.følg ?? null
        følgZoom.tillegg = 0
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
        for (const s of løpere) {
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
          for (const seg of iSegmenter(bit)) {
            if (seg.length < 2) continue
            features.push({
              type: 'Feature',
              properties: { farge: s.farge, hode: true },
              geometry: { type: 'LineString', coordinates: seg.map((p) => mmToSynth(p.x, p.y, mapData.crs)) },
            })
          }
          for (const m of tidsmerker(bit, s.punkter[0].t, fra, slutt)) features.push(tidsmerke(m, s.farge))
          if (etterFart && s.fartsskala) {
            for (const fb of fartsbiter(bit, s.fartsskala)) {
              features.push({
                type: 'Feature',
                properties: { farge: fb.farge, hode: true },
                geometry: { type: 'LineString', coordinates: fb.punkter.map((p) => mmToSynth(p.x, p.y, mapData.crs)) },
              })
            }
          }
          features.push({
            type: 'Feature',
            properties: { farge: s.farge, hode: true },
            geometry: { type: 'Point', coordinates: mmToSynth(hode.x, hode.y, mapData.crs) },
          })
        }
        const ok = settKildedata(map, 'spor-hode', { type: 'FeatureCollection', features })
        // Kameraet for løperen som følges (`følgKamera`). Ikke mens kartet
        // dreies eller zoomes (av brukeren, eller på vei til et utsnitt): en
        // flytting herfra ville avbrutt det.
        const fulgt = valg.følg ? hoder.find((h) => h.id === valg.følg) : null
        const fulgtSpor = fulgt ? avspilling.spor.find((s) => s.id === fulgt.id) : null
        if (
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
            lapp = new Marker({ element: el, anchor: 'left', offset: [10, 0], subpixelPositioning: true }).setLngLat([lng, lat]).addTo(map)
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
      let ramme: number | null = null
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
        if (klokke.spiller || ventendeT !== null) ramme = requestAnimationFrame(bilde)
      }
      const tegn = () => {
        if (!map.getSource('spor') || !map.getSource('spor-hode')) return false
        bilde()
        return true
      }
      const venter = !tegn()
      const vedLast = () => {
        tegn()
      }
      if (venter) map.once('load', vedLast)
      const av = klokke.abonner(() => {
        if (ramme === null) ramme = requestAnimationFrame(bilde)
      })
      // Drar brukeren kartet et annet sted, slippes løperen som følges.
      const vedDrag = (e: { originalEvent?: unknown }) => {
        if (valg.følg && e.originalEvent) avspilling.onFølg?.(null)
      }
      // Dreier brukeren kartet selv mens en løper følges, slås automatisk dreining av.
      const vedRoter = (e: { originalEvent?: unknown }) => {
        if (valg.følg && valg.følgRetning !== false && e.originalEvent) {
          avspilling.onFølgRetning?.(false)
        }
      }
      map.on('dragstart', vedDrag)
      map.on('rotatestart', vedRoter)
      return () => {
        aktiv = false
        av()
        map.off('dragstart', vedDrag)
        map.off('rotatestart', vedRoter)
        map.off('zoomstart', vedZoomStart)
        map.off('move', ordneLapper)
        if (ramme !== null) cancelAnimationFrame(ramme)
        if (venter) map.off('load', vedLast)
        for (const lapp of lapper.values()) lapp.remove()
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
