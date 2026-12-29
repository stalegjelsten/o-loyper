import { LØYPETYPE_PPEN, løypetypeFraAttributt } from './loypetype'
import { påLøypeorden } from './loypeorden'
import { lesToppfelt } from './toppfelt'
import type {
  Beskrivelsesmodus,
  Control,
  ControlKind,
  Course,
  DescriptionBox,
  DescriptionEntry,
  EventData,
  Dragrad,
  KartbyttePåPost,
  Kartobjekt,
  KartobjektArt,
  Kartsymbol,
  KartsymbolArt,
  Klypepost,
  Leg,
  Lengdemåling,
  Løypeledd,
  Merking,
  Nummereringsstil,
  Poengkolonne,
  Postendring,
  Utskrift,
  Punkt,
  Ringklipp,
  StafettOppsett,
  Strekklipp,
  Tekstlinje,
  Veivalg,
} from './types'
import { KOLONNE_NAVN, fra2004, til2004 } from './iof'
import { allePostIderILøype } from './gafling'
import { klyperFraAttributt, klyperTilAttributt } from './klypeo'
import { medAndreIder, oppsettFraAttributt, oppsettTilAttributt } from './tsjekkiskOppsett'
import { legNøkkel, strekklengdeMm } from './legs'
import { strekkmål, type Strekkmål } from './strekkmal'
import {
  besteFraAttributt,
  lovligFraAttributt,
  valgFraAttributt,
  avvistFraAttributt,
  ryddVeivalg,
  veivalgPerStrekk,
  veivalgtekst,
} from './veivalg'
import { filId, medPostId } from './postid'
import { KUTTFARGE, PPEN_SYMBOL } from './kartsymboler'
import { rensSkjul } from './filteromrade'
import { kurveFraAttributt, kurveTilAttributt } from './kurvemaske'
import { glyferLangsLinje, linjeFraAttributt, linjeTilAttributt, linjetekstboks, linjetekststørrelse } from './linjetekst'
import { FYLLSTREK_MM, fyllinje } from './fyltflate'

/**
 * Leser en Purple Pen-løypefil (.ppen). Formatet er flat XML der poster og
 * løyper er skilt: hver løype peker på en lenket liste av <course-control>,
 * som igjen peker på en <control>.
 */
export function parsePpen(xmlText: string): EventData {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml')

  const parseError = doc.querySelector('parsererror')
  if (parseError) {
    throw new Error(`Ugyldig XML i løypefila: ${parseError.textContent?.trim()}`)
  }
  if (!doc.querySelector('course-scribe-event')) {
    throw new Error('Fila ser ikke ut til å være en Purple Pen-løypefil (.ppen).')
  }
  return parsePpenDoc(doc)
}

function parsePpenDoc(doc: Document): EventData {
  const event = doc.querySelector('event')
  const mapEl = event?.querySelector('map')

  const utskrift = parsePrintScale(doc)
  const controls = [...doc.querySelectorAll('control')].map((el) =>
    parseControl(el, utskrift),
  )
  const byId = new Map(controls.map((c) => [c.id, c]))

  // <course-control> er kjedeledd, ikke løyper: id -> {controlId, nextId, ...}
  type LeddInfo = {
    id: string
    controlId: string
    next?: string
    nummer?: Punkt
    kartbytte?: boolean
    vending?: boolean
    drag?: Dragrad
    etterSløyfe?: number
    poeng?: number
    gafling?: Løypeledd['gafling']
  }
  const links = new Map<string, LeddInfo>()
  for (const cc of doc.querySelectorAll('course-control')) {
    const id = cc.getAttribute('id')
    const controlId = cc.getAttribute('control')
    if (!id || !controlId) continue
    const byttekart = cc.getAttribute('map-exchange') === 'true'
    // Et kartbytte lagt inn i Purple Pen på posten går foran appens egne.
    const etterSløyfe = byttekart ? undefined : lesEtterSløyfe(cc.getAttribute('layout-loop-exchange'))
    const vending =
      (byttekart && cc.getAttribute('map-flip') === 'true') ||
      (etterSløyfe !== undefined && cc.getAttribute('layout-loop-exchange-flip') === 'true')
    const drag =
      byttekart || etterSløyfe !== undefined ? undefined : DRAGRAD[cc.getAttribute('layout-interval') ?? '']
    const kartbytte = byttekart || etterSløyfe !== undefined || Boolean(drag)
    const poengRå = Number(cc.getAttribute('points'))
    const poeng = Number.isFinite(poengRå) && poengRå > 0 ? poengRå : undefined
    const varAttr = cc.getAttribute('variation')
    const varEnd = cc.getAttribute('variation-end') ?? ''
    const greiner = [...cc.children]
      .filter((c) => c.tagName === 'variation')
      .map((v) => v.getAttribute('course-control') ?? '')
      .filter(Boolean)
    const gafling: Løypeledd['gafling'] =
      (varAttr === 'fork' || varAttr === 'loop') && varEnd && greiner.length >= 2
        ? { type: varAttr === 'loop' ? 'sløyfe' : 'gafling', sluttLedd: varEnd, greiner }
        : undefined
    links.set(id, {
      id,
      controlId,
      next: cc.querySelector('next')?.getAttribute('course-control') ?? undefined,
      ...nummerFelt(cc.querySelector('number-location')),
      ...løypeklippFelt(cc),
      ...(kartbytte ? { kartbytte: true } : {}),
      ...(vending ? { vending: true } : {}),
      ...(drag ? { drag } : {}),
      ...(etterSløyfe !== undefined ? { etterSløyfe } : {}),
      ...(poeng ? { poeng } : {}),
      ...(gafling ? { gafling } : {}),
    })
  }

  const mapScale = Number(mapEl?.getAttribute('scale')) || 10000
  const mapFile = mapEl?.textContent?.trim() || ''

  const legElementer = [...doc.querySelectorAll('leg')]
  const legs = legElementer.map(parseLeg).filter((leg): leg is Leg => Boolean(leg))
  const veivalg = legElementer.flatMap(parseVeivalg)

  const courses = [...doc.querySelectorAll('course')]
    // <course course="3"/> inne i <special-object> er referanser, ikke løyper.
    .filter((el) => el.hasAttribute('id') && el.querySelector('name'))
    .map((el) => parseCourse(el, links, byId, mapScale, { controls, legs, ...(veivalg.length > 0 ? { veivalg } : {}) }))
    // Rekkefølgen er den løypeleggeren har satt i Purple Pen (`order`), og
    // ellers den løypene er lagt inn i. Se lib/loypeorden.ts.
    .sort(påLøypeorden)

  // Postene navngis med Purple Pens egne id-er hele veien gjennom lesingen, og
  // får appens prefiks til slutt — ett sted, framfor på hver id som lages.
  return medPostId(
    {
      title: event?.querySelector('title')?.textContent?.trim() || 'Uten navn',
      mapFile,
      // Purple Pen har ett kart per prosjekt, men resten av appen skal slippe å
      // vite hvilket program fila kom fra.
      mapFiles: mapFile ? [mapFile] : [],
      mapScale,
      ...bildekartFelt(mapEl),
      printScale: utskrift,
      controls,
      courses,
      legs,
      ...(veivalg.length > 0 ? { veivalg } : {}),
      symboler: parseSymboler(doc),
      objekter: parseObjekter(doc),
      ...(event
        ? utskriftFelt(parseUtskrift(event, event.querySelector('all-controls')))
        : {}),
      ...beskrivelsesmodusFelt(event?.querySelector('all-controls')),
      ...blandLillaFelt(event?.querySelector('course-appearance')),
      ...symbolstørrelseFelt(event?.querySelector('course-appearance')),
      ...kartnormFelt(event?.querySelector('standards')),
      ...størrelserFelt(event?.querySelector('course-appearance')),
    },
    'ppen',
  )
}

/**
 * Oppløsningen til et bildekart. Purple Pen skriver `dpi` bare for
 * `kind="bitmap"`; et PDF-kart gjør programmet om til bilde selv, med en
 * oppløsning som ikke står i fila.
 */
function bildekartFelt(map: Element | null | undefined): { bildekartDpi?: number } {
  if (map?.getAttribute('kind') !== 'bitmap') return {}
  const dpi = Number(map.getAttribute('dpi'))
  return dpi > 0 ? { bildekartDpi: dpi } : {}
}

/** Purple Pens navn på merkingen, oversatt til appens. */
const MERKING_PER_KIND: Record<string, Merking> = {
  none: 'ingen',
  all: 'hele',
  'beginning-part': 'første-del',
  'end-part': 'siste-del',
  // Kartutlevering midt på strekket er ikke merking, men et eget symbol på
  // linja. Strekket i seg selv er umerket.
  'map-issue-middle': 'ingen',
}

/**
 * Leser et <leg>: strekket mellom to poster, slik det ser ut når det har mer
 * ved seg enn den rette linja.
 *
 * Purple Pen lager bare <leg> for strekk som har knekk, merking eller hull, så
 * de fleste strekk står ikke her i det hele tatt.
 */
function parseLeg(el: Element): Leg | null {
  const fromId = el.getAttribute('start-control')
  const toId = el.getAttribute('end-control')
  if (!fromId || !toId) return null

  const bends = [...el.querySelectorAll('bends > location')].map(punkt)

  const flagging = el.querySelector('flagging')
  const flaggSlag = flagging?.getAttribute('kind') ?? ''
  const merking = flagging ? (MERKING_PER_KIND[flaggSlag] ?? 'ingen') : 'ingen'
  const kartutdelingPunkt =
    flaggSlag === 'map-issue-middle'
      ? { x: tall(flagging, 'x'), y: tall(flagging, 'y') }
      : undefined

  const klipp: Strekklipp[] = [...el.querySelectorAll('gaps > gap')]
    .map((g) => ({ fra: tall(g, 'start'), lengde: tall(g, 'length') }))
    .filter((k) => k.lengde > 0)

  if (bends.length === 0 && merking === 'ingen' && klipp.length === 0 && !kartutdelingPunkt) {
    return null
  }

  const leg: Leg = { fromId, toId, bends, merking }
  if (klipp.length > 0) leg.klipp = klipp
  if (merking === 'første-del' || merking === 'siste-del') {
    leg.merkeSkille = { x: tall(flagging, 'x'), y: tall(flagging, 'y') }
  }
  if (kartutdelingPunkt) leg.kartutdelingPunkt = kartutdelingPunkt
  return leg
}

/**
 * Veivalgene på et strekk (lib/veivalg.ts). De står på `<leg>` også når
 * strekket er rett og umerket; Purple Pen lar attributtene være.
 */
function parseVeivalg(el: Element): Veivalg[] {
  const fromId = el.getAttribute('start-control')
  const toId = el.getAttribute('end-control')
  if (!fromId || !toId) return []
  const ut: Veivalg[] = lovligFraAttributt(el.getAttribute('layout-legal-route')).map(({ courseId, vei }) => ({
    fromId,
    toId,
    ...(courseId ? { courseId } : {}),
    lovlig: vei,
  }))
  const legg = (courseId: string | undefined, felt: Pick<Veivalg, 'valg' | 'avvist'>) => {
    const her = ut.find((v) => v.courseId === courseId)
    if (her) Object.assign(her, felt)
    else ut.push({ fromId, toId, ...(courseId ? { courseId } : {}), ...felt })
  }
  const valg = valgFraAttributt(el.getAttribute('layout-route-choices'))
  for (const v of valg) legg(v.courseId, { valg: v.valg })
  for (const v of avvistFraAttributt(el.getAttribute('layout-rejected-routes'))) legg(v.courseId, { avvist: v.avvist })
  const beste = valg.length === 0 && besteFraAttributt(el.getAttribute('layout-best-route'))
  if (beste) legg(undefined, { valg: beste })
  return ut
}

/** Stigningen appen har regnet, i `layout-climb`: «meter:grunnlag». */
function parseRegnetStigning(el: Element): Course['regnetStigning'] {
  const m = /^(\d+(?:\.\d+)?):(\S+)$/.exec(el.getAttribute('layout-climb') ?? '')
  return m ? { m: Number(m[1]), grunnlag: m[2]! } : undefined
}

/** Hvordan lengden på løypa måles, i `layout-length` på `<course>`. */
const LENGDE_PPEN: Record<Lengdemåling, string> = { luftlinje: 'straight', lovlig: 'legal' }
const LENGDEMÅLING: Record<string, Lengdemåling> = { straight: 'luftlinje', legal: 'lovlig' }

function punkt(el: Element): Punkt {
  return { x: tall(el, 'x'), y: tall(el, 'y') }
}

function tall(el: Element | null, navn: string): number {
  return Number(el?.getAttribute(navn)) || 0
}

/**
 * Utskriftsmålestokken løypene er tenkt trykket i.
 *
 * Purple Pen lagrer den per løype (`<options print-scale>`) og for alle poster
 * samlet (`<all-controls print-scale>`). Nesten alltid er de like; er de ikke
 * det, velger vi den som brukes av flest løyper. Postringene skal ha én
 * størrelse i appen, og da er den vanligste det beste svaret.
 */
function parsePrintScale(doc: Document): number | undefined {
  const antall = new Map<number, number>()
  for (const el of doc.querySelectorAll('options[print-scale]')) {
    const scale = Number(el.getAttribute('print-scale'))
    if (scale > 0) antall.set(scale, (antall.get(scale) ?? 0) + 1)
  }
  if (antall.size > 0) {
    return [...antall].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]
  }

  const alle = Number(
    doc.querySelector('all-controls')?.getAttribute('print-scale'),
  )
  return alle > 0 ? alle : undefined
}

/**
 * Leser spesialobjektene som er løypepåtrykk: kryssingspunkter, forbudte
 * områder og ruter, grenser, førstehjelp og drikke. Tekst, bilder og
 * postbeskrivelser står også som spesialobjekter, men er ikke noe i terrenget.
 */
function parseSymboler(doc: Document): Kartsymbol[] {
  const ut: Kartsymbol[] = []
  for (const el of doc.querySelectorAll('special-object')) {
    // Kutting står som en farget linje Purple Pen kan vise, merket for appen.
    const erKutt = el.getAttribute('kind') === 'line' && el.getAttribute('layout-cut') === 'true'
    const art = erKutt ? 'kutt' : PPEN_SYMBOL[el.getAttribute('kind') ?? '']
    if (!art) continue
    const punkter = [...el.children]
      .filter((c) => c.tagName === 'location')
      .map(punkt)
    if (punkter.length === 0) continue

    const symbol: Kartsymbol = { art, punkter }
    const id = el.getAttribute('id')
    if (id) symbol.id = id
    const vinkel = el.getAttribute('orientation')
    if (vinkel) symbol.vinkel = Number(vinkel) || 0
    if (erKutt) {
      const farge = [...el.children].find((c) => c.tagName === 'appearance')?.getAttribute('color')
      if (farge && farge !== KUTTFARGE) symbol.farge = farge
    }
    // Sperringer (lib/sperring.ts): grensa med bredden på beltet, og beltet.
    const belte = Number(el.getAttribute('layout-barrier-width'))
    if (art === 'forbudt-grense' && belte > 0) symbol.sperrebelte = belte
    const sperring = el.getAttribute('layout-barrier-of')
    if (art === 'forbudt-område' && sperring) symbol.sperring = sperring
    // Uten løypeliste står objektet i alle løyper.
    const { løyper, deler } = parseLøypeRef(el, true)
    if (løyper.length > 0) symbol.løyper = løyper
    if (deler) symbol.deler = deler
    ut.push(symbol)
  }
  return ut
}

/** Leser `<courses > course>` på et spesialobjekt, inkludert `part`-attributtet. */
function parseLøypeRef(
  el: Element,
  ignorerAllePoster: boolean,
): { løyper: string[]; deler?: Record<string, number[]> } {
  const løyper: string[] = []
  const harAlleDeler = new Set<string>()
  const delerMap: Record<string, number[]> = {}
  for (const c of el.querySelectorAll('courses > course')) {
    const id = c.getAttribute('course') ?? ''
    if (!id || (ignorerAllePoster && id === '0')) continue
    if (!løyper.includes(id)) løyper.push(id)
    const partAttr = c.getAttribute('part')
    if (partAttr !== null) {
      const p = Number(partAttr)
      if (Number.isInteger(p) && p >= 0) {
        const liste = delerMap[id] ?? []
        if (!liste.includes(p)) liste.push(p)
        delerMap[id] = liste.sort((a, b) => a - b)
      }
    } else {
      harAlleDeler.add(id)
    }
  }
  // En oppføring uten `part` betyr alle deler av løypa.
  for (const id of harAlleDeler) delete delerMap[id]
  return {
    løyper,
    ...(Object.keys(delerMap).length > 0 ? { deler: delerMap } : {}),
  }
}

const KARTUTDELING_PLASS: Record<string, NonNullable<Control['kartutdelingPlass']>> = {
  beginning: 'start',
  middle: 'midt',
  end: 'slutt',
}
const KARTUTDELING_PLASS_PPEN: Record<NonNullable<Control['kartutdelingPlass']>, string> = {
  start: 'beginning',
  midt: 'middle',
  slutt: 'end',
}

function parseControl(el: Element, utskrift?: number): Control {
  const loc = el.querySelector('location')
  const descriptions: DescriptionEntry[] = []

  for (const d of el.querySelectorAll('description')) {
    const box = d.getAttribute('box') as DescriptionBox | null
    if (!box) continue
    const ref = d.getAttribute('iof-2004-ref')
    const text = d.getAttribute('text') ?? undefined
    if (!ref && !text) continue
    descriptions.push({ box, ref: ref ?? '', text })
  }

  const control: Control = {
    id: el.getAttribute('id') ?? '',
    kind: (el.getAttribute('kind') as ControlKind) ?? 'normal',
    code: el.querySelector('code')?.textContent?.trim() || undefined,
    x: Number(loc?.getAttribute('x')) || 0,
    y: Number(loc?.getAttribute('y')) || 0,
    // Purple Pen skriver 2004-koder; resten av appen regner med 2024.
    descriptions: fra2004(descriptions),
  }
  const orientation = el.getAttribute('orientation')
  if (orientation) control.orientation = Number(orientation) || 0
  if (control.kind === 'map-issue') {
    const plass = KARTUTDELING_PLASS[el.getAttribute('map-issue-location') ?? '']
    if (plass && plass !== 'start') control.kartutdelingPlass = plass
  }
  const ringklipp = parseRingklipp(el, utskrift)
  if (ringklipp.length > 0) control.ringklipp = ringklipp
  return control
}

/**
 * Klippene i postringen.
 *
 * Purple Pen lagrer dem per utskriftsmålestokk — ringen er ulik stor i 1:10 000
 * og 1:15 000, og dekker da ulike ting — og i to former: nye filer har buene
 * som `<circle-gaps>` («start:stopp,…» i grader), eldre bare 32 biter i
 * `<gaps>`, én per 11,25 grader, der 0 er klipt bort. Appen har én
 * utskriftsmålestokk, og leser klippene for den; finnes de ikke, de første.
 */
function parseRingklipp(el: Element, målestokk?: number): Ringklipp[] {
  const forMålestokk = (navn: string): Element | undefined => {
    const alle = [...el.children].filter((c) => c.tagName === navn)
    return (
      alle.find((c) => Number(c.getAttribute('scale')) === målestokk) ?? alle[0]
    )
  }
  const nye = forMålestokk('circle-gaps')?.textContent?.trim() ?? ''
  if (nye.includes(':')) return lesBuer(nye)

  const gamle = forMålestokk('gaps')?.textContent?.trim() ?? ''
  if (gamle.includes(':')) return lesBuer(gamle)
  if (!/^[01]{1,32}$/.test(gamle)) return []

  const biter = gamle.padStart(32, '0')
  // Bit 0 er den siste i teksten, og dekker de første 11,25 gradene.
  const på = (i: number) => biter[31 - (((i % 32) + 32) % 32)] === '1'
  if ([...biter].every((b) => b === '1')) return []
  if ([...biter].every((b) => b === '0')) return [{ fra: 0, til: 360 }]

  const ut: Ringklipp[] = []
  for (let i = 0; i < 32; i++) {
    if (på(i) || !på(i - 1)) continue
    let j = i
    while (!på(j)) j++
    ut.push({ fra: (i * 360) / 32, til: (j * 360) / 32 })
  }
  return ut
}

function lesBuer(tekst: string): Ringklipp[] {
  return tekst
    .split(',')
    .map((del) => del.split(':').map(Number))
    .filter((par) => par.length === 2 && par.every(Number.isFinite))
    .map(([fra, til]) => ({ fra: fra!, til: til! }))
    .filter((k) => k.til > k.fra)
}

const OBJEKTART: Record<string, KartobjektArt> = {
  'white-out': 'whiteout',
  text: 'tekst',
  image: 'bilde',
  line: 'linje',
  rectangle: 'ramme',
  ellipse: 'ellipse',
  descriptions: 'beskrivelse',
}
const OBJEKTSLAG = Object.fromEntries(
  Object.entries(OBJEKTART).map(([slag, art]) => [art, slag]),
) as Record<KartobjektArt, string>
// Purple Pen kjenner ikke korridorer, og avviser et slag det ikke kjenner.
// Korridoren står derfor som en linje langs midten, med breddene ved siden av.
OBJEKTSLAG.korridor = 'line'
// Et område med eget kartinnhold står som en lukket, hvit hårstrek, så
// Purple Pen ikke tegner noe som synes.
OBJEKTSLAG.filterområde = 'line'
// Tekst langs linje står som en vanlig tekst i boksen rundt bokstavene, så
// Purple Pen viser den (rett); linja står i `layout-text-path`.
OBJEKTSLAG.linjetekst = 'text'
// En fylt flate står som en linje som skraverer den, se `lib/fyltflate.ts`.
OBJEKTSLAG.flate = 'line'

/** Layoutobjektene: whiteout, tekst, bilder, linjer, rammer og postbeskrivelser. */
function parseObjekter(doc: Document): Kartobjekt[] {
  const ut: Kartobjekt[] = []
  for (const el of doc.querySelectorAll('special-object')) {
    const slag = OBJEKTART[el.getAttribute('kind') ?? '']
    if (!slag) continue
    // Et kutt står som en linje, men er påtrykk i løypa, se parseSymboler.
    if (el.getAttribute('layout-cut') === 'true') continue
    const korridorbredder = slag === 'linje' ? el.getAttribute('layout-corridor-widths') : null
    const kartinnhold = slag === 'linje' ? el.getAttribute('layout-map-filter') : null
    const flate = slag === 'linje' ? el.getAttribute('layout-fill') : null
    const tekstlinje = slag === 'tekst' ? el.getAttribute('layout-text-path') : null
    const art: KartobjektArt =
      korridorbredder !== null
        ? 'korridor'
        : kartinnhold !== null
          ? 'filterområde'
          : flate !== null
            ? 'flate'
            : tekstlinje !== null
              ? 'linjetekst'
              : slag
    const barn = (navn: string) =>
      [...el.children].find((c) => c.tagName === navn)
    // Tekst langs linje står i boksen rundt bokstavene for Purple Pen; linja
    // er i attributtet.
    const punkter =
      tekstlinje !== null || flate !== null
        ? linjeFraAttributt(tekstlinje ?? flate!)
        : [...el.children].filter((c) => c.tagName === 'location').map(punkt)
    if (art === 'linjetekst' && punkter.length < 2) continue
    // Omrisset er lukket i fila, for Purple Pen; i appen gjentas ikke punktet.
    if (art === 'filterområde' && punkter.length > 3) {
      const [f, s] = [punkter[0]!, punkter[punkter.length - 1]!]
      if (f.x === s.x && f.y === s.y) punkter.pop()
    }
    if (punkter.length === 0) continue

    const objekt: Kartobjekt = { id: el.getAttribute('id') ?? '', art, punkter }
    if (kartinnhold !== null) objekt.filter = { skjul: rensSkjul(kartinnhold.split(',')) }
    const { løyper, deler } = parseLøypeRef(el, false)
    if (løyper.length > 0) objekt.løyper = løyper
    if (deler) objekt.deler = deler
    const målestokk = Number(el.getAttribute('layout-scale'))
    if (målestokk > 0) objekt.målestokk = målestokk
    if ((art === 'whiteout' || art === 'korridor') && el.getAttribute('layout-north-lines') === 'true') {
      objekt.nordlinjer = true
    }
    const kanFormes = art === 'whiteout' || (art === 'ramme' && el.hasAttribute('layout-inset-scale'))
    if (kanFormes && el.getAttribute('layout-map-shape') === 'true') objekt.kartform = true
    const kurve = kanFormes ? kurveFraAttributt(el.getAttribute('layout-map-curve')) : undefined
    if (kurve) objekt.kurve = kurve
    const merke = el.getAttribute('layout-approval-stamp')
    if (art === 'bilde' && merke) {
      objekt.godkjenningsmerke = merke
      const farge = el.getAttribute('layout-approval-color')
      if (farge) objekt.farge = farge
    }
    if (korridorbredder !== null) {
      const bredder = korridorbredder.split(';').map(Number)
      if (bredder.length === punkter.length && bredder.every((b) => b > 0)) objekt.bredder = bredder
      if (el.getAttribute('layout-corridor-straight') === 'true') objekt.kantet = true
      if (el.getAttribute('layout-corridor-no-legs') === 'true') objekt.utenStrekk = true
      if (el.getAttribute('layout-corridor-brush') === 'true') objekt.pensel = true
      const belte = Number(el.getAttribute('layout-corridor-belt'))
      if (belte > 0) objekt.belte = belte
    }
    const innfelt = Number(el.getAttribute('layout-inset-scale'))
    if (art === 'ramme' && innfelt > 0) {
      const midt = { x: Number(el.getAttribute('layout-inset-x')), y: Number(el.getAttribute('layout-inset-y')) }
      if (Number.isFinite(midt.x) && Number.isFinite(midt.y)) {
        objekt.innfelt = {
          midt,
          målestokk: innfelt,
          ...(el.getAttribute('layout-inset-all-controls') === 'true' ? { allePoster: true as const } : {}),
          ...(el.getAttribute('layout-inset-no-label') === 'true' ? { utenMålestokk: true as const } : {}),
        }
        // Et tomt utvalg er et vanlig kart, også når kartet rundt er forenklet.
        const skjul = el.getAttribute('layout-inset-filter')
        if (skjul !== null) {
          objekt.innfelt.filter = {
            skjul: rensSkjul(skjul.split(',')),
            ...(el.getAttribute('layout-inset-grayscale') === 'true' ? { gråtoner: true } : {}),
          }
        }
      }
    }
    if (art === 'tekst' || art === 'linjetekst') {
      const juster = el.getAttribute('layout-text-align')
      if (juster === 'midt' || juster === 'slutt') objekt.juster = juster
    }
    if (art === 'tekst' && el.getAttribute('layout-shrink-to-fit') === 'true') objekt.krymp = true
    const toppfelt = lesToppfelt(el.getAttribute('layout-heading-points')?.split(';').map(Number), punkter.length)
    if (toppfelt) objekt.toppfelt = toppfelt
    if (art === 'linjetekst') {
      if (el.getAttribute('layout-text-path-straight') === 'true') objekt.kantet = true
    }
    const arkB = Number(el.getAttribute('layout-sheet-width'))
    const arkH = Number(el.getAttribute('layout-sheet-height'))
    if (arkB > 0 && arkH > 0) objekt.ark = { bredde: arkB, høyde: arkH }
    const midtX = el.getAttribute('layout-sheet-center-x')
    const midtY = el.getAttribute('layout-sheet-center-y')
    if (midtX !== null && midtY !== null && Number.isFinite(Number(midtX)) && Number.isFinite(Number(midtY))) {
      objekt.arkmidt = { x: Number(midtX), y: Number(midtY) }
    }

    const tekst = barn('text')?.textContent
    if (tekst) objekt.tekst = tekst
    const skrift = barn('font')
    if (skrift) {
      objekt.skrift = {
        navn: skrift.getAttribute('name') ?? 'Arial',
        fet: skrift.getAttribute('bold') === 'true',
        kursiv: skrift.getAttribute('italic') === 'true',
      }
      const høyde = Number(skrift.getAttribute('height'))
      if (høyde > 0) objekt.skrift.høyde = høyde
    }
    const utseende = barn('appearance')
    if (utseende) {
      const farge = utseende.getAttribute('color')
      if (farge) objekt.farge = farge
      const kolonner = Number(utseende.getAttribute('columns'))
      if (kolonner > 1) objekt.kolonner = kolonner
      if (art === 'tekst' && utseende.getAttribute('white-background') === 'true') objekt.hvitBunn = true
      const slag = utseende.getAttribute('line-kind')
      // Linja en korridor står som i fila, er bare til for Purple Pen. Den
      // er kantlinja først når korridoren er merket med det.
      const utenKant =
        art === 'filterområde' || art === 'flate' || (art === 'korridor' && el.getAttribute('layout-corridor-edge') !== 'true')
      if (utenKant && art !== 'flate') delete objekt.farge
      if (!utenKant && (slag === 'single' || slag === 'double' || slag === 'dashed')) {
        objekt.linje = { slag, bredde: tall(utseende, 'line-width') }
        if (utseende.hasAttribute('gap-size')) objekt.linje.mellomrom = tall(utseende, 'gap-size')
        if (utseende.hasAttribute('dash-size')) objekt.linje.strek = tall(utseende, 'dash-size')
        if (utseende.hasAttribute('corner-radius')) objekt.linje.hjørne = tall(utseende, 'corner-radius')
      }
    }
    const bilde = barn('image-data')
    if (bilde) {
      objekt.bilde = {
        format: bilde.getAttribute('format') ?? 'png',
        data: (bilde.textContent ?? '').replace(/\s+/g, ''),
      }
    }
    ut.push(objekt)
  }
  return ut
}

function parseCourse(
  el: Element,
  links: Map<
    string,
    {
      id: string
      controlId: string
      next?: string
      nummer?: Punkt
      ringklipp?: Ringklipp[]
      kartbytte?: boolean
      vending?: boolean
      drag?: Dragrad
      etterSløyfe?: number
      poeng?: number
      gafling?: Løypeledd['gafling']
    }
  >,
  byId: Map<string, Control>,
  mapScale: number,
  strekk: Pick<EventData, 'controls' | 'legs' | 'veivalg'>,
): Course {
  const controlIds: string[] = []
  const nummerplass: Record<string, Punkt> = {}
  const ringklipp: Record<string, Ringklipp[]> = {}
  const kartbytter: KartbyttePåPost[] = []
  const poeng: Record<string, number> = {}
  const seen = new Set<string>()

  const førsteLedd = el.querySelector('first')?.getAttribute('course-control') ?? undefined
  let cursor = førsteLedd
  // `seen` beskytter mot at en ødelagt fil lager en evig løkke i kjeden.
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor)
    const link = links.get(cursor)
    if (!link) break
    const plass = controlIds.length
    controlIds.push(link.controlId)
    if (link.nummer) nummerplass[link.controlId] = link.nummer
    if (link.ringklipp) ringklipp[link.controlId] = link.ringklipp
    if (link.kartbytte) {
      kartbytter.push({
        plass,
        ...(link.vending ? { vending: true } : {}),
        ...(link.drag ? { drag: link.drag } : {}),
      })
    }
    if (link.poeng) poeng[link.controlId] = link.poeng
    cursor = link.next
  }

  // Samle hele grafen av `<course-control>`-ledd når løypa har gafling/sløyfe.
  const nådde = new Map<string, Løypeledd>()
  let harGafling = false
  if (førsteLedd) {
    const kø = [førsteLedd]
    while (kø.length > 0) {
      const id = kø.shift()!
      if (nådde.has(id)) continue
      const link = links.get(id)
      if (!link) continue
      if (link.gafling) harGafling = true
      if (link.nummer && !nummerplass[link.controlId]) nummerplass[link.controlId] = link.nummer
      if (link.ringklipp && !ringklipp[link.controlId]) ringklipp[link.controlId] = link.ringklipp
      if (link.poeng && !poeng[link.controlId]) poeng[link.controlId] = link.poeng
      nådde.set(id, {
        id: link.id,
        postId: link.controlId,
        ...(link.next ? { neste: link.next } : {}),
        ...(link.gafling ? { gafling: link.gafling } : {}),
        ...(link.kartbytte ? { kartbytte: true } : {}),
        ...(link.vending ? { vending: true } : {}),
        ...(link.drag ? { drag: link.drag } : {}),
        ...(link.etterSløyfe !== undefined ? { etterSløyfe: link.etterSløyfe } : {}),
        ...(link.poeng ? { poeng: link.poeng } : {}),
      })
      if (link.next) kø.push(link.next)
      if (link.gafling) {
        kø.push(link.gafling.sluttLedd, ...link.gafling.greiner)
      }
    }
  }

  const nameEl = el.querySelector('name')
  const labelsEl = el.querySelector('labels')
  const optionsEl = el.querySelector('options')
  const erPoeng = el.getAttribute('kind') === 'score'
  const råStil = NUMMERERINGSSTIL[labelsEl?.getAttribute('label-kind') ?? '']
  const nummereringsstil = råStil && råStil !== 'sekvens' ? råStil : undefined
  const førsteNrRå = Number(labelsEl?.getAttribute('first-control-ordinal'))
  const førstePostnummer =
    Number.isInteger(førsteNrRå) && førsteNrRå > 1 ? førsteNrRå : undefined
  const kolRå = optionsEl?.getAttribute('score-column')
  const poengkolonne: Poengkolonne | undefined =
    kolRå === 'A' || kolRå === 'B' || kolRå === 'H' ? kolRå : undefined

  // Ekstrapostene i klype-O har ikke noe ledd, så nummeret og klippene deres
  // står sammen med dem (lib/klypeo.ts).
  const klyper: Klypepost[] = []
  const iLøypa = new Set([...controlIds, ...[...nådde.values()].map((l) => l.postId)])
  for (const k of klyperFraAttributt(el.getAttribute('layout-clothespins'))) {
    if (!byId.has(k.ekstra) || iLøypa.has(k.ekstra) || !iLøypa.has(k.post)) continue
    klyper.push({ post: k.post, ekstra: k.ekstra, ...(k.antall ? { antall: k.antall } : {}) })
    if (k.nummer) nummerplass[k.ekstra] = k.nummer
    if (k.ringklipp) ringklipp[k.ekstra] = k.ringklipp
  }

  const tsjekkisk = oppsettFraAttributt(el.getAttribute('layout-czech-relay'))
  const løypetype = løypetypeFraAttributt(el.getAttribute('layout-course-type'))

  const skjulVarianterPåKart = nameEl?.getAttribute('hide-variations-on-map') === 'true'
  const maksRå = Number(nameEl?.getAttribute('layout-max-variations'))
  const maksVarianter = Number.isInteger(maksRå) && maksRå >= 1 ? maksRå : undefined
  const stafett = parseStafett(el)
  const orden = Number(el.getAttribute('order'))
  const tekstlinjer = parseTekstlinjer(el)
  const delUtskrift = parseDelUtskrifter(el)
  const delValg = parseDelValg(el)
  const id = el.getAttribute('id') ?? ''
  const lengdemåling = LENGDEMÅLING[el.getAttribute('layout-length') ?? '']
  const mål = strekkmål(strekk, { id, ...(lengdemåling ? { lengdemåling } : {}) })
  const regnetStigning = parseRegnetStigning(el)
  return {
    id,
    name: nameEl?.textContent?.trim() || 'Uten navn',
    ...(Number.isFinite(orden) && orden > 0 ? { orden } : {}),
    controlIds,
    lengthM: erPoeng ? 0 : courseLength(controlIds, byId, mapScale, mål),
    ...(lengdemåling ? { lengdemåling } : {}),
    // Purple Pen skriver stigningen som attributt på <options>. Elementet
    // <climb> leses fortsatt, for filer andre programmer har laget.
    climbM:
      Number(optionsEl?.getAttribute('climb')) ||
      Number(el.querySelector('climb')?.textContent) ||
      undefined,
    ...(regnetStigning ? { regnetStigning } : {}),
    // Løypeleggerne bruker gjerne undertittelen til klassene («H21, D21»).
    undertittel:
      el.querySelector('secondary-title')?.textContent?.trim() || undefined,
    ...beskrivelsesmodusFelt(optionsEl),
    ...(tekstlinjer.length > 0 ? { tekstlinjer } : {}),
    ...utskriftFelt(parseUtskrift(el, optionsEl)),
    ...(kartbytter.length > 0 ? { kartbytter } : {}),
    ...(delUtskrift ? { delUtskrift } : {}),
    ...(delValg ? { delValg } : {}),
    ...(harGafling && førsteLedd ? { førsteLedd, ledd: [...nådde.values()] } : {}),
    ...(skjulVarianterPåKart ? { skjulVarianterPåKart: true } : {}),
    ...(maksVarianter ? { maksVarianter } : {}),
    ...(stafett ? { stafett } : {}),
    ...(erPoeng ? { art: 'poeng' as const } : {}),
    ...(nummereringsstil ? { nummereringsstil } : {}),
    ...(førstePostnummer ? { førstePostnummer } : {}),
    ...(Object.keys(poeng).length > 0 ? { poeng } : {}),
    ...(poengkolonne ? { poengkolonne } : {}),
    ...(Object.keys(nummerplass).length > 0 ? { nummerplass } : {}),
    ...(Object.keys(ringklipp).length > 0 ? { ringklipp } : {}),
    ...(klyper.length > 0 ? { klyper } : {}),
    ...(tsjekkisk ? { tsjekkisk } : {}),
    ...(løypetype ? { løypetype } : {}),
    ...(el.getAttribute('layout-map-exchanges') === 'true' ? { medKartbytte: true } : {}),
  }
}

/** Oppsettet av en tsjekkisk stafett slik det står i `layout-czech-relay`, eller tom tekst. */
function tsjekkisktekst(løype: Course): string {
  return løype.tsjekkisk ? oppsettTilAttributt(medAndreIder(løype.tsjekkisk, filId)) : ''
}

/** Stigningen appen har regnet, slik den står i `layout-climb`, eller tom tekst. */
function stigningstekst(løype: Course): string {
  return løype.regnetStigning ? `${løype.regnetStigning.m}:${løype.regnetStigning.grunnlag}` : ''
}

/** Klypene i løypa slik de står i `layout-clothespins`, eller tom tekst. */
function klypelinjer(løype: Course): string {
  return klyperTilAttributt(
    (løype.klyper ?? []).map((k) => ({
      post: filId(k.post),
      ekstra: filId(k.ekstra),
      antall: k.antall,
      nummer: løype.nummerplass?.[k.ekstra],
      ringklipp: løype.ringklipp?.[k.ekstra],
    })),
  )
}

function parseStafett(courseEl: Element): StafettOppsett | undefined {
  const relay = barn(courseEl, 'relay')
  const greiner = barnAv(courseEl, 'relay-branch')
  if (!relay && greiner.length === 0) return undefined
  const førsteLag = Number(relay?.getAttribute('first-team')) || 1
  const lag = Number(relay?.getAttribute('teams')) || 0
  const etapper = Number(relay?.getAttribute('legs')) || 1
  const etappeGreiner: Record<string, number> = {}
  for (const g of greiner) {
    const bokstav = g.getAttribute('branch')?.trim()
    const etappe = Number(g.getAttribute('leg'))
    if (bokstav && Number.isInteger(etappe) && etappe >= 1) {
      etappeGreiner[bokstav] = etappe
    }
  }
  if (lag <= 0 && etapper <= 1 && Object.keys(etappeGreiner).length === 0) return undefined
  return {
    førsteLag,
    lag,
    etapper,
    ...(Object.keys(etappeGreiner).length > 0 ? { etappeGreiner } : {}),
  }
}

/** Start- og stopp-poster i en intervalløype (`layout-interval`), og hva postbeskrivelsen viser der. */
const DRAGRAD: Record<string, Dragrad> = { exchange: 'kartbytte', text: 'tekst', none: 'ingen' }
const DRAGRAD_PPEN: Record<Dragrad, string> = { kartbytte: 'exchange', tekst: 'text', ingen: 'none' }

/** Antall sløyfer før kartbyttet i en sommerfugl (`layout-loop-exchange`), se `Løypeledd.etterSløyfe`. */
function lesEtterSløyfe(verdi: string | null): number | undefined {
  return verdi && /^\d$/.test(verdi) ? Number(verdi) : undefined
}

/**
 * Kartbyttet på et ledd: `map-exchange` og `map-flip`, eller `layout-interval`
 * når det er et nytt drag på samme kart — Purple Pen ville delt løypa der. Et
 * bytte mellom sløyfene i en sommerfugl står i `layout-loop-exchange`: Purple
 * Pen har det bare på ett ledd, og ville delt løypa på feil sted.
 */
function skrivBytte(
  l: Element,
  bytte: Pick<Løypeledd, 'vending' | 'drag' | 'etterSløyfe'> | undefined,
): void {
  const sett = (navn: string, verdi: string | undefined) =>
    verdi ? l.setAttribute(navn, verdi) : l.removeAttribute(navn)
  const etter = bytte && !bytte.drag ? bytte.etterSløyfe : undefined
  const iPurplePen = bytte && !bytte.drag && etter === undefined
  sett('map-exchange', iPurplePen ? 'true' : undefined)
  sett('map-flip', iPurplePen && bytte.vending ? 'true' : undefined)
  sett('layout-loop-exchange', etter === undefined ? undefined : String(etter))
  sett('layout-loop-exchange-flip', etter !== undefined && bytte?.vending ? 'true' : undefined)
  sett('layout-interval', bytte?.drag ? DRAGRAD_PPEN[bytte.drag] : undefined)
}

const NUMMERERINGSSTIL: Record<string, Nummereringsstil> = {
  sequence: 'sekvens',
  code: 'kode',
  'sequence-and-code': 'sekvens-kode',
  'sequence-and-score': 'sekvens-poeng',
  'code-and-score': 'kode-poeng',
  score: 'poeng',
}
const NUMMERERINGSSTIL_PPEN: Record<Nummereringsstil, string> = {
  sekvens: 'sequence',
  kode: 'code',
  'sekvens-kode': 'sequence-and-code',
  'sekvens-poeng': 'sequence-and-score',
  'kode-poeng': 'code-and-score',
  poeng: 'score',
}

const BESKRIVELSESMODUS: Record<string, Beskrivelsesmodus> = {
  symbols: 'symboler',
  text: 'tekst',
  'symbols-and-text': 'begge',
}
const BESKRIVELSESMODUS_PPEN: Record<Beskrivelsesmodus, string> = {
  symboler: 'symbols',
  tekst: 'text',
  begge: 'symbols-and-text',
}

function beskrivelsesmodusFelt(
  el: Element | null | undefined,
): { beskrivelsesmodus?: Beskrivelsesmodus } {
  const verdi = BESKRIVELSESMODUS[el?.getAttribute('description-kind') ?? '']
  return verdi && verdi !== 'symboler' ? { beskrivelsesmodus: verdi } : {}
}

const TEKSTLINJE_PLASS: Record<string, Tekstlinje['plass']> = {
  top: 'topp',
  bottom: 'bunn',
  before: 'før-post',
  after: 'etter-post',
}
const TEKSTLINJE_PLASS_PPEN: Record<Tekstlinje['plass'], string> = {
  topp: 'top',
  bunn: 'bottom',
  'før-post': 'before',
  'etter-post': 'after',
}

function parseTekstlinjer(courseEl: Element): Tekstlinje[] {
  const ut: Tekstlinje[] = []
  for (const el of barnAv(courseEl, 'text-line')) {
    const plass = TEKSTLINJE_PLASS[el.getAttribute('position') ?? '']
    const tekst = el.textContent?.trim() ?? ''
    if (!plass || !tekst) continue
    const postId = el.getAttribute('control') || undefined
    ut.push({ plass, ...(postId ? { postId } : {}), tekst })
  }
  return ut
}

/**
 * Klipp i ringen som bare gjelder løypa: `<circle-gaps>` i leddet, med buene
 * slik de står på posten («fra:til,…» i grader). Purple Pen kjenner dem ikke.
 */
function løypeklippFelt(cc: Element): { ringklipp?: Ringklipp[] } {
  const el = barn(cc, 'circle-gaps')
  const klipp = el ? lesBuer(el.textContent?.trim() ?? '') : []
  return klipp.length > 0 ? { ringklipp: klipp } : {}
}

/** Et postnummer flyttet for hånd: avstanden fra postens senter, `<number-location>`. */
function nummerFelt(el: Element | null): { nummer?: Punkt } {
  if (!el) return {}
  const x = Number(el.getAttribute('x'))
  const y = Number(el.getAttribute('y'))
  return Number.isFinite(x) && Number.isFinite(y) ? { nummer: { x, y } } : {}
}

/** Feltet `blandLilla`, når fila tar stilling til om lilla skal blandes med kartet. */
function blandLillaFelt(utseende: Element | null | undefined): { blandLilla?: boolean } {
  const verdi = utseende?.getAttribute('blend-purple')
  return verdi === 'true' || verdi === 'false' ? { blandLilla: verdi === 'true' } : {}
}

/**
 * Kartnormen fila er satt opp etter: Purple Pens `<standards map>`, som er
 * «2000» eller «2017» for ISOM og «Spr2019» for sprintnormen.
 */
function kartnormFelt(standarder: Element | null | undefined): { kartnorm?: EventData['kartnorm'] } {
  const verdi = standarder?.getAttribute('map')
  if (!verdi) return {}
  return { kartnorm: /spr/i.test(verdi) ? 'issprom' : 'isom' }
}

/**
 * Egne størrelser på påtrykket, når fila har slått av IOF-standardstørrelsene.
 * Purple Pen skriver bare forholdene som ikke er 1.
 */
function størrelserFelt(
  utseende: Element | null | undefined,
): { symbolforhold?: EventData['symbolforhold'] } {
  const forhold = (navn: string) => {
    const v = Number(utseende?.getAttribute(navn))
    return v > 0 && Number.isFinite(v) ? v : 1
  }
  const ring = forhold('control-circle-size-ratio')
  const strek = forhold('line-width-ratio')
  const nummer = forhold('number-size-ratio')
  return ring === 1 && strek === 1 && nummer === 1 ? {} : { symbolforhold: { ring, strek, nummer } }
}

/** Purple Pens navn på hvordan symbolene måles opp, oversatt til appens. */
const SYMBOLSTØRRELSE: Record<string, NonNullable<EventData['symbolstørrelse']>> = {
  None: 'utskrift',
  RelativeToMap: 'kart',
  RelativeTo15000: 'forstørret',
}

function symbolstørrelseFelt(
  utseende: Element | null | undefined,
): { symbolstørrelse?: EventData['symbolstørrelse'] } {
  const verdi = SYMBOLSTØRRELSE[utseende?.getAttribute('scale-sizes') ?? '']
  return verdi ? { symbolstørrelse: verdi } : {}
}

/** Feltet `utskrift`, eller ingenting når fila ikke sier noe om utskriften. */
function utskriftFelt(utskrift: Utskrift | undefined): { utskrift?: Utskrift } {
  return utskrift ? { utskrift } : {}
}

/**
 * Utskriftsoppsettet: utsnittet og arket fra `<print-area>`, målestokken fra
 * `print-scale` på elementet ved siden av.
 *
 * Arket står i hundredels tommer, og alltid som stående; `page-landscape` sier
 * om det skal snus. Et utsnitt Purple Pen har regnet ut selv (`automatic`) er
 * hele kartet på et tenkt ark, ikke noe løypeleggeren har valgt, og leses ikke.
 */
function parseUtskrift(forelder: Element, valg: Element | null): Utskrift | undefined {
  const ut: Utskrift = {}
  const målestokk = Number(valg?.getAttribute('print-scale'))
  if (målestokk > 0) ut.målestokk = målestokk

  const område = [...forelder.children].find(
    (c) => c.tagName === 'print-area' && !c.hasAttribute('part'),
  )
  if (område) Object.assign(ut, parsePrintAreaElement(område))
  return ut.målestokk || ut.område || ut.ark ? ut : undefined
}

function parsePrintAreaElement(område: Element): Pick<Utskrift, 'område' | 'ark' | 'layoutFlytt'> {
  const ut: Pick<Utskrift, 'område' | 'ark' | 'layoutFlytt'> = {}
  if (område.getAttribute('automatic') === 'true') return ut
  const tall = (navn: string) => Number(område.getAttribute(navn))
  const fx = område.getAttribute('layout-offset-x')
  const fy = område.getAttribute('layout-offset-y')
  if (fx !== null && fy !== null && Number.isFinite(Number(fx)) && Number.isFinite(Number(fy))) {
    if (Number(fx) !== 0 || Number(fy) !== 0) ut.layoutFlytt = { x: Number(fx), y: Number(fy) }
  }
  const [venstre, høyre, topp, bunn] = ['left', 'right', 'top', 'bottom'].map(tall)
  if ([venstre, høyre, topp, bunn].every(Number.isFinite) && høyre! > venstre! && topp! > bunn!) {
    ut.område = { minX: venstre!, minY: bunn!, maxX: høyre!, maxY: topp! }
  }
  const kort = (tall('page-width') / 100) * 25.4
  const lang = (tall('page-height') / 100) * 25.4
  if (kort > 0 && lang > 0) {
    const liggende = område.getAttribute('page-landscape') === 'true'
    ut.ark = liggende
      ? { bredde: Math.max(kort, lang), høyde: Math.min(kort, lang) }
      : { bredde: Math.min(kort, lang), høyde: Math.max(kort, lang) }
  }
  return ut
}

function parseDelUtskrifter(courseEl: Element): Record<number, Utskrift> | undefined {
  const ut: Record<number, Utskrift> = {}
  for (const el of barnAv(courseEl, 'print-area')) {
    const partAttr = el.getAttribute('part')
    if (partAttr === null) continue
    const del = Number(partAttr)
    if (!Number.isInteger(del) || del < 0) continue
    const lest = parsePrintAreaElement(el)
    if (lest.område || lest.ark) ut[del] = lest
  }
  return Object.keys(ut).length > 0 ? ut : undefined
}

function parseDelValg(courseEl: Element): Record<number, { visMål?: boolean }> | undefined {
  const ut: Record<number, { visMål?: boolean }> = {}
  for (const el of barnAv(courseEl, 'part-options')) {
    const partAttr = el.getAttribute('part')
    if (partAttr === null) continue
    const del = Number(partAttr)
    if (!Number.isInteger(del) || del < 0) continue
    const showFinish = el.getAttribute('show-finish')
    if (showFinish === 'true' || showFinish === 'false') {
      ut[del] = { visMål: showFinish === 'true' }
    }
  }
  return Object.keys(ut).length > 0 ? ut : undefined
}

/**
 * Løypelengde i meter. mm på kartet × målestokk / 1000.
 *
 * Med strekkene måles lengden langs linja slik den er tegnet, altså om
 * knekkene. Med `strekkmål` for løypa måles den slik løypa er satt til å måles,
 * som kan være langs korteste lovlige vei — det er den lengden som skal vises.
 */
export function courseLength(
  controlIds: string[],
  byId: Map<string, Control>,
  mapScale: number,
  legs: Leg[] | ReadonlyMap<string, Leg> | Strekkmål,
): number {
  let mål: Strekkmål
  if (typeof legs === 'function') mål = legs
  else {
    const bøyde =
      legs instanceof Map
        ? (legs as ReadonlyMap<string, Leg>)
        : new Map((legs as Leg[]).map((leg) => [legNøkkel(leg.fromId, leg.toId), leg]))
    mål = (a, b) => strekklengdeMm(a, b, bøyde.get(legNøkkel(a.id, b.id)))
  }
  let mm = 0
  for (let i = 1; i < controlIds.length; i++) {
    const a = byId.get(controlIds[i - 1])
    const b = byId.get(controlIds[i])
    if (!a || !b) continue
    mm += mål(a, b)
  }
  return Math.round((mm * mapScale) / 1000)
}

/** Resultatet av å skrive rettelsene inn i en løypefil. */
export interface SkrevetLøypefil {
  /** Fila, klar til å lastes ned og åpnes i Purple Pen. */
  text: string
  /**
   * Det som ikke ble skrevet, i klartekst. Står lista tom, er alt med.
   * Ellers må løypeleggeren vite hva som fortsatt bare finnes i appen.
   */
  merknader: string[]
  /**
   * Løypa slik den faktisk står i fila som ble skrevet.
   *
   * Leses ut av kontrollen, som uansett må lese fila tilbake for å slå fast at
   * den ble som ventet. Gis videre framfor å kastes, slik at den som lagrer
   * versjonen slipper å bygge sin egen utgave av hva fila nå inneholder — se
   * lib/tilbakeskriving.ts.
   */
  event: EventData
}

/**
 * Skriver feltrettelsene inn i den originale Purple Pen-fila.
 *
 * Fila bygges ikke opp på nytt av det vi klarte å tolke — originalen leses inn i
 * en DOM, de koordinatene, kodene og kolonnene som er rettet blir satt, og alt
 * annet passerer urørt. Det er en vesentlig forskjell: en løypefil er full av
 * ting appen ikke bryr seg om, men løypeleggeren har brukt kvelder på — hull i
 * postringene, trykkflater, fonter, plasseringen av hvert postnummer. Å bygge
 * fila på nytt ville stilt fila tilbake til noe enklere enn den var.
 *
 * Beskrivelsene går gjennom `til2004()`, siden Purple Pen nummererer symbolene
 * etter 2004-normen. Kolonner som ikke kan uttrykkes der, står som de står, og
 * meldes i `merknader`.
 */
export function skrivPpen(
  xmlText: string,
  endringer: Postendring[],
): SkrevetLøypefil {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml')

  const parseError = doc.querySelector('parsererror')
  if (parseError) {
    throw new Error(`Ugyldig XML i løypefila: ${parseError.textContent?.trim()}`)
  }
  if (!doc.querySelector('course-scribe-event')) {
    throw new Error('Fila ser ikke ut til å være en Purple Pen-løypefil (.ppen).')
  }

  const før = parsePpenDoc(doc)
  const poster = new Map(
    [...doc.querySelectorAll('control')].map(
      (el) => [el.getAttribute('id') ?? '', el] as const,
    ),
  )
  const kodeTilId = new Map<string, Set<string>>()
  const kodePerId = new Map<string, string>()
  for (const [id, el] of poster) {
    const k = el.querySelector('code')?.textContent?.trim()
    if (k) {
      kodePerId.set(id, k)
      let sett = kodeTilId.get(k)
      if (!sett) {
        sett = new Set()
        kodeTilId.set(k, sett)
      }
      sett.add(id)
    }
  }
  const endringIder = new Set(endringer.map((e) => e.controlId))
  const merknader: string[] = []
  const urørt = new Map<string, DescriptionBox[]>()
  const skrevne: Postendring[] = []

  for (const endring of endringer) {
    const control = poster.get(endring.controlId)
    if (!control) {
      merknader.push(
        `Fant ingen post med id ${endring.controlId} i løypefila. ` +
          'Rettelsen på den er ikke skrevet inn.',
      )
      continue
    }
    skrevne.push(endring)

    if (endring.posisjon) settPosisjon(control, endring.posisjon)
    if (endring.kode !== undefined) {
      let opptattAv: string | undefined
      const kandidater = kodeTilId.get(endring.kode)
      if (kandidater) {
        for (const id of kandidater) {
          if (id !== endring.controlId) {
            opptattAv = id
            break
          }
        }
      }
      if (opptattAv && !endringIder.has(opptattAv)) {
        const gammelKode = kodePerId.get(endring.controlId)
        merknader.push(
          `Koden ${endring.kode} er alt i bruk i løypefila. Skal de to postene ` +
            (gammelKode
              ? `bytte, sett koden på den andre til ${gammelKode} i samme slengen. `
              : 'bytte, gi den andre en ny kode i samme slengen. ') +
            'Ellers står fila med to poster med samme kode.',
        )
      }
      const forrigeKode = kodePerId.get(endring.controlId)
      if (forrigeKode) kodeTilId.get(forrigeKode)?.delete(endring.controlId)
      if (endring.kode) {
        kodePerId.set(endring.controlId, endring.kode)
        let sett = kodeTilId.get(endring.kode)
        if (!sett) {
          sett = new Set()
          kodeTilId.set(endring.kode, sett)
        }
        sett.add(endring.controlId)
      } else {
        kodePerId.delete(endring.controlId)
      }
      settKode(control, endring.kode)
    }
    if (endring.beskrivelse) {
      const navn =
        control.querySelector('code')?.textContent?.trim() || endring.controlId
      const stående = settBeskrivelse(control, endring.beskrivelse)
      if (stående.length > 0) urørt.set(endring.controlId, stående)
      for (const box of stående) {
        merknader.push(
          `Post ${navn}, kolonne ${box} (${KOLONNE_NAVN[box].toLowerCase()}): ` +
            'symbolet finnes ikke i nummereringen Purple Pen bruker, så ' +
            'kolonnen står som før i fila.',
        )
      }
    }
  }

  const text = serialiser(doc, xmlText)
  const event = kontroller(før, text, skrevne, urørt)
  return { text, merknader, event }
}

function kontroller(
  før: EventData,
  skrevet: string,
  endringer: Postendring[],
  urørt: Map<string, DescriptionBox[]>,
): EventData {
  const etter = parsePpen(skrevet)
  const avvik: string[] = []

  // Alt her regnes i filas eget id-rom: det er der `Postendring` lever, og der
  // avvikene skal leses av den som eventuelt må rette dem for hånd.
  const førPerId = new Map(før.controls.map((c) => [filId(c.id), c]))
  const etterPerId = new Map(etter.controls.map((c) => [filId(c.id), c]))
  const endretPerId = new Map(endringer.map((e) => [e.controlId, e]))

  if (før.controls.length !== etter.controls.length) {
    avvik.push(
      `antall poster gikk fra ${før.controls.length} til ${etter.controls.length}`,
    )
  }

  for (const [id, gammel] of førPerId) {
    const ny = etterPerId.get(id)
    if (!ny) {
      avvik.push(`post ${id} ble borte`)
      continue
    }
    const endring = endretPerId.get(id)

    const ventet = endring?.posisjon ?? gammel
    if (Math.abs(ny.x - ventet.x) > 1e-4 || Math.abs(ny.y - ventet.y) > 1e-4) {
      avvik.push(`post ${id} havnet i ${ny.x},${ny.y} og ikke i ${ventet.x},${ventet.y}`)
    }

    const ventetKode = endring?.kode ?? gammel.code
    if (ny.code !== ventetKode) {
      avvik.push(`post ${id} fikk kode ${ny.code} og ikke ${ventetKode}`)
    }

    const stående = new Set<string>(urørt.get(id) ?? [])
    const ventetRad = new Map(
      (endring?.beskrivelse ?? gammel.descriptions)
        .filter(bærerNoe)
        .filter((e) => !stående.has(e.box))
        .map((e) => [e.box as string, e]),
    )
    // Kolonner som ikke kunne skrives, skal stå med det fila hadde før.
    for (const e of gammel.descriptions) {
      if (stående.has(e.box) && bærerNoe(e)) ventetRad.set(e.box, e)
    }

    for (const [box, e] of ventetRad) {
      const fikk = ny.descriptions.find((d) => d.box === box)
      if (!fikk || fikk.ref !== e.ref || (fikk.text ?? '') !== (e.text ?? '')) {
        avvik.push(
          `post ${id}, kolonne ${box}: fikk ${vis(fikk)} og ikke ${vis(e)}`,
        )
      }
    }
    for (const d of ny.descriptions) {
      if (!ventetRad.has(d.box)) {
        avvik.push(`post ${id} fikk en kolonne ${d.box} som ikke skulle stå der`)
      }
    }
  }

  // Løypene skal ikke ha flyttet seg av at en post ble rettet.
  if (før.courses.length !== etter.courses.length) {
    avvik.push(
      `antall løyper gikk fra ${før.courses.length} til ${etter.courses.length}`,
    )
  }
  for (const [i, gammel] of før.courses.entries()) {
    const ny = etter.courses[i]
    if (!ny) continue
    if (gammel.controlIds.join() !== ny.controlIds.join()) {
      avvik.push(`løypa ${gammel.name} fikk en annen rekkefølge på postene`)
    }
  }
  if ((før.legs?.length ?? 0) !== (etter.legs?.length ?? 0)) {
    avvik.push('antall strekk med knekk eller merking endret seg')
  }

  if (avvik.length > 0) {
    throw new Error(
      'Løypefila ble ikke som ventet, og er derfor ikke skrevet: ' +
        `${avvik.join('; ')}.`,
    )
  }

  return etter
}

/** En kolonne som verken har symbol eller tekst, sier ingenting. */
function bærerNoe(entry: DescriptionEntry): boolean {
  return Boolean(entry.ref || entry.text)
}

function vis(entry: DescriptionEntry | undefined): string {
  if (!entry) return 'ingenting'
  return entry.ref || `«${entry.text}»`
}

function settPosisjon(control: Element, p: Punkt): void {
  const loc =
    control.querySelector('location') ??
    settInn(control, lagElement(control, 'location'), null)
  loc.setAttribute('x', mm(p.x))
  loc.setAttribute('y', mm(p.y))
}

function settKode(control: Element, kode: string): void {
  const eksisterende = control.querySelector('code')
  if (eksisterende) {
    eksisterende.textContent = kode
    return
  }
  const el = lagElement(control, 'code')
  el.textContent = kode
  // Purple Pen skriver koden før plasseringen.
  settInn(control, el, control.querySelector('location'))
}

/**
 * Setter beskrivelsesraden. Returnerer kolonnene som ikke kunne skrives, og som
 * derfor står med det løypeleggeren opprinnelig satte.
 */
function settBeskrivelse(
  control: Element,
  rad: DescriptionEntry[],
): DescriptionBox[] {
  // Kolonner uten både symbol og tekst sier ingenting, og skrives som fravær.
  const { entries, urørt } = til2004(rad.filter(bærerNoe))

  const iFila = new Map<string, Element>()
  for (const d of control.querySelectorAll('description')) {
    const box = d.getAttribute('box')
    if (box && !iFila.has(box)) iFila.set(box, d)
  }
  const ønsket = new Map(entries.map((e) => [e.box as string, e]))
  const står = new Set<string>(urørt)

  for (const [box, el] of iFila) {
    if (står.has(box)) continue
    const verdi = ønsket.get(box)
    if (verdi) skrivDescription(el, verdi)
    else fjern(el)
  }

  for (const [box, verdi] of ønsket) {
    if (iFila.has(box)) continue
    const el = lagElement(control, 'description')
    el.setAttribute('box', box)
    skrivDescription(el, verdi)
    settInn(control, el, etterKolonne(control, box))
  }

  return urørt
}

function skrivDescription(el: Element, entry: DescriptionEntry): void {
  if (entry.ref) el.setAttribute('iof-2004-ref', entry.ref)
  else el.removeAttribute('iof-2004-ref')

  if (entry.text) el.setAttribute('text', entry.text)
  else el.removeAttribute('text')
}

/** Kolonnene i den rekkefølgen Purple Pen skriver dem; radsymbolet sist. */
const KOLONNE_REKKEFØLGE = ['C', 'D', 'E', 'F', 'G', 'H', 'all']

/**
 * Elementet en ny kolonne skal stå foran, slik at kolonnene blir liggende i
 * rekkefølge i fila. Er det ingen kolonne som skal komme etter, står den sist.
 */
function etterKolonne(control: Element, box: string): Element | null {
  const plass = KOLONNE_REKKEFØLGE.indexOf(box)
  for (const d of control.querySelectorAll('description')) {
    const annen = KOLONNE_REKKEFØLGE.indexOf(d.getAttribute('box') ?? '')
    if (annen > plass) return d
  }
  return null
}

function lagElement(søsken: Element, navn: string): Element {
  return (søsken.ownerDocument as Document).createElement(navn)
}

/**
 * Setter inn et element med samme innrykk som naboene, og innenfor radskiftet
 * som står inn mot sluttmerket. Uten dette havner nye kolonner utenfor
 * innrykket i en ellers ryddig fil, og løypeleggeren ser en fil som er rotet
 * med i, ikke en som er rettet.
 */
function settInn(forelder: Element, ny: Element, før: Element | null): Element {
  const doc = forelder.ownerDocument as Document

  if (før) {
    const innrykk = innrykket(før)
    forelder.insertBefore(ny, før)
    if (innrykk) forelder.insertBefore(doc.createTextNode(innrykk), før)
    return ny
  }

  // Sist blant elementene, men foran radskiftet som avslutter forelderen.
  const siste = forelder.lastElementChild
  const ref = siste ? siste.nextSibling : halenPå(forelder)
  const innrykk = (siste && innrykket(siste)) || innrykketUnder(forelder)

  // Et element som var tomt, får sluttmerket sitt på egen linje — ellers blir
  // det stående klistret til det siste barnet.
  const varTomt = forelder.childNodes.length === 0
  if (innrykk) forelder.insertBefore(doc.createTextNode(innrykk), ref)
  forelder.insertBefore(ny, ref)
  if (varTomt && innrykk) {
    forelder.appendChild(doc.createTextNode(innrykket(forelder) ?? '\n'))
  }
  return ny
}

/** Mellomrommene rett foran en node, når de bare er innrykk. */
function innrykket(el: Node | null): string | null {
  return tomTekst(el?.previousSibling ?? null)
}

/** Radskiftet inn mot sluttmerket, som nye elementer skal stå foran. */
function halenPå(forelder: Element): Node | null {
  return tomTekst(forelder.lastChild) === null ? null : forelder.lastChild
}

/** Innrykk for et barn av dette elementet, utledet av elementets eget. */
function innrykketUnder(forelder: Element): string {
  const eget = innrykket(forelder)
  return eget ? `${eget}  ` : '\n  '
}

function tomTekst(node: Node | null): string | null {
  if (!node || node.nodeType !== 3) return null
  const tekst = node.textContent ?? ''
  return tekst.trim() === '' ? tekst : null
}

/** Fjerner et element, og innrykket foran det, så det ikke blir en tom linje. */
function fjern(el: Element): void {
  const før = el.previousSibling
  el.remove()
  if (tomTekst(før) !== null) før?.parentNode?.removeChild(før)
}

/**
 * Koordinat i millimeter på kartet, med den oppløsningen Purple Pen selv
 * skriver. Seks desimaler er langt forbi det som betyr noe — en tusendels
 * millimeter på kartet er en centimeter i terrenget i 1:10 000 — men holder
 * tallene fri for avrundingsstøy når løypeleggeren sammenligner filene.
 */
function mm(n: number): string {
  return String(Math.round(n * 1e6) / 1e6)
}

/**
 * Tilbake til tekst, så nær originalen som XML-en tillater.
 *
 * XML-parsere gjør om radskift til `\n` etter normen, og erklæringen først i
 * fila er ikke en del av dokumenttreet. Begge settes tilbake her: fila skal
 * være til å kjenne igjen for den som åpner den, og til å sammenligne for den
 * som har den gamle liggende ved siden av.
 */
function serialiser(doc: Document, original: string): string {
  const erklæring = /^<\?xml[^?]*\?>\s*/.exec(original)?.[0] ?? ''
  // Nettleserne skriver erklæringen selv når dokumentet hadde en; jsdom gjør
  // det ikke. Den tas bort uansett og settes tilbake slik den sto i fila —
  // to erklæringer etter hverandre er ikke lenger XML.
  const kropp = new XMLSerializer()
    .serializeToString(doc)
    .replace(/^<\?xml[^?]*\?>\s*/, '')
  let ut = erklæring + kropp

  if (original.includes(' />')) ut = medLuftFørSluttstrek(ut)
  if (/\r?\n$/.test(original)) ut += '\n'
  // Erklæringen er hentet fra originalen og har alt sitt eget radskift, så de
  // som alt er CRLF må stå — ellers får første linje `\r\r\n`.
  if (original.includes('\r\n')) ut = ut.replace(/\r?\n/g, '\r\n')
  return ut
}

/**
 * Setter tilbake mellomrommet Purple Pen har foran sluttstreken i tomme merker:
 * `<location x="1" y="2" />`, ikke `<location x="1" y="2"/>`.
 *
 * For en XML-leser er de to like. For løypeleggeren er de ikke det: uten dette
 * ser hver linje i fila endret ut når hun holder den nye opp mot den gamle, og
 * da er den ene linja som faktisk er rettet, umulig å finne.
 *
 * Mellomrommet settes bare inn der en tagg virkelig slutter — ikke der tegnene
 * `/>` tilfeldigvis står i en tekst eller inne i en attributtverdi.
 */
function medLuftFørSluttstrek(xml: string): string {
  const deler: string[] = []
  let fra = 0
  let iTagg = false
  let hermetegn: string | null = null

  for (let i = 0; i < xml.length; i++) {
    const tegn = xml[i]

    if (hermetegn) {
      if (tegn === hermetegn) hermetegn = null
    } else if (iTagg && (tegn === '"' || tegn === "'")) {
      hermetegn = tegn
    } else if (!iTagg && tegn === '<') {
      iTagg = true
    } else if (iTagg && tegn === '>') {
      iTagg = false
      if (xml[i - 1] === '/' && !/\s/.test(xml[i - 2] ?? '')) {
        deler.push(xml.slice(fra, i - 1), ' /')
        fra = i
      }
    }
  }

  if (fra === 0) return xml
  deler.push(xml.slice(fra))
  return deler.join('')
}

/**
 * Skriver et helt løypeoppsett inn i en Purple Pen-fil: postene, løypene og
 * rekkefølgen i dem, slik løypeleggeren har satt dem opp i appen.
 *
 * `skrivPpen` retter poster som alt står i fila. Denne gjør resten — poster og
 * løyper som kommer til og faller bort, og løyper som får en annen rekkefølge.
 * Prinsippet er det samme: fila leses inn i en DOM og endres der, og alt appen
 * ikke forstår passerer urørt. En post som ikke er rørt, får ikke en eneste
 * attributt skrevet om.
 *
 * Elementene som lages, er de Purple Pen selv skriver (`EventDB.cs` i
 * programmets kildekode): `<control>` med kode, plassering og beskrivelse,
 * `<course>` med navn, undertittel og `<first>`, og `<course-control>` lenket
 * sammen med `<next>`. Id-ene i `mål` er filas egne, med appens prefiks — nye
 * poster og løyper har alt fått sin, se lib/loypelegging.ts.
 *
 * Leddene i en løype som beholder plassen sin, beholdes som elementer: de bærer
 * plasseringen av postnummeret, som løypeleggeren kan ha flyttet for hånd i
 * Purple Pen. Løyper med gafling røres ikke i rekkefølgen — appen leser bare
 * den ene greina, og ville skrevet de andre bort.
 */
export function skrivLøyperPpen(xmlText: string, ønsket: EventData): SkrevetLøypefil {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml')
  const parseError = doc.querySelector('parsererror')
  if (parseError) {
    throw new Error(`Ugyldig XML i løypefila: ${parseError.textContent?.trim()}`)
  }
  const rot = doc.querySelector('course-scribe-event')
  if (!rot) {
    throw new Error('Fila ser ikke ut til å være en Purple Pen-løypefil (.ppen).')
  }
  const før = parsePpenDoc(doc)
  const mål = ryddVeivalg(enLinjePerTekst(ønsket, barnAv(rot, 'special-object')))
  const førPost = new Map(før.controls.map((c) => [filId(c.id), c]))
  const merknader: string[] = []
  const urørt = new Map<string, DescriptionBox[]>()

  // --- Målestokk ---
  if (mål.mapScale > 0 && mål.mapScale !== før.mapScale) {
    doc.querySelector('event > map')?.setAttribute('scale', String(mål.mapScale))
  }
  if (mål.printScale && mål.printScale !== før.printScale) {
    for (const el of doc.querySelectorAll('[print-scale]')) {
      el.setAttribute('print-scale', String(mål.printScale))
    }
  }

  // --- Poster ---
  const postEl = new Map(
    barnAv(rot, 'control').map((el) => [el.getAttribute('id') ?? '', el] as const),
  )
  const ønskedePoster = new Set(mål.controls.map((c) => filId(c.id)))

  for (const control of mål.controls) {
    const id = filId(control.id)
    let el = postEl.get(id)
    const gammel = førPost.get(id)

    if (!el) {
      el = nyttBarn(rot, 'control', ['control', 'event'])
      el.setAttribute('id', id)
      el.setAttribute('kind', control.kind)
      postEl.set(id, el)
    } else if (gammel && gammel.kind !== control.kind) {
      el.setAttribute('kind', control.kind)
    }
    // Kryssingspunktet og kartutdeling har en retning.
    if (
      (control.kind === 'crossing-point' ||
        (control.kind === 'map-issue' && control.orientation !== undefined)) &&
      (!gammel || (gammel.orientation ?? 0) !== (control.orientation ?? 0))
    ) {
      el.setAttribute('orientation', tallTekst(control.orientation ?? 0))
    }
    if (
      control.kind === 'map-issue' &&
      (!gammel || (gammel.kartutdelingPlass ?? 'start') !== (control.kartutdelingPlass ?? 'start'))
    ) {
      el.setAttribute(
        'map-issue-location',
        KARTUTDELING_PLASS_PPEN[control.kartutdelingPlass ?? 'start'],
      )
    }

    if (!gammel || gammel.code !== control.code) {
      if (control.code) settKode(el, control.code)
      else {
        const kode = el.querySelector('code')
        if (kode) fjern(kode)
      }
    }
    if (
      !gammel ||
      Math.abs(gammel.x - control.x) > 1e-6 ||
      Math.abs(gammel.y - control.y) > 1e-6
    ) {
      settPosisjon(el, control)
    }
    if (!gammel || !likRad(gammel.descriptions, control.descriptions)) {
      const stående = settBeskrivelse(el, control.descriptions)
      if (stående.length > 0) urørt.set(id, stående)
      for (const box of stående) {
        merknader.push(
          `Post ${control.code ?? id}, kolonne ${box} (${KOLONNE_NAVN[box].toLowerCase()}): ` +
            'symbolet finnes ikke i nummereringen Purple Pen bruker, så ' +
            'kolonnen er ikke skrevet i fila.',
        )
      }
    }
  }

  const fjernedePoster = new Set<string>()
  for (const [id, el] of postEl) {
    if (ønskedePoster.has(id)) continue
    fjernedePoster.add(id)
    fjern(el)
  }
  // Et strekk til en post som ikke finnes, peker ut i lufta.
  for (const leg of barnAv(rot, 'leg')) {
    if (
      fjernedePoster.has(leg.getAttribute('start-control') ?? '') ||
      fjernedePoster.has(leg.getAttribute('end-control') ?? '')
    ) {
      fjern(leg)
    }
  }

  // --- Løyper ---
  const ledd = new Map(
    barnAv(rot, 'course-control').map(
      (el) => [el.getAttribute('id') ?? '', el] as const,
    ),
  )
  let nesteLedd = Math.max(0, ...[...ledd.keys()].map(Number).filter(Number.isFinite))
  const løypeEl = new Map(
    barnAv(rot, 'course')
      .filter((el) => el.hasAttribute('id') && el.querySelector('name'))
      .map((el) => [el.getAttribute('id') ?? '', el] as const),
  )
  const førLøype = new Map(før.courses.map((c) => [c.id, c]))
  const ønskedeLøyper = new Set(mål.courses.map((c) => c.id))

  /** Leddene i løypa slik de står i fila, fra `<first>` og langs `<next>`. */
  const kjede = (løype: Element): Element[] => {
    const ut: Element[] = []
    const sett = new Set<string>()
    let peker = barn(løype, 'first')?.getAttribute('course-control') ?? undefined
    while (peker && !sett.has(peker)) {
      sett.add(peker)
      const el = ledd.get(peker)
      if (!el) break
      ut.push(el)
      peker = barn(el, 'next')?.getAttribute('course-control') ?? undefined
    }
    return ut
  }

  for (const [id, el] of løypeEl) {
    if (ønskedeLøyper.has(id)) continue
    for (const l of alleLedd(el, ledd)) {
      ledd.delete(l.getAttribute('id') ?? '')
      fjern(l)
    }
    fjern(el)
    // Spesialobjekter som bare sto i denne løypa, går med den — slik Purple
    // Pen selv gjør når en løype slettes.
    for (const ref of doc.querySelectorAll(`special-object > courses > course[course="${id}"]`)) {
      const liste = ref.parentElement
      fjern(ref)
      if (liste && liste.children.length === 0 && liste.getAttribute('all') !== 'true') {
        const objekt = liste.parentElement
        if (objekt) fjern(objekt)
      }
    }
  }

  let høyesteOrden = Math.max(
    0,
    ...[...løypeEl.values()].map((el) => Number(el.getAttribute('order')) || 0),
  )
  const utskrift =
    mål.printScale ?? før.printScale ?? (mål.mapScale > 0 ? mål.mapScale : 10000)

  for (const løype of mål.courses) {
    let el = løypeEl.get(løype.id)
    const gammel = førLøype.get(løype.id)

    if (!el) {
      el = nyttBarn(rot, 'course', ['course', 'control', 'event'])
      el.setAttribute('id', løype.id)
      el.setAttribute('kind', løype.art === 'poeng' ? 'score' : 'normal')
      // En løype som har fått plassen sin i utkastet, beholder den; ellers
      // stiller den seg sist.
      el.setAttribute('order', String(løype.orden ?? ++høyesteOrden))
      høyesteOrden = Math.max(høyesteOrden, løype.orden ?? 0)
      nyttBarn(el, 'name', []).textContent = løype.name
      const labels = nyttBarn(el, 'labels', [])
      labels.setAttribute(
        'label-kind',
        NUMMERERINGSSTIL_PPEN[løype.nummereringsstil ?? 'sekvens'],
      )
      if (løype.førstePostnummer && løype.førstePostnummer > 1) {
        labels.setAttribute('first-control-ordinal', String(løype.førstePostnummer))
      }
      const valg = nyttBarn(el, 'options', [])
      valg.setAttribute('print-scale', String(utskrift))
      valg.setAttribute('description-kind', 'symbols')
      if (løype.poengkolonne) valg.setAttribute('score-column', løype.poengkolonne)
      løypeEl.set(løype.id, el)
    } else if (gammel && gammel.name !== løype.name) {
      const navn = barn(el, 'name')
      if (navn) navn.textContent = løype.name
    }
    if ((gammel?.art ?? 'normal') !== (løype.art ?? 'normal')) {
      el.setAttribute('kind', løype.art === 'poeng' ? 'score' : 'normal')
    }
    if (
      (gammel?.nummereringsstil ?? 'sekvens') !== (løype.nummereringsstil ?? 'sekvens') ||
      (gammel?.førstePostnummer ?? 1) !== (løype.førstePostnummer ?? 1)
    ) {
      const labels = barn(el, 'labels') ?? nyttBarn(el, 'labels', ['secondary-title', 'name'])
      labels.setAttribute(
        'label-kind',
        NUMMERERINGSSTIL_PPEN[løype.nummereringsstil ?? 'sekvens'],
      )
      if (løype.førstePostnummer && løype.førstePostnummer > 1) {
        labels.setAttribute('first-control-ordinal', String(løype.førstePostnummer))
      } else {
        labels.removeAttribute('first-control-ordinal')
      }
    }
    if ((gammel?.poengkolonne ?? '') !== (løype.poengkolonne ?? '')) {
      const valg = barn(el, 'options') ?? nyttBarn(el, 'options', [])
      if (!valg.hasAttribute('print-scale')) {
        valg.setAttribute('print-scale', String(utskrift))
      }
      if (løype.poengkolonne) valg.setAttribute('score-column', løype.poengkolonne)
      else valg.removeAttribute('score-column')
    }
    if (Boolean(gammel?.skjulVarianterPåKart) !== Boolean(løype.skjulVarianterPåKart)) {
      const navn = barn(el, 'name')
      if (navn) {
        if (løype.skjulVarianterPåKart) navn.setAttribute('hide-variations-on-map', 'true')
        else navn.removeAttribute('hide-variations-on-map')
      }
    }
    if ((gammel?.maksVarianter ?? 0) !== (løype.maksVarianter ?? 0)) {
      const navn = barn(el, 'name')
      if (navn) {
        if (løype.maksVarianter) navn.setAttribute('layout-max-variations', String(løype.maksVarianter))
        else navn.removeAttribute('layout-max-variations')
      }
    }
    const klyper = klypelinjer(løype)
    if ((gammel ? klypelinjer(gammel) : '') !== klyper) {
      if (klyper) el.setAttribute('layout-clothespins', klyper)
      else el.removeAttribute('layout-clothespins')
    }
    const tsjekkisk = tsjekkisktekst(løype)
    if ((gammel ? tsjekkisktekst(gammel) : '') !== tsjekkisk) {
      if (tsjekkisk) el.setAttribute('layout-czech-relay', tsjekkisk)
      else el.removeAttribute('layout-czech-relay')
    }
    if (gammel?.løypetype !== løype.løypetype) {
      if (løype.løypetype) el.setAttribute('layout-course-type', LØYPETYPE_PPEN[løype.løypetype])
      else el.removeAttribute('layout-course-type')
    }
    if (gammel?.lengdemåling !== løype.lengdemåling) {
      if (løype.lengdemåling) el.setAttribute('layout-length', LENGDE_PPEN[løype.lengdemåling])
      else el.removeAttribute('layout-length')
    }
    const stigning = stigningstekst(løype)
    if ((gammel ? stigningstekst(gammel) : '') !== stigning) {
      if (stigning) el.setAttribute('layout-climb', stigning)
      else el.removeAttribute('layout-climb')
    }
    if (Boolean(gammel?.medKartbytte) !== Boolean(løype.medKartbytte)) {
      if (løype.medKartbytte) el.setAttribute('layout-map-exchanges', 'true')
      else el.removeAttribute('layout-map-exchanges')
    }
    if (gammel && løype.orden && gammel.orden !== løype.orden) {
      el.setAttribute('order', String(løype.orden))
    }

    if ((gammel?.undertittel ?? '') !== (løype.undertittel ?? '')) {
      const undertittel = barn(el, 'secondary-title')
      if (!løype.undertittel) {
        if (undertittel) fjern(undertittel)
      } else if (undertittel) {
        undertittel.textContent = løype.undertittel
      } else {
        const ny = lagElement(el, 'secondary-title')
        ny.textContent = løype.undertittel
        settInn(el, ny, barn(el, 'name')?.nextElementSibling ?? null)
      }
    }

    if ((gammel?.climbM ?? 0) !== (løype.climbM ?? 0)) {
      const valg = barn(el, 'options') ?? nyttBarn(el, 'options', [])
      if (!valg.hasAttribute('print-scale')) {
        valg.setAttribute('print-scale', String(utskrift))
      }
      if (løype.climbM) valg.setAttribute('climb', String(løype.climbM))
      else valg.removeAttribute('climb')
    }

    if ((gammel?.beskrivelsesmodus ?? 'symboler') !== (løype.beskrivelsesmodus ?? 'symboler')) {
      const valg = barn(el, 'options') ?? nyttBarn(el, 'options', [])
      if (!valg.hasAttribute('print-scale')) {
        valg.setAttribute('print-scale', String(utskrift))
      }
      valg.setAttribute(
        'description-kind',
        BESKRIVELSESMODUS_PPEN[løype.beskrivelsesmodus ?? 'symboler'],
      )
    }

    if (!likt(gammel?.tekstlinjer ?? [], løype.tekstlinjer ?? [])) {
      for (const g of barnAv(el, 'text-line')) fjern(g)
      for (const linje of løype.tekstlinjer ?? []) {
        if (!linje.tekst.trim()) continue
        const tl = nyttBarn(el, 'text-line', ['text-line', 'options', 'print-area', 'first', 'secondary-title', 'name'])
        tl.setAttribute('position', TEKSTLINJE_PLASS_PPEN[linje.plass])
        if (linje.postId) tl.setAttribute('control', filId(linje.postId))
        tl.textContent = linje.tekst.trim()
      }
    }

    if (!likt(gammel?.delValg ?? {}, løype.delValg ?? {})) {
      for (const g of barnAv(el, 'part-options')) fjern(g)
      const oppføringer = Object.entries(løype.delValg ?? {})
        .map(([k, v]) => [Number(k), v] as const)
        .filter(([del, v]) => Number.isInteger(del) && del >= 0 && v.visMål !== undefined)
        .sort((a, b) => a[0] - b[0])
      for (const [del, valg] of oppføringer) {
        const po = nyttBarn(el, 'part-options', ['part-options', 'options', 'print-area', 'first', 'secondary-title', 'name'])
        po.setAttribute('part', String(del))
        po.setAttribute('show-finish', String(Boolean(valg.visMål)))
      }
    }

    if (!likt(gammel?.stafett, løype.stafett)) {
      for (const g of [...barnAv(el, 'relay'), ...barnAv(el, 'relay-branch')]) fjern(g)
      if (løype.stafett && (løype.stafett.lag > 0 || løype.stafett.etapper > 1)) {
        const relay = nyttBarn(el, 'relay', ['options', 'print-area', 'first', 'secondary-title', 'name'])
        relay.setAttribute('first-team', String(løype.stafett.førsteLag || 1))
        relay.setAttribute('teams', String(løype.stafett.lag))
        relay.setAttribute('legs', String(løype.stafett.etapper))
        for (const [bokstav, etappe] of Object.entries(løype.stafett.etappeGreiner ?? {}).sort(
          ([a], [b]) => a.localeCompare(b),
        )) {
          const rb = nyttBarn(el, 'relay-branch', ['relay-branch', 'relay', 'options'])
          rb.setAttribute('branch', bokstav)
          rb.setAttribute('leg', String(etappe))
        }
      }
    }

    // Løype med gafling eller sommerfugl: skriv hele `<course-control>`-grafen
    // når den er ny eller endret.
    const harØnsketGraf = Boolean(løype.ledd?.length && løype.førsteLedd)
    const grafEndret =
      !likt(gammel?.ledd ?? null, løype.ledd ?? null) ||
      (gammel?.førsteLedd ?? null) !== (løype.førsteLedd ?? null)
    if (harØnsketGraf && (grafEndret || !gammel)) {
      for (const g of alleLedd(el, ledd)) {
        ledd.delete(g.getAttribute('id') ?? '')
        fjern(g)
      }
      // Leddene beholder id-en sin når den er ledig i fila. De som må få en ny,
      // får den over alle som er i bruk, også id-ene de andre leddene i løypa
      // beholder: ellers kunne to ledd få den samme.
      const idKart = new Map<string, string>()
      const beholder = (id: string) => /^\d+$/.test(id) && !ledd.has(id)
      for (const node of løype.ledd!) {
        if (!beholder(node.id)) continue
        idKart.set(node.id, node.id)
        nesteLedd = Math.max(nesteLedd, Number(node.id))
      }
      for (const node of løype.ledd!) {
        if (!idKart.has(node.id)) idKart.set(node.id, String(++nesteLedd))
      }
      for (const node of løype.ledd!) {
        const nyId = idKart.get(node.id)!
        const l = nyttBarn(rot, 'course-control', ['course-control', 'course', 'control', 'event'])
        l.setAttribute('id', nyId)
        l.setAttribute('control', filId(node.postId))
        if (node.gafling) {
          l.setAttribute('variation', node.gafling.type === 'sløyfe' ? 'loop' : 'fork')
          l.setAttribute('variation-end', idKart.get(node.gafling.sluttLedd) ?? node.gafling.sluttLedd)
        }
        skrivBytte(l, node.kartbytte ? node : undefined)
        const nodePoeng = node.poeng ?? løype.poeng?.[node.postId]
        if (nodePoeng && nodePoeng > 0) l.setAttribute('points', String(nodePoeng))
        if (node.neste) {
          const nextEl = lagElement(l, 'next')
          nextEl.setAttribute('course-control', idKart.get(node.neste) ?? node.neste)
          settInn(l, nextEl, null)
        }
        if (node.gafling) {
          for (const gId of node.gafling.greiner) {
            const vEl = lagElement(l, 'variation')
            vEl.setAttribute('course-control', idKart.get(gId) ?? gId)
            settInn(l, vEl, null)
          }
        }
        const plass = løype.nummerplass?.[node.postId]
        if (plass) {
          const nl = lagElement(l, 'number-location')
          nl.setAttribute('x', mm(plass.x))
          nl.setAttribute('y', mm(plass.y))
          settInn(l, nl, null)
        }
        const klipp = løype.ringklipp?.[node.postId]
        if (klipp?.length) settInn(l, løypeklippElement(l, klipp), null)
        ledd.set(nyId, l)
      }
      const førsteId = idKart.get(løype.førsteLedd!) ?? løype.førsteLedd!
      const første = barn(el, 'first')
      if (første) første.setAttribute('course-control', førsteId)
      else {
        const ny = lagElement(el, 'first')
        ny.setAttribute('course-control', førsteId)
        settInn(el, ny, barn(el, 'print-area') ?? barn(el, 'options'))
      }
      continue
    }

    const ønsket = løype.controlIds.map(filId)
    const nå = kjede(el)
    const fjernetGraf = Boolean(gammel?.ledd?.length) && !harØnsketGraf
    if (!fjernetGraf && nå.map((l) => l.getAttribute('control')).join() === ønsket.join()) continue

    if (!fjernetGraf && alleLedd(el, ledd).some((l) => l.hasAttribute('variation'))) {
      throw new Error(
        `Løypa «${løype.name}» har gafling, og rekkefølgen i den kan ikke ` +
          'endres her uten at greinene går tapt. Gjør endringen i Purple Pen.',
      )
    }
    const ledige = new Map<string, Element[]>()
    if (fjernetGraf) {
      for (const g of alleLedd(el, ledd)) {
        ledd.delete(g.getAttribute('id') ?? '')
        fjern(g)
      }
    } else {
      // Ledd som fortsatt er med, brukes om igjen, i den rekkefølgen de sto.
      for (const l of nå) {
        const post = l.getAttribute('control') ?? ''
        ledige.set(post, [...(ledige.get(post) ?? []), l])
      }
    }
    const nye = ønsket.map((post) => {
      const gjenbruk = ledige.get(post)?.shift()
      if (gjenbruk) return gjenbruk
      const l = nyttBarn(rot, 'course-control', ['course-control', 'course', 'control', 'event'])
      const id = String(++nesteLedd)
      l.setAttribute('id', id)
      l.setAttribute('control', post)
      ledd.set(id, l)
      return l
    })
    for (const rest of ledige.values()) {
      for (const l of rest) {
        ledd.delete(l.getAttribute('id') ?? '')
        fjern(l)
      }
    }
    nye.forEach((l, i) => {
      const neste = nye[i + 1]
      const peker = barn(l, 'next')
      if (!neste) {
        if (peker) fjern(peker)
        return
      }
      const nesteId = neste.getAttribute('id') ?? ''
      if (peker) peker.setAttribute('course-control', nesteId)
      else {
        const ny = lagElement(l, 'next')
        ny.setAttribute('course-control', nesteId)
        // Purple Pen skriver pekeren først i leddet.
        settInn(l, ny, l.firstElementChild)
      }
    })

    const første = barn(el, 'first')
    if (nye.length === 0) {
      if (første) fjern(første)
    } else {
      const id = nye[0].getAttribute('id') ?? ''
      if (første) første.setAttribute('course-control', id)
      else {
        const ny = lagElement(el, 'first')
        ny.setAttribute('course-control', id)
        settInn(el, ny, barn(el, 'print-area') ?? barn(el, 'options'))
      }
    }
  }

  // Postnumre flyttet for hånd: <number-location> i leddet, som avstanden fra
  // postens senter. Et ledd uten den får nummeret der Purple Pen finner plass.
  for (const løype of mål.courses) {
    const gammel = førLøype.get(løype.id)
    // Tas en gafling bort, er leddene nye, og numrene må skrives på dem igjen.
    const mistetGraf = Boolean(gammel?.ledd?.length) && !løype.ledd?.length
    if (!mistetGraf && likt(gammel?.nummerplass, løype.nummerplass)) continue
    const el = løypeEl.get(løype.id)
    if (!el) continue
    if (løype.ledd?.length) {
      // Oppdater nummerplass på alle ledd i gaflingen, ikke bare hovedkjeden.
      for (const l of alleLedd(el, ledd)) {
        const post = l.getAttribute('control') ?? ''
        const plass = løype.nummerplass?.[`pp:${post}`] ?? løype.nummerplass?.[post]
        const nå = barn(l, 'number-location')
        if (!plass) {
          if (nå) fjern(nå)
          continue
        }
        const n = nå ?? nyttBarn(l, 'number-location', ['variation', 'next'])
        n.setAttribute('x', mm(plass.x))
        n.setAttribute('y', mm(plass.y))
      }
      continue
    }
    kjede(el).forEach((l, i) => {
      const id = løype.controlIds[i]
      const plass = id ? løype.nummerplass?.[id] : undefined
      const nå = barn(l, 'number-location')
      if (!plass) {
        if (nå) fjern(nå)
        return
      }
      const n = nå ?? nyttBarn(l, 'number-location', ['next'])
      n.setAttribute('x', mm(plass.x))
      n.setAttribute('y', mm(plass.y))
    })
  }

  // Ringklipp som bare gjelder løypa: <circle-gaps> i leddet, som posten har dem.
  for (const løype of mål.courses) {
    const gammel = førLøype.get(løype.id)
    // Leddene kan være nye selv om klippene er de samme (en post satt inn igjen).
    if (
      likt(gammel?.ringklipp, løype.ringklipp) &&
      gammel?.controlIds.join() === løype.controlIds.join() &&
      likt(gammel?.ledd, løype.ledd)
    ) {
      continue
    }
    const el = løypeEl.get(løype.id)
    if (!el) continue
    const skriv = (l: Element, klipp: Ringklipp[] | undefined) => {
      const nå = barn(l, 'circle-gaps')
      if (nå) fjern(nå)
      if (klipp?.length) settInn(l, løypeklippElement(l, klipp), null)
    }
    if (løype.ledd?.length) {
      for (const l of alleLedd(el, ledd)) {
        const post = l.getAttribute('control') ?? ''
        skriv(l, løype.ringklipp?.[`pp:${post}`] ?? løype.ringklipp?.[post])
      }
      continue
    }
    kjede(el).forEach((l, i) => {
      const id = løype.controlIds[i]
      skriv(l, id ? løype.ringklipp?.[id] : undefined)
    })
  }

  // Kartbytter på vanlige poster: `map-exchange="true"` og ev. `map-flip="true"`
  // på det enkelte `<course-control>`-leddet.
  for (const løype of mål.courses) {
    // Løyper med gafling skriver kartbytte direkte på leddene sine over.
    if (løype.ledd?.length) continue
    const gammel = førLøype.get(løype.id)
    if (
      gammel &&
      // Var løypa gaflet, er leddene skrevet på nytt, og har ingenting med seg.
      !gammel.ledd?.length &&
      likt(gammel.kartbytter ?? [], løype.kartbytter ?? []) &&
      gammel.controlIds.join() === løype.controlIds.join()
    ) {
      continue
    }
    const el = løypeEl.get(løype.id)
    if (!el) continue
    const perPlass = new Map((løype.kartbytter ?? []).map((k) => [k.plass, k]))
    kjede(el).forEach((l, i) => {
      skrivBytte(l, perPlass.get(i))
    })
  }

  // Poeng på poster i poengløyper (`points="..."` på `<course-control>`).
  for (const løype of mål.courses) {
    if (løype.ledd?.length) continue
    const gammel = førLøype.get(løype.id)
    if (
      gammel &&
      // Var løypa gaflet, er leddene skrevet på nytt, og har ingenting med seg.
      !gammel.ledd?.length &&
      likt(gammel.poeng ?? {}, løype.poeng ?? {}) &&
      gammel.controlIds.join() === løype.controlIds.join()
    ) {
      continue
    }
    const el = løypeEl.get(løype.id)
    if (!el) continue
    kjede(el).forEach((l, i) => {
      const id = løype.controlIds[i]
      const p = id ? løype.poeng?.[id] : undefined
      if (p && p > 0) l.setAttribute('points', String(p))
      else l.removeAttribute('points')
    })
  }

  // Ledd som peker på en post som er borte, og som ingen løype lenger bruker.
  for (const [id, l] of ledd) {
    if (fjernedePoster.has(l.getAttribute('control') ?? '')) {
      ledd.delete(id)
      fjern(l)
    }
  }

  skrivRingklipp(doc, postEl, før, mål)
  skrivStrekk(rot, før, mål)
  skrivVeivalg(rot, mål)
  skrivObjekter(rot, før, mål)
  skrivSymboler(rot, før, mål)
  skrivUtskrifter(rot, før, mål)
  skrivUtseende(rot, før, mål)

  const text = serialiser(doc, xmlText)
  return { text, merknader, event: kontrollerLøyper(text, mål, urørt) }
}

const SYMBOLSTØRRELSE_PPEN: Record<NonNullable<EventData['symbolstørrelse']>, string> = {
  utskrift: 'None',
  kart: 'RelativeToMap',
  forstørret: 'RelativeTo15000',
}

/**
 * Skriver tittelen, kartnorm (`<standards>`) og utseende (`<course-appearance>`)
 * tilbake i fila når de er endret i appen.
 */
function skrivUtseende(rot: Element, før: EventData, mål: EventData): void {
  const event = barn(rot, 'event')
  if (!event) return

  // Navnet på arrangementet, som postbeskrivelsen og $(EventTitle) viser.
  const tittel = mål.title.trim()
  if (tittel && tittel !== før.title) {
    const el = barn(event, 'title') ?? nyttBarn(event, 'title', [])
    el.textContent = tittel
  }

  if (mål.kartnorm && mål.kartnorm !== før.kartnorm) {
    const std = barn(event, 'standards') ?? nyttBarn(event, 'standards', ['map', 'title'])
    std.setAttribute('map', mål.kartnorm === 'issprom' ? 'Spr2019' : '2017')
    if (!std.hasAttribute('description')) std.setAttribute('description', '2018')
  }

  if ((mål.beskrivelsesmodus ?? 'symboler') !== (før.beskrivelsesmodus ?? 'symboler')) {
    const alle = barn(event, 'all-controls') ?? nyttBarn(event, 'all-controls', ['standards', 'map'])
    alle.setAttribute(
      'description-kind',
      BESKRIVELSESMODUS_PPEN[mål.beskrivelsesmodus ?? 'symboler'],
    )
  }

  const endretStørrelse = mål.symbolstørrelse !== før.symbolstørrelse
  const endretBland = mål.blandLilla !== før.blandLilla
  const endretForhold = !likt(mål.symbolforhold, før.symbolforhold)
  if (!endretStørrelse && !endretBland && !endretForhold) return

  const utseende =
    barn(event, 'course-appearance') ??
    nyttBarn(event, 'course-appearance', ['punch-card', 'numbering', 'all-controls', 'standards', 'map'])

  if (endretStørrelse) {
    if (mål.symbolstørrelse) {
      utseende.setAttribute('scale-sizes', SYMBOLSTØRRELSE_PPEN[mål.symbolstørrelse])
    } else {
      utseende.removeAttribute('scale-sizes')
    }
  }
  if (endretBland) {
    if (mål.blandLilla !== undefined) utseende.setAttribute('blend-purple', String(mål.blandLilla))
    else utseende.removeAttribute('blend-purple')
  }
  if (endretForhold) {
    const forhold = mål.symbolforhold
    const sett = (attr: string, v: number | undefined) => {
      if (v && Math.abs(v - 1) > 1e-4) utseende.setAttribute(attr, tallTekst(v))
      else utseende.removeAttribute(attr)
    }
    sett('control-circle-size-ratio', forhold?.ring)
    sett('line-width-ratio', forhold?.strek)
    sett('number-size-ratio', forhold?.nummer)
  }
}

/**
 * Utskriftsoppsettene: `<print-area>` og `print-scale` for hver løype, og for
 * alle postene på `<event>`. Bare det som er endret, røres — et oppsett
 * løypeleggeren har satt i Purple Pen, står ellers som det står.
 */
function skrivUtskrifter(rot: Element, før: EventData, mål: EventData): void {
  const standardSkala = mål.printScale ?? før.printScale ?? (mål.mapScale > 0 ? mål.mapScale : 10000)
  const event = barn(rot, 'event')
  if (event && !likt(før.utskrift, mål.utskrift)) {
    const valg = barn(event, 'all-controls') ?? nyttBarn(event, 'all-controls', ['standards', 'course-appearance'])
    skrivUtskrift(event, valg, mål.utskrift, valg.nextElementSibling, standardSkala)
  }
  const førLøype = new Map(før.courses.map((c) => [c.id, c]))
  const løypeEl = new Map(
    barnAv(rot, 'course').map((el) => [el.getAttribute('id') ?? '', el] as const),
  )
  for (const løype of mål.courses) {
    const el = løypeEl.get(løype.id)
    if (!el) continue
    // `<print-area>` står på `<course>`, også i en løype med gafling.
    const gammel = førLøype.get(løype.id)
    const valg = barn(el, 'options') ?? nyttBarn(el, 'options', ['print-area', 'first', 'secondary-title', 'name'])
    if (!likt(gammel?.utskrift, løype.utskrift)) {
      skrivUtskrift(el, valg, løype.utskrift, valg, standardSkala)
    }
    if (!likt(gammel?.delUtskrift ?? {}, løype.delUtskrift ?? {})) {
      for (const pa of barnAv(el, 'print-area')) {
        if (pa.hasAttribute('part')) fjern(pa)
      }
      const deler = Object.entries(løype.delUtskrift ?? {})
        .map(([k, v]) => [Number(k), v] as const)
        .filter(([del, v]) => Number.isInteger(del) && del >= 0 && v.område)
        .sort((a, b) => a[0] - b[0])
      for (const [del, u] of deler) {
        const ny = lagElement(el, 'print-area')
        settInn(el, ny, valg)
        ny.setAttribute('part', String(del))
        fyllPrintAreaElement(ny, u)
      }
    }
  }
}

/**
 * Ett utskriftsoppsett. Arket står i hundredels tommer og som stående, med
 * `page-landscape` for å snu det — slik Purple Pen skriver det.
 */
function skrivUtskrift(
  forelder: Element,
  valg: Element,
  utskrift: Utskrift | undefined,
  plassFør: Element | null,
  standardSkala: number,
): void {
  if (utskrift?.målestokk) valg.setAttribute('print-scale', String(utskrift.målestokk))
  else if (valg.hasAttribute('print-scale')) valg.setAttribute('print-scale', String(standardSkala))

  const gammel = barnAv(forelder, 'print-area').find((c) => !c.hasAttribute('part')) ?? null
  const område = utskrift?.område
  if (!område) {
    // Uten utsnitt regner Purple Pen ut et selv, slik det gjorde før det ble satt.
    if (gammel && gammel.getAttribute('automatic') !== 'true') fjern(gammel)
    return
  }
  let el = gammel
  if (!el) {
    el = lagElement(forelder, 'print-area')
    settInn(forelder, el, plassFør)
  }
  fyllPrintAreaElement(el, utskrift)
}

function fyllPrintAreaElement(el: Element, utskrift: Utskrift): void {
  const område = utskrift.område!
  el.setAttribute('automatic', 'false')
  el.setAttribute('restrict-to-page-size', 'true')
  el.setAttribute('left', tallTekst(område.minX))
  el.setAttribute('top', tallTekst(område.maxY))
  el.setAttribute('right', tallTekst(område.maxX))
  el.setAttribute('bottom', tallTekst(område.minY))
  const ark = utskrift.ark
  if (ark) {
    const tommer = (mm: number) => String(Math.round((mm / 25.4) * 100))
    el.setAttribute('page-width', tommer(Math.min(ark.bredde, ark.høyde)))
    el.setAttribute('page-height', tommer(Math.max(ark.bredde, ark.høyde)))
    el.setAttribute('page-margins', '0')
    el.setAttribute('page-landscape', String(ark.bredde > ark.høyde))
  }
  const flytt = utskrift.layoutFlytt
  if (flytt && (flytt.x !== 0 || flytt.y !== 0)) {
    el.setAttribute('layout-offset-x', tallTekst(flytt.x))
    el.setAttribute('layout-offset-y', tallTekst(flytt.y))
  } else {
    el.removeAttribute('layout-offset-x')
    el.removeAttribute('layout-offset-y')
  }
}

const likt = (a: unknown, b: unknown) =>
  a === b || JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

function liktObjekt(a: Kartobjekt | undefined, b: Kartobjekt | undefined): boolean {
  if (a === b) return true
  if (!a || !b) return false
  if (a.bilde || b.bilde) {
    if (!a.bilde || !b.bilde) return false
    if (a.bilde.format !== b.bilde.format || a.bilde.data !== b.bilde.data) return false
    return (
      JSON.stringify({ ...a, bilde: undefined }) ===
      JSON.stringify({ ...b, bilde: undefined })
    )
  }
  return JSON.stringify(a) === JSON.stringify(b)
}

/** Tallet slik Purple Pen skriver det: uten mer støy enn nødvendig. */
const tallTekst = (n: number) => String(Math.round(n * 1e4) / 1e4)

/**
 * Klippene i postringene. Skrives i begge formene Purple Pen skriver — bitene
 * for eldre utgaver av programmet, buene for de nye — og for hver
 * utskriftsmålestokk fila bruker, så klippet står der uansett hvilken løype
 * kartet trykkes fra.
 */
function skrivRingklipp(
  doc: Document,
  postEl: Map<string, Element>,
  før: EventData,
  mål: EventData,
): void {
  const gamle = new Map(før.controls.map((c) => [c.id, c.ringklipp ?? []]))
  const målestokker = new Set<number>()
  for (const el of doc.querySelectorAll('[print-scale]')) {
    const m = Number(el.getAttribute('print-scale'))
    if (m > 0) målestokker.add(m)
  }
  if (målestokker.size === 0) målestokker.add(mål.printScale ?? mål.mapScale)

  for (const control of mål.controls) {
    const klipp = control.ringklipp ?? []
    if (likt(klipp, gamle.get(control.id) ?? [])) continue
    const el = postEl.get(filId(control.id))
    if (!el) continue
    for (const gammelt of [...barnAv(el, 'gaps'), ...barnAv(el, 'circle-gaps')]) {
      fjern(gammelt)
    }
    if (klipp.length === 0) continue

    let biter = ''
    for (let i = 31; i >= 0; i--) {
      const midt = ((i + 0.5) * 360) / 32
      const klipt = klipp.some(
        (k) =>
          (midt >= k.fra && midt <= k.til) ||
          (midt + 360 >= k.fra && midt + 360 <= k.til) ||
          (midt - 360 >= k.fra && midt - 360 <= k.til),
      )
      biter += klipt ? '0' : '1'
    }
    const buer = klipp.map((k) => `${tallTekst(k.fra)}:${tallTekst(k.til)}`).join(',')
    for (const målestokk of målestokker) {
      const gammel = settInn(el, lagElement(el, 'gaps'), null)
      gammel.setAttribute('scale', String(målestokk))
      gammel.textContent = biter
      const ny = settInn(el, lagElement(el, 'circle-gaps'), null)
      ny.setAttribute('scale', String(målestokk))
      ny.textContent = buer
    }
  }
}

/** `<circle-gaps>` med buene i et ledd, uten målestokk: det gjelder løypa. */
function løypeklippElement(l: Element, klipp: Ringklipp[]): Element {
  const el = lagElement(l, 'circle-gaps')
  el.textContent = klipp.map((k) => `${tallTekst(k.fra)}:${tallTekst(k.til)}`).join(',')
  return el
}

/**
 * Knekk, klipp og merking i strekkene.
 *
 * Bare strekkene appen kjenner røres: et `<leg>` som finnes i fila uten knekk,
 * merking eller klipp, står ikke i løypa slik appen leser den, og blir liggende.
 * Det samme gjør kartutdeling midt på et strekk (`map-issue-middle`), som
 * Purple Pen lagrer som merking, men som appen ikke leser som det.
 */
function skrivStrekk(rot: Element, før: EventData, mål: EventData): void {
  const nøkkel = (fra: string, til: string) => `${filId(fra)} ${filId(til)}`
  const iFila = new Map<string, Element>(
    barnAv(rot, 'leg').map((el) => [
      `${el.getAttribute('start-control')} ${el.getAttribute('end-control')}`,
      el,
    ]),
  )
  const gamle = new Map((før.legs ?? []).map((l) => [nøkkel(l.fromId, l.toId), l]))
  const ønsket = new Map((mål.legs ?? []).map((l) => [nøkkel(l.fromId, l.toId), l]))
  let nesteId = Math.max(
    0,
    ...barnAv(rot, 'leg').map((el) => Number(el.getAttribute('id')) || 0),
  )

  for (const n of gamle.keys()) {
    if (ønsket.has(n)) continue
    const el = iFila.get(n)
    if (!el) continue
    // Kartutdelingen på strekket er ikke appens å ta bort.
    if (annenFlagging(el)) {
      for (const navn of ['bends', 'gaps']) {
        const b = barn(el, navn)
        if (b) fjern(b)
      }
    } else fjern(el)
  }

  for (const [n, leg] of ønsket) {
    const gammel = gamle.get(n)
    const flaggingEndret =
      !gammel ||
      gammel.merking !== leg.merking ||
      !likt(gammel.merkeSkille, leg.merkeSkille) ||
      !likt(gammel.kartutdelingPunkt, leg.kartutdelingPunkt)
    if (
      gammel &&
      likt(gammel.bends, leg.bends) &&
      likt(gammel.klipp, leg.klipp) &&
      !flaggingEndret
    ) {
      continue
    }

    let el = iFila.get(n)
    if (!el) {
      if (
        leg.bends.length === 0 &&
        !leg.klipp?.length &&
        leg.merking === 'ingen' &&
        !leg.kartutdelingPunkt
      ) {
        continue
      }
      el = nyttBarn(rot, 'leg', ['leg', 'course-control', 'course', 'control', 'event'])
      el.setAttribute('id', String(++nesteId))
      el.setAttribute('start-control', filId(leg.fromId))
      el.setAttribute('end-control', filId(leg.toId))
    }
    const liste = (navn: string, antall: number, fyll: (liste: Element) => void) => {
      const gammelListe = barn(el!, navn)
      if (gammelListe) fjern(gammelListe)
      if (antall === 0) return
      // Purple Pen skriver knekkene foran klippene.
      const før = navn === 'bends' ? barn(el!, 'gaps') : null
      fyll(settInn(el!, lagElement(el!, navn), før))
    }
    // Merkinga står først i strekket, foran knekk og klipp. Røres bare når den
    // faktisk er endret, så eksisterende `<flagging>` beholdes uendret.
    if (flaggingEndret && !annenFlagging(el)) {
      const gammelFlagging = barn(el, 'flagging')
      if (gammelFlagging) fjern(gammelFlagging)
      if (leg.merking !== 'ingen') {
        const flagging = settInn(
          el,
          lagElement(el, 'flagging'),
          barn(el, 'bends') ?? barn(el, 'gaps'),
        )
        flagging.setAttribute('kind', FLAGGING[leg.merking])
        if (leg.merking !== 'hele' && leg.merkeSkille) settPosisjon2(flagging, leg.merkeSkille)
      } else if (leg.kartutdelingPunkt) {
        const flagging = settInn(
          el,
          lagElement(el, 'flagging'),
          barn(el, 'bends') ?? barn(el, 'gaps'),
        )
        flagging.setAttribute('kind', 'map-issue-middle')
        settPosisjon2(flagging, leg.kartutdelingPunkt)
      }
    }
    liste('bends', leg.bends.length, (b) => {
      for (const p of leg.bends) settPosisjon2(settInn(b, lagElement(b, 'location'), null), p)
    })
    liste('gaps', leg.klipp?.length ?? 0, (g) => {
      for (const k of leg.klipp ?? []) {
        const gap = settInn(g, lagElement(g, 'gap'), null)
        gap.setAttribute('start', tallTekst(k.fra))
        gap.setAttribute('length', tallTekst(k.lengde))
      }
    })
  }
}

/**
 * Veivalgene på strekkene (lib/veivalg.ts), som attributter på `<leg>`. Et rett,
 * umerket strekk får et `<leg>` bare for dem, og mister det igjen når de er
 * borte. Purple Pen har ett `<leg>` per postpar, og leser forbi attributtene.
 */
function skrivVeivalg(rot: Element, mål: EventData): void {
  const nøkkel = (fra: string | null, til: string | null) => `${fra ?? ''} ${til ?? ''}`
  const ønsket = new Map(
    [...veivalgPerStrekk(mål.veivalg).values()].map((v) => [nøkkel(filId(v.fromId), filId(v.toId)), v]),
  )
  const elementer = barnAv(rot, 'leg')
  let nesteId = Math.max(0, ...elementer.map((el) => Number(el.getAttribute('id')) || 0))
  const sett = (el: Element, navn: string, verdi: string) => {
    if (verdi) el.setAttribute(navn, verdi)
    else el.removeAttribute(navn)
  }
  for (const el of elementer) {
    const n = nøkkel(el.getAttribute('start-control'), el.getAttribute('end-control'))
    const v = ønsket.get(n)
    const hadde = ['layout-route-choices', 'layout-rejected-routes', 'layout-best-route', 'layout-legal-route'].some((a) => el.hasAttribute(a))
    if (!v && !hadde) continue
    ønsket.delete(n)
    // Det ene veivalget fra før det kunne være flere, står nå sammen med de andre.
    sett(el, 'layout-best-route', '')
    sett(el, 'layout-route-choices', v?.valg ?? '')
    sett(el, 'layout-rejected-routes', v?.avvist ?? '')
    sett(el, 'layout-legal-route', v?.lovlig ?? '')
    if (!v && el.children.length === 0) fjern(el)
  }
  for (const v of ønsket.values()) {
    if (!v.valg && !v.avvist && !v.lovlig) continue
    const el = nyttBarn(rot, 'leg', ['leg', 'course-control', 'course', 'control', 'event'])
    el.setAttribute('id', String(++nesteId))
    el.setAttribute('start-control', filId(v.fromId))
    el.setAttribute('end-control', filId(v.toId))
    sett(el, 'layout-route-choices', v.valg)
    sett(el, 'layout-rejected-routes', v.avvist)
    sett(el, 'layout-legal-route', v.lovlig)
  }
}

/** Appens navn på merkinga, tilbake til Purple Pens `kind`. */
const FLAGGING: Record<Exclude<Merking, 'ingen'>, string> = {
  hele: 'all',
  'første-del': 'beginning-part',
  'siste-del': 'end-part',
}

/** Om strekket har en `<flagging>` appen ikke kjenner. */
function annenFlagging(leg: Element): boolean {
  const slag = barn(leg, 'flagging')?.getAttribute('kind')
  return Boolean(slag) && !(slag! in MERKING_PER_KIND)
}

function settPosisjon2(el: Element, p: Punkt): void {
  el.setAttribute('x', mm(p.x))
  el.setAttribute('y', mm(p.y))
}

/**
 * Tekst over flere linjer, delt i ett tekstobjekt per linje.
 *
 * Purple Pen viser ikke radskift i et tekstobjekt — linjene havner etter
 * hverandre med et langt mellomrom imellom. Hver linje blir derfor sitt eget
 * objekt, med samme venstrekant, bredde og skrift, stablet nedover fra toppen
 * av boksen. Med oppgitt skrifthøyde er linjeavstanden den samme som appen
 * tegner med (1,2 ganger skriftstørrelsen); uten den deles boksen likt.
 *
 * Den første linja beholder id-en, de andre får nye etter den høyeste som er i
 * bruk. Tomme linjer gir luft, men ikke eget objekt. Også tekst som står urørt
 * i fila, deles — eldre utgaver av appen skrev radskift rett inn.
 */
function enLinjePerTekst(event: EventData, iFila: Element[]): EventData {
  const objekter = event.objekter ?? []
  if (!objekter.some((o) => o.art === 'tekst' && /\r?\n/.test(o.tekst ?? ''))) return event

  let neste =
    Math.max(
      0,
      ...[
        ...iFila.map((el) => el.getAttribute('id') ?? ''),
        ...objekter.map((o) => o.id),
        ...(event.symboler ?? []).map((s) => s.id ?? ''),
      ]
        .map(Number)
        .filter(Number.isFinite),
    ) + 1
  const tilKartMm = (event.printScale ?? event.mapScale) / event.mapScale || 1

  const ut: Kartobjekt[] = []
  for (const o of objekter) {
    const [a, b] = o.punkter
    const linjer = (o.tekst ?? '').split(/\r?\n/)
    if (o.art !== 'tekst' || !a || !b || linjer.length < 2) {
      ut.push(o)
      continue
    }
    const venstre = Math.min(a.x, b.x)
    const høyre = Math.max(a.x, b.x)
    const topp = Math.max(a.y, b.y)
    const avstand = o.skrift?.høyde
      ? ((o.skrift.høyde * tilKartMm) / 0.72) * 1.2
      : Math.abs(a.y - b.y) / linjer.length
    let førsteId = true
    linjer.forEach((linje, i) => {
      if (!linje.trim()) return
      const y = topp - i * avstand
      ut.push({
        ...o,
        id: førsteId ? o.id : String(neste++),
        tekst: linje,
        punkter: [
          { x: venstre, y },
          { x: høyre, y: y - avstand },
        ],
      })
      førsteId = false
    })
  }
  return { ...event, objekter: ut }
}

/**
 * Layoutobjektene: whiteout, tekst, bilder, linjer, rammer og postbeskrivelser.
 *
 * Et objekt som er endret, skrives om i sin helhet — det er få felter, og
 * rekkefølgen på dem er den Purple Pen selv skriver. Et som ikke er rørt, står.
 */
/**
 * Hjørnene en tekst langs linje står med i .ppen: boksen rundt bokstavene,
 * øverst til venstre og nederst til høyre, så Purple Pen viser teksten rett
 * omtrent der den står.
 */
function linjetekstIPpen(o: Kartobjekt, event: EventData): Punkt[] {
  const tilKartMm = (o.målestokk ?? event.printScale ?? event.mapScale) / event.mapScale
  const størrelse = linjetekststørrelse(o, tilKartMm)
  const fet = Boolean(o.skrift?.fet)
  const glyfer = glyferLangsLinje(o.punkter, (o.tekst ?? '').replace(/\s*\r?\n\s*/g, ' '), størrelse, {
    fet,
    navn: o.skrift?.navn,
    ...(o.juster ? { juster: o.juster } : {}),
    ...(o.kantet ? { kantet: true } : {}),
  })
  return linjetekstboks(glyfer, størrelse, fet, o.skrift?.navn) ?? o.punkter.slice(0, 2)
}

function skrivObjekter(rot: Element, før: EventData, mål: EventData): void {
  const iFila = new Map(
    barnAv(rot, 'special-object').map(
      (el) => [el.getAttribute('id') ?? '', el] as const,
    ),
  )
  const gamle = new Map((før.objekter ?? []).map((o) => [o.id, o]))
  const ønsket = new Map((mål.objekter ?? []).map((o) => [o.id, o]))

  for (const id of gamle.keys()) {
    if (ønsket.has(id)) continue
    const el = iFila.get(id)
    if (el) fjern(el)
  }

  for (const [id, o] of ønsket) {
    if (liktObjekt(gamle.get(id), o)) continue
    let el = iFila.get(id)
    if (el) {
      while (el.firstChild) el.removeChild(el.firstChild)
    } else {
      el = nyttBarn(rot, 'special-object', [
        'special-object',
        'leg',
        'course-control',
        'course',
        'control',
        'event',
      ])
      el.setAttribute('id', id)
    }
    el.setAttribute('kind', OBJEKTSLAG[o.art])
    if (o.målestokk) el.setAttribute('layout-scale', tallTekst(o.målestokk))
    else el.removeAttribute('layout-scale')
    if ((o.art === 'whiteout' || o.art === 'korridor') && o.nordlinjer) el.setAttribute('layout-north-lines', 'true')
    else el.removeAttribute('layout-north-lines')
    const kanFormes = o.art === 'whiteout' || (o.art === 'ramme' && o.innfelt !== undefined)
    if (kanFormes && o.kartform) el.setAttribute('layout-map-shape', 'true')
    else el.removeAttribute('layout-map-shape')
    if (kanFormes && o.kurve) el.setAttribute('layout-map-curve', kurveTilAttributt(o.kurve))
    else el.removeAttribute('layout-map-curve')
    if (o.art === 'bilde' && o.godkjenningsmerke) el.setAttribute('layout-approval-stamp', o.godkjenningsmerke)
    else el.removeAttribute('layout-approval-stamp')
    if (o.art === 'bilde' && o.godkjenningsmerke && o.farge) el.setAttribute('layout-approval-color', o.farge)
    else el.removeAttribute('layout-approval-color')
    if (o.art === 'korridor') {
      el.setAttribute('layout-corridor-widths', (o.bredder ?? []).map(tallTekst).join(';'))
      if (o.linje) el.setAttribute('layout-corridor-edge', 'true')
      else el.removeAttribute('layout-corridor-edge')
      if (o.kantet) el.setAttribute('layout-corridor-straight', 'true')
      else el.removeAttribute('layout-corridor-straight')
      if (o.utenStrekk) el.setAttribute('layout-corridor-no-legs', 'true')
      else el.removeAttribute('layout-corridor-no-legs')
      if (o.pensel) el.setAttribute('layout-corridor-brush', 'true')
      else el.removeAttribute('layout-corridor-brush')
      if (o.belte) el.setAttribute('layout-corridor-belt', tallTekst(o.belte))
      else el.removeAttribute('layout-corridor-belt')
    } else {
      el.removeAttribute('layout-corridor-belt')
      el.removeAttribute('layout-corridor-brush')
      el.removeAttribute('layout-corridor-straight')
      el.removeAttribute('layout-corridor-no-legs')
      el.removeAttribute('layout-corridor-widths')
      el.removeAttribute('layout-corridor-edge')
    }
    const innfelt = o.art === 'ramme' ? o.innfelt : undefined
    for (const [navn, verdi] of [
      ['layout-inset-scale', innfelt && tallTekst(innfelt.målestokk)],
      ['layout-inset-x', innfelt && tallTekst(innfelt.midt.x)],
      ['layout-inset-y', innfelt && tallTekst(innfelt.midt.y)],
      ['layout-inset-all-controls', innfelt?.allePoster && 'true'],
      ['layout-inset-no-label', innfelt?.utenMålestokk && 'true'],
      ['layout-inset-filter', innfelt?.filter && rensSkjul(innfelt.filter.skjul).join(',')],
      ['layout-inset-grayscale', innfelt?.filter?.gråtoner && 'true'],
    ] as const) {
      if (typeof verdi === 'string') el.setAttribute(navn, verdi)
      else el.removeAttribute(navn)
    }
    if (o.art === 'filterområde') el.setAttribute('layout-map-filter', rensSkjul(o.filter?.skjul).join(','))
    else el.removeAttribute('layout-map-filter')
    if (o.art === 'flate') el.setAttribute('layout-fill', linjeTilAttributt(o.punkter))
    else el.removeAttribute('layout-fill')
    if ((o.art === 'tekst' || o.art === 'linjetekst') && o.juster && o.juster !== 'start') {
      el.setAttribute('layout-text-align', o.juster)
    } else el.removeAttribute('layout-text-align')
    if (o.art === 'tekst' && o.krymp) el.setAttribute('layout-shrink-to-fit', 'true')
    else el.removeAttribute('layout-shrink-to-fit')
    if (o.toppfelt?.length) el.setAttribute('layout-heading-points', o.toppfelt.join(';'))
    else el.removeAttribute('layout-heading-points')
    if (o.art === 'linjetekst') {
      el.setAttribute('layout-text-path', linjeTilAttributt(o.punkter))
      if (o.kantet) el.setAttribute('layout-text-path-straight', 'true')
      else el.removeAttribute('layout-text-path-straight')
    } else {
      el.removeAttribute('layout-text-path')
      el.removeAttribute('layout-text-path-straight')
    }
    if (o.ark) {
      el.setAttribute('layout-sheet-width', tallTekst(o.ark.bredde))
      el.setAttribute('layout-sheet-height', tallTekst(o.ark.høyde))
    } else {
      el.removeAttribute('layout-sheet-width')
      el.removeAttribute('layout-sheet-height')
    }
    if (o.arkmidt) {
      el.setAttribute('layout-sheet-center-x', tallTekst(o.arkmidt.x))
      el.setAttribute('layout-sheet-center-y', tallTekst(o.arkmidt.y))
    } else {
      el.removeAttribute('layout-sheet-center-x')
      el.removeAttribute('layout-sheet-center-y')
    }
    const ny = (navn: string) => settInn(el!, lagElement(el!, navn), null)

    if (o.tekst !== undefined && (o.art === 'tekst' || o.art === 'bilde' || o.art === 'linjetekst')) {
      ny('text').textContent = o.tekst
    }
    if (o.art === 'bilde' && o.bilde) {
      const bilde = ny('image-data')
      bilde.setAttribute('format', o.bilde.format)
      bilde.textContent = o.bilde.data
    }
    if (o.art === 'beskrivelse' && (o.kolonner ?? 1) > 1) {
      ny('appearance').setAttribute('columns', String(o.kolonner))
    }
    if (o.art === 'tekst' || o.art === 'linjetekst') {
      const skrift = ny('font')
      skrift.setAttribute('name', o.skrift?.navn ?? 'Arial')
      skrift.setAttribute('bold', String(o.skrift?.fet ?? false))
      skrift.setAttribute('italic', String(o.skrift?.kursiv ?? false))
      if (o.skrift?.høyde) skrift.setAttribute('height', tallTekst(o.skrift.høyde))
      const utseende = ny('appearance')
      utseende.setAttribute('color', o.farge ?? 'purple')
      if (o.hvitBunn) utseende.setAttribute('white-background', 'true')
    }
    if (o.art === 'linje' || o.art === 'ramme' || o.art === 'ellipse' || o.art === 'korridor') {
      const linje = o.linje ?? { slag: 'single' as const, bredde: 0.35 }
      const utseende = ny('appearance')
      utseende.setAttribute('line-kind', linje.slag)
      utseende.setAttribute('color', o.farge ?? 'purple')
      utseende.setAttribute('line-width', tallTekst(linje.bredde))
      if (linje.slag !== 'single') {
        utseende.setAttribute('gap-size', tallTekst(linje.mellomrom ?? 0.5))
      }
      if (linje.slag === 'dashed') {
        utseende.setAttribute('dash-size', tallTekst(linje.strek ?? 2))
      }
      if (o.art === 'ramme') {
        utseende.setAttribute('corner-radius', tallTekst(linje.hjørne ?? 0))
      }
    }
    if (o.art === 'filterområde') {
      const utseende = ny('appearance')
      utseende.setAttribute('line-kind', 'single')
      utseende.setAttribute('color', '0,0,0,0')
      utseende.setAttribute('line-width', '0.01')
    }
    if (o.art === 'flate') {
      const utseende = ny('appearance')
      utseende.setAttribute('line-kind', 'single')
      utseende.setAttribute('color', o.farge ?? 'purple')
      utseende.setAttribute('line-width', tallTekst(FYLLSTREK_MM))
    }
    const lukket =
      o.art === 'linjetekst'
        ? linjetekstIPpen(o, mål)
        : o.art === 'flate'
        ? fyllinje(o.punkter, (FYLLSTREK_MM * (o.målestokk ?? mål.printScale ?? mål.mapScale)) / mål.mapScale)
        : o.art === 'filterområde' && o.punkter.length > 0
          ? [...o.punkter, o.punkter[0]!]
          : o.punkter
    for (const p of lukket) settPosisjon2(ny('location'), p)

    skrivLøypeRef(ny('courses'), o.løyper, o.deler)
  }

  // Rekkefølgen i fila er rekkefølgen objektene tegnes i innenfor samme
  // farge. Er den endret, byttes elementene om på plassene de alt står på,
  // så innrykk og det som står mellom dem, blir som før.
  const iRekke = barnAv(rot, 'special-object').filter((el) => ønsket.has(el.getAttribute('id') ?? ''))
  const etterId = new Map(iRekke.map((el) => [el.getAttribute('id') ?? '', el] as const))
  const ønsketRekke = [...ønsket.keys()].flatMap((id) => etterId.get(id) ?? [])
  if (ønsketRekke.length === iRekke.length && ønsketRekke.some((el, i) => el !== iRekke[i])) {
    const doc = rot.ownerDocument as Document
    const plasser = iRekke.map((el) => {
      const p = doc.createComment('')
      el.parentNode!.insertBefore(p, el)
      return p
    })
    ønsketRekke.forEach((el, i) => plasser[i]!.parentNode!.replaceChild(el, plasser[i]!))
  }
}

function skrivLøypeRef(
  løyperEl: Element,
  løyper: string[] | undefined,
  deler: Record<string, number[]> | undefined,
): void {
  if (!løyper || løyper.length === 0) {
    løyperEl.setAttribute('all', 'true')
    return
  }
  for (const løypeId of løyper) {
    const forDeler = deler?.[løypeId]
    if (forDeler && forDeler.length > 0) {
      for (const p of forDeler) {
        const c = settInn(løyperEl, lagElement(løyperEl, 'course'), null)
        c.setAttribute('course', løypeId)
        c.setAttribute('part', String(p))
      }
    } else {
      settInn(løyperEl, lagElement(løyperEl, 'course'), null).setAttribute('course', løypeId)
    }
  }
}

/** Appens navn på påtrykket, tilbake til Purple Pens `kind`. */
const SYMBOLSLAG = Object.fromEntries(
  Object.entries(PPEN_SYMBOL).map(([slag, art]) => [art, slag]),
) as Partial<Record<KartsymbolArt, string>>
// Purple Pen kjenner ikke kutting; det står som en farget linje i løypa.
SYMBOLSLAG.kutt = 'line'

/**
 * Påtrykket: forbudte, farlige og stengte områder, ruter og grenser,
 * kryssingspunkter, førstehjelp og drikke. Samme regel som for
 * layoutobjektene: det som er endret, skrives om i sin helhet, det som ikke er
 * rørt, står. Symboler uten et slag Purple Pen kjenner, hoppes over. Alle de
 * andre må ha en id; en løype fra OCAD får dem i `purplePenIder`.
 */
function skrivSymboler(rot: Element, før: EventData, mål: EventData): void {
  const iFila = new Map(
    barnAv(rot, 'special-object').map(
      (el) => [el.getAttribute('id') ?? '', el] as const,
    ),
  )
  const medId = (e: EventData) =>
    new Map(
      (e.symboler ?? []).flatMap((s) => (s.id && SYMBOLSLAG[s.art] ? [[s.id, s] as const] : [])),
    )
  const gamle = medId(før)
  const ønsket = medId(mål)

  for (const id of gamle.keys()) {
    if (ønsket.has(id)) continue
    const el = iFila.get(id)
    if (el) fjern(el)
  }

  for (const [id, s] of ønsket) {
    if (likt(gamle.get(id), s)) continue
    let el = iFila.get(id)
    if (el) {
      while (el.firstChild) el.removeChild(el.firstChild)
    } else {
      el = nyttBarn(rot, 'special-object', [
        'special-object',
        'leg',
        'course-control',
        'course',
        'control',
        'event',
      ])
      el.setAttribute('id', id)
    }
    el.setAttribute('kind', SYMBOLSLAG[s.art]!)
    if (s.vinkel) el.setAttribute('orientation', tallTekst(s.vinkel))
    else el.removeAttribute('orientation')
    if (s.art === 'kutt') el.setAttribute('layout-cut', 'true')
    else el.removeAttribute('layout-cut')
    if (s.sperrebelte) el.setAttribute('layout-barrier-width', tallTekst(s.sperrebelte))
    else el.removeAttribute('layout-barrier-width')
    if (s.sperring !== undefined) el.setAttribute('layout-barrier-of', s.sperring)
    else el.removeAttribute('layout-barrier-of')
    const ny = (navn: string) => settInn(el!, lagElement(el!, navn), null)
    if (s.art === 'kutt') {
      // Som en linje Purple Pen tegner selv: strekkenes bredde, i kuttets farge.
      const utseende = ny('appearance')
      utseende.setAttribute('line-kind', 'single')
      utseende.setAttribute('color', s.farge ?? KUTTFARGE)
      utseende.setAttribute('line-width', '0.35')
    }
    for (const p of s.punkter) settPosisjon2(ny('location'), p)

    skrivLøypeRef(ny('courses'), s.løyper, s.deler)
  }
}

/**
 * Leser den skrevne fila tilbake og holder den opp mot løypeoppsettet som var
 * meningen. Samme sperre som `kontroller` over: en fil som ikke ble som ventet,
 * skal ende som en feilmelding og ikke som en versjon.
 */
function kontrollerLøyper(
  skrevet: string,
  mål: EventData,
  urørt: Map<string, DescriptionBox[]>,
): EventData {
  const etter = parsePpen(skrevet)
  const avvik: string[] = []

  const poster = new Map(etter.controls.map((c) => [c.id, c]))
  if (etter.controls.length !== mål.controls.length) {
    avvik.push(`fila fikk ${etter.controls.length} poster, ikke ${mål.controls.length}`)
  }
  for (const ønsket of mål.controls) {
    const fikk = poster.get(ønsket.id)
    const navn = ønsket.code ?? filId(ønsket.id)
    if (!fikk) {
      avvik.push(`post ${navn} mangler`)
      continue
    }
    if (fikk.kind !== ønsket.kind) avvik.push(`post ${navn} ble ${fikk.kind}`)
    if ((fikk.code ?? '') !== (ønsket.code ?? '')) {
      avvik.push(`post ${navn} fikk kode ${fikk.code}`)
    }
    if (Math.abs(fikk.x - ønsket.x) > 1e-4 || Math.abs(fikk.y - ønsket.y) > 1e-4) {
      avvik.push(`post ${navn} havnet i ${fikk.x},${fikk.y}`)
    }
    const stående = new Set<string>(urørt.get(filId(ønsket.id)) ?? [])
    const rad = (r: DescriptionEntry[]) =>
      r.filter(bærerNoe).filter((e) => !stående.has(e.box))
    if (!likRad(rad(fikk.descriptions), rad(ønsket.descriptions))) {
      avvik.push(`post ${navn} fikk en annen beskrivelse`)
    }
  }

  const løyper = new Map(etter.courses.map((c) => [c.id, c]))
  if (etter.courses.length !== mål.courses.length) {
    avvik.push(`fila fikk ${etter.courses.length} løyper, ikke ${mål.courses.length}`)
  }
  for (const ønsket of mål.courses) {
    const fikk = løyper.get(ønsket.id)
    if (!fikk) {
      avvik.push(`løypa ${ønsket.name} mangler`)
      continue
    }
    if (fikk.name !== ønsket.name) avvik.push(`løypa ${ønsket.name} heter ${fikk.name}`)
    if (!ønsket.ledd?.length && fikk.controlIds.join() !== ønsket.controlIds.join()) {
      avvik.push(`løypa ${ønsket.name} fikk en annen rekkefølge på postene`)
    }
    if ((fikk.ledd?.length ?? 0) !== (ønsket.ledd?.length ?? 0)) {
      avvik.push(`løypa ${ønsket.name} fikk et annet antall gaflingsledd`)
    }
    if (!likt(fikk.stafett, ønsket.stafett)) {
      avvik.push(`løypa ${ønsket.name} fikk andre stafettinnstillinger`)
    }
    if ((fikk.undertittel ?? '') !== (ønsket.undertittel ?? '')) {
      avvik.push(`løypa ${ønsket.name} fikk en annen undertittel`)
    }
    if ((fikk.climbM ?? 0) !== (ønsket.climbM ?? 0)) {
      avvik.push(`løypa ${ønsket.name} fikk en annen stigning`)
    }
    if (fikk.lengdemåling !== ønsket.lengdemåling) {
      avvik.push(`løypa ${ønsket.name} måles på en annen måte`)
    }
    if (ønsket.orden && fikk.orden !== ønsket.orden) {
      avvik.push(`løypa ${ønsket.name} fikk en annen plass i løypelista`)
    }
    if ((fikk.beskrivelsesmodus ?? 'symboler') !== (ønsket.beskrivelsesmodus ?? 'symboler')) {
      avvik.push(`løypa ${ønsket.name} fikk en annen visningsmodus for postbeskrivelsen`)
    }
    if (!likt(fikk.tekstlinjer ?? [], ønsket.tekstlinjer ?? [])) {
      avvik.push(`løypa ${ønsket.name} fikk andre tekstlinjer i postbeskrivelsen`)
    }
    if (!likt(fikk.kartbytter ?? [], ønsket.kartbytter ?? [])) {
      avvik.push(`løypa ${ønsket.name} fikk andre kartbytter`)
    }
    if (!likt(fikk.delValg ?? {}, ønsket.delValg ?? {})) {
      avvik.push(`løypa ${ønsket.name} fikk andre delvalg`)
    }
    if ((fikk.art ?? 'normal') !== (ønsket.art ?? 'normal')) {
      avvik.push(`løypa ${ønsket.name} fikk en annen løypeart`)
    }
    if ((fikk.nummereringsstil ?? 'sekvens') !== (ønsket.nummereringsstil ?? 'sekvens')) {
      avvik.push(`løypa ${ønsket.name} fikk en annen nummereringsstil`)
    }
    if ((fikk.førstePostnummer ?? 1) !== (ønsket.førstePostnummer ?? 1)) {
      avvik.push(`løypa ${ønsket.name} fikk et annet første postnummer`)
    }
    if ((fikk.poengkolonne ?? '') !== (ønsket.poengkolonne ?? '')) {
      avvik.push(`løypa ${ønsket.name} fikk en annen poengkolonne`)
    }
    if (!likt(fikk.poeng ?? {}, ønsket.poeng ?? {})) {
      avvik.push(`løypa ${ønsket.name} fikk andre poengverdier`)
    }
    if (klypelinjer(fikk) !== klypelinjer(ønsket)) {
      avvik.push(`løypa ${ønsket.name} fikk andre klypeposter`)
    }
    if (tsjekkisktekst(fikk) !== tsjekkisktekst(ønsket)) {
      avvik.push(`løypa ${ønsket.name} fikk et annet oppsett av den tsjekkiske stafetten`)
    }
  }

  const strekk = (e: EventData) =>
    (e.legs ?? [])
      .filter((l) => l.bends.length > 0 || (l.klipp?.length ?? 0) > 0 || Boolean(l.kartutdelingPunkt))
      .map(
        (l) =>
          `${l.fromId} ${l.toId} ${l.bends.length} ${l.klipp?.length ?? 0} ${l.kartutdelingPunkt ? 1 : 0}`,
      )
      .sort()
      .join(';')
  if (strekk(etter) !== strekk(mål)) avvik.push('knekk eller klipp i strekkene ble ikke som ventet')
  const merking = (e: EventData) =>
    (e.legs ?? [])
      .filter((l) => l.merking !== 'ingen')
      .map((l) => `${l.fromId} ${l.toId} ${l.merking}`)
      .sort()
      .join(';')
  if (merking(etter) !== merking(mål)) avvik.push('merkinga på strekkene ble ikke som ventet')
  if (veivalgtekst(etter) !== veivalgtekst(mål)) avvik.push('veivalgene på strekkene ble ikke som ventet')

  for (const ønsket of mål.controls) {
    const fikk = poster.get(ønsket.id)
    if (fikk && (fikk.ringklipp?.length ?? 0) !== (ønsket.ringklipp?.length ?? 0)) {
      avvik.push(`post ${ønsket.code ?? filId(ønsket.id)} fikk andre klipp i ringen`)
    }
  }
  const løypeklipp = (l: Course | undefined) =>
    Object.entries(l?.ringklipp ?? {})
      .filter(([id]) => l?.controlIds.includes(id) || l?.ledd?.some((n) => n.postId === id))
      .map(([id, k]) => `${id} ${k.length}`)
      .sort()
      .join(';')
  for (const ønsket of mål.courses) {
    const fikk = etter.courses.find((l) => l.id === ønsket.id)
    if (fikk && løypeklipp(fikk) !== løypeklipp(ønsket)) {
      avvik.push(`løypa ${ønsket.name} fikk andre klipp i ringene`)
    }
  }

  const objekter = (e: EventData) =>
    (e.objekter ?? [])
      .map((o) => `${o.id} ${o.art} ${o.punkter.length} ${o.kolonner ?? 1} ${o.tekst ?? ''}`)
      .sort()
      .join(';')
  if (objekter(etter) !== objekter(mål)) avvik.push('layoutobjektene ble ikke som ventet')
  const symboler = (e: EventData) =>
    (e.symboler ?? [])
      .filter((s) => SYMBOLSLAG[s.art])
      .map((s) => `${s.id} ${s.art} ${s.punkter.length} ${(s.løyper ?? []).join(',')}`)
      .sort()
      .join(';')
  if (symboler(etter) !== symboler(mål)) avvik.push('påtrykket (forbudte områder o.l.) ble ikke som ventet')

  // Utsnittene til utskrift. Fila har fire desimaler, så litt avrunding godtas.
  const likeUtsnitt = (a?: Utskrift, b?: Utskrift) => {
    if (!a?.område || !b?.område) return !a?.område === !b?.område
    const [p, q] = [a.område, b.område]
    return [p.minX - q.minX, p.minY - q.minY, p.maxX - q.maxX, p.maxY - q.maxY].every(
      (d) => Math.abs(d) < 1e-3,
    )
  }
  if (!likeUtsnitt(etter.utskrift, mål.utskrift)) {
    avvik.push('utsnittet for alle poster ble ikke som ventet')
  }
  for (const ønsket of mål.courses) {
    const fikk = løyper.get(ønsket.id)
    if (fikk && !likeUtsnitt(fikk.utskrift, ønsket.utskrift)) {
      avvik.push(`løypa ${ønsket.name} fikk et annet utsnitt`)
    }
    if (fikk) {
      const alleDeler = new Set([
        ...Object.keys(fikk.delUtskrift ?? {}),
        ...Object.keys(ønsket.delUtskrift ?? {}),
      ])
      for (const d of alleDeler) {
        const k = Number(d)
        if (!likeUtsnitt(fikk.delUtskrift?.[k], ønsket.delUtskrift?.[k])) {
          avvik.push(`løypa ${ønsket.name} del ${k + 1} fikk et annet utsnitt`)
        }
      }
    }
    if (
      fikk &&
      ønsket.utskrift?.målestokk &&
      fikk.utskrift?.målestokk !== ønsket.utskrift.målestokk &&
      fikk.utskrift?.målestokk !== mål.printScale
    ) {
      avvik.push(`løypa ${ønsket.name} fikk en annen utskriftsmålestokk`)
    }
  }
  if (mål.kartnorm && etter.kartnorm !== mål.kartnorm) {
    avvik.push('kartnormen ble ikke som ventet')
  }
  if (mål.symbolstørrelse && etter.symbolstørrelse !== mål.symbolstørrelse) {
    avvik.push('symbolstørrelsen ble ikke som ventet')
  }
  if (mål.blandLilla !== undefined && etter.blandLilla !== mål.blandLilla) {
    avvik.push('lilla-blandingen ble ikke som ventet')
  }
  const likeForhold = (
    a?: EventData['symbolforhold'],
    b?: EventData['symbolforhold'],
  ) => {
    const ra = a ?? { ring: 1, strek: 1, nummer: 1 }
    const rb = b ?? { ring: 1, strek: 1, nummer: 1 }
    return (
      Math.abs(ra.ring - rb.ring) < 1e-3 &&
      Math.abs(ra.strek - rb.strek) < 1e-3 &&
      Math.abs(ra.nummer - rb.nummer) < 1e-3
    )
  }
  if (!likeForhold(etter.symbolforhold, mål.symbolforhold)) {
    avvik.push('egne symbolstørrelser ble ikke som ventet')
  }

  if (avvik.length > 0) {
    throw new Error(
      'Løypefila ble ikke som ventet, og er derfor ikke skrevet: ' +
        `${avvik.join('; ')}.`,
    )
  }
  return etter
}

/** Om to beskrivelsesrader sier det samme, uansett rekkefølgen på kolonnene. */
function likRad(a: DescriptionEntry[], b: DescriptionEntry[]): boolean {
  const tekst = (r: DescriptionEntry[]) =>
    r
      .filter(bærerNoe)
      .map((e) => `${e.box}=${e.ref}|${e.text ?? ''}`)
      .sort()
      .join(';')
  return tekst(a) === tekst(b)
}

/** Barna til et element med et gitt navn. Bare barna, ikke etterkommerne. */
function barnAv(forelder: Element, navn: string): Element[] {
  const ut: Element[] = []
  for (let el = forelder.firstElementChild; el; el = el.nextElementSibling) {
    if (el.tagName === navn) ut.push(el)
  }
  return ut
}

function barn(forelder: Element, navn: string): Element | null {
  for (let el = forelder.firstElementChild; el; el = el.nextElementSibling) {
    if (el.tagName === navn) return el
  }
  return null
}

function sisteBarn(forelder: Element, navn: string): Element | null {
  for (let el = forelder.lastElementChild; el; el = el.previousElementSibling) {
    if (el.tagName === navn) return el
  }
  return null
}

/**
 * Alle leddene som hører til en løype, også greinene i en gafling.
 *
 * Følger både `<next>` og `<variation>`, slik at en løype som slettes tar med
 * seg hele kjeden sin og ikke bare den ene greina appen leser.
 */
function alleLedd(løype: Element, ledd: Map<string, Element>): Element[] {
  const ut = new Map<string, Element>()
  const kø = [barn(løype, 'first')?.getAttribute('course-control') ?? '']
  while (kø.length > 0) {
    const id = kø.pop()!
    const el = ledd.get(id)
    if (!el || ut.has(id)) continue
    ut.set(id, el)
    for (const peker of [...barnAv(el, 'next'), ...barnAv(el, 'variation')]) {
      kø.push(peker.getAttribute('course-control') ?? '')
    }
  }
  return [...ut.values()]
}

/**
 * Lager et nytt barn og setter det etter det siste elementet av de navngitte
 * slagene — det første slaget som finnes, avgjør. Uten treff står det sist.
 *
 * Nye poster havner da etter postene, nye løyper etter løypene, slik Purple Pen
 * selv ordner fila.
 */
function nyttBarn(forelder: Element, navn: string, etter: string[]): Element {
  const ny = lagElement(forelder, navn)
  let før: Element | null = null
  for (const slag of etter) {
    const siste = sisteBarn(forelder, slag)
    if (siste) {
      før = siste.nextElementSibling
      break
    }
  }
  return settInn(forelder, ny, før)
}

/**
 * Poster som inngår i minst én løype, i den rekkefølgen de først dukker opp.
 * Løypefiler inneholder ofte poster som ikke er i bruk.
 */
export function usedControls(event: EventData): Control[] {
  const used = new Set(
    event.courses.flatMap(allePostIderILøype),
  )
  return event.controls.filter((c) => used.has(c.id))
}
