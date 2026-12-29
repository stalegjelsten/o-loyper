/**
 * Layout som følger arket: når en løype skrives ut i en annen målestokk, og
 * når den skrives ut på et annet ark — som et felt når flere løyper deler ett.
 *
 * Layouten — rammer, tekst, hvite felt, bilder og postbeskrivelsen — står i
 * kartets millimeter, men hører til arket: postbeskrivelsen skal stå i
 * hjørnet av arket og ha 6 mm ruter uansett om kartet er i 1:10 000 eller
 * 1:7 500, og uansett om arket er A4 eller et A6-felt. Størrelsene (skrift,
 * strek, ruter) regnes allerede i millimeter på arket. Plasseringen er det
 * som må følge med.
 *
 * Hvert objekt vet derfor hvilket ark det er lagt ut på: målestokken
 * (`Kartobjekt.målestokk`) og størrelsen på arket (`Kartobjekt.ark`). Skal det
 * på et annet, regnes punktene om til millimeter på arket, forankres i den
 * tredjedelen av arket de står i — venstre, midt eller høyre, og øverst, midt
 * eller nederst — og legges på det nye arket fra samme anker. Midten av
 * arket står fast i kartet.
 *
 * Rammer, linjer og hvite felt som dekker alt utenfor kartet, følger
 * hjørnene punkt for punkt, så ei ramme rundt arket blir ei ramme rundt
 * feltet. Ytterkanten av et hvitt felt utenfor kartet følger ikke arket: den
 * skal dekke kartet rundt, og krymper derfor aldri. Tekst, bilder,
 * ellipser, postbeskrivelsen og vanlige hvite felt flyttes hele og beholder
 * størrelsen: til kanten de står nærmest, eller midten når de står midt på.
 * Det som ligger inni et vanlig hvitt felt — som merket, teksten og nordpila
 * i et tittelfelt — følger feltet, så det som hører sammen, holder sammen.
 */
import { ALLE_POSTER, boks, hvittUtenfor, kartfaste, nøkkelhull, objekterIVisningen } from './layoutverktoy'
import { erInnfelt } from './innfelt'
import type { EventData, Kartobjekt, Punkt, Delvalg } from './types'

/** Arket layouten legges på. */
export interface Arkplass {
  /** Midten av arket, i kartets millimeter. */
  midt: Punkt
  /**
   * Midten av arket layouten er lagt ut på, når arket siden er flyttet i
   * kartet — i utskriften, uten at det er lagret i løypefila. Layouten
   * flyttes da med arket. Mangler det, står arket der layouten ble lagt ut.
   */
  lagtVed?: Punkt
  /** Målestokken arket skrives ut i. */
  målestokk: number
  /** Kartets målestokk. */
  kartmålestokk: number
  /**
   * Arket i millimeter. Mangler det, er arket laget etter innholdet, og
   * layouten beholder arket den er lagt ut på — bare målestokken følges.
   */
  papir?: { bredde: number; høyde: number }
  /**
   * Arket løypa ellers skrives ut på, når `papir` er et felt den deler med
   * andre løyper. Layout uten merket ark regnes som lagt ut på dette.
   */
  vanligPapir?: { bredde: number; høyde: number }
}

/**
 * Målestokken objektet er lagt ut for. Uten merke: løypas egen målestokk når
 * objektet bare står i én løype — der ble det lagt ut på løypas ark — og
 * ellers `standard`, målestokken i Kartpåtrykk.
 */
export function layoutmålestokk(o: Kartobjekt, event: EventData, standard: number): number {
  if (o.målestokk && o.målestokk > 0) return o.målestokk
  const [eneste, ...flere] = o.løyper ?? []
  if (eneste && flere.length === 0 && eneste !== ALLE_POSTER) {
    return event.courses.find((c) => c.id === eneste)?.utskrift?.målestokk ?? standard
  }
  return standard
}

type Papirplass = Arkplass & Required<Pick<Arkplass, 'papir'>>

/** En boks på arket, i millimeter fra øvre venstre hjørne med y nedover. */
interface Arkboks {
  u0: number
  v0: number
  u1: number
  v1: number
}

/** Om objektet flyttes helt, og ikke punkt for punkt. */
function flyttesHelt(o: Kartobjekt): boolean {
  if (o.art === 'whiteout') return !nøkkelhull(o.punkter)
  return (
    // Et innfelt kart er like stort på alle ark; en vanlig ramme følger hjørnene.
    erInnfelt(o) ||
    o.art === 'tekst' ||
    o.art === 'linjetekst' ||
    o.art === 'bilde' ||
    o.art === 'beskrivelse' ||
    o.art === 'ellipse'
  )
}

/** Hvor langt et punkt på aksen flyttes når arket går fra `fra` til `til` mm. */
function punktforskyvning(v: number, fra: number, til: number): number {
  if (v < fra / 3) return 0
  if (v > (fra * 2) / 3) return til - fra
  return (til - fra) / 2
}

/**
 * Hvor langt noe fra `min` til `max` på aksen flyttes: med kanten det står
 * nærmest, eller med midten når det står midt på.
 */
function helforskyvning(min: number, max: number, fra: number, til: number): number {
  if (Math.abs((min + max) / 2 - fra / 2) < fra / 6) return (til - fra) / 2
  return min <= fra - max ? 0 : til - fra
}

const innenfor = (a: Arkboks, b: Arkboks) =>
  a.u0 >= b.u0 - 1e-6 && a.u1 <= b.u1 + 1e-6 && a.v0 >= b.v0 - 1e-6 && a.v1 <= b.v1 + 1e-6

/**
 * Objektene flyttet fra ett ark til et annet med samme midte. Arkene har hver
 * sin målestokk og størrelse. Objektene flyttes som én layout: det som ligger
 * inni et vanlig hvitt felt, følger feltet.
 */
export function flyttTilArk(objekter: Kartobjekt[], fra: Papirplass, til: Papirplass): Kartobjekt[] {
  const kFra = fra.målestokk / fra.kartmålestokk
  const kTil = til.målestokk / til.kartmålestokk
  const B = fra.papir.bredde
  const H = fra.papir.høyde
  const fraMidt = fra.lagtVed ?? fra.midt
  const påArket = (p: Punkt) => ({
    u: (p.x - fraMidt.x) / kFra + B / 2,
    v: H / 2 - (p.y - fraMidt.y) / kFra,
  })
  const iKartet = (u: number, v: number): Punkt => ({
    x: til.midt.x + (u - til.papir.bredde / 2) * kTil,
    y: til.midt.y + (til.papir.høyde / 2 - v) * kTil,
  })
  const på = objekter.map((o) => o.punkter.map(påArket))
  const bokser: (Arkboks | null)[] = på.map((ps) =>
    ps.length === 0
      ? null
      : {
          u0: Math.min(...ps.map((q) => q.u)),
          v0: Math.min(...ps.map((q) => q.v)),
          u1: Math.max(...ps.map((q) => q.u)),
          v1: Math.max(...ps.map((q) => q.v)),
        },
  )
  const egen = (b: Arkboks) => ({
    du: helforskyvning(b.u0, b.u1, B, til.papir.bredde),
    dv: helforskyvning(b.v0, b.v1, H, til.papir.høyde),
  })
  // Vanlige hvite felt er bakgrunnen for det som står inni dem.
  const bakgrunner = objekter.flatMap((o, i) =>
    o.art === 'whiteout' && flyttesHelt(o) && bokser[i] ? [bokser[i]!] : [],
  )
  return objekter.map((o, i) => {
    const b = bokser[i]
    if (!b) return o
    if (!flyttesHelt(o)) {
      const flytt = (q: { u: number; v: number }) =>
        iKartet(
          q.u + punktforskyvning(q.u, B, til.papir.bredde),
          q.v + punktforskyvning(q.v, H, til.papir.høyde),
        )
      const hull = o.art === 'whiteout' ? nøkkelhull(o.punkter) : null
      if (hull) {
        // Hullet følger arket. Ytterkanten skal dekke kartet rundt, og står
        // der den står i kartet; den vokser bare når arket dekker mer av
        // kartet enn før, aldri slik at kartet stikker fram utenfor den.
        const indre = hull.indre.map((p) => flytt(påArket(p)))
        const ytre = hull.ytre.map((p) => flytt(påArket(p)))
        const dx = til.midt.x - fraMidt.x
        const dy = til.midt.y - fraMidt.y
        const flyttetYtre = hull.ytre.map((p) => ({ x: p.x + dx, y: p.y + dy }))
        return { ...o, punkter: hvittUtenfor(indre, boks([...hull.ytre, ...flyttetYtre, ...ytre, ...indre])) }
      }
      return { ...o, punkter: på[i]!.map(flytt) }
    }
    // Det minste hvite feltet objektet ligger inni, bestemmer; ellers det selv.
    const rundt = bakgrunner
      .filter((g) => g !== b && innenfor(b, g))
      .sort((a, c) => (a.u1 - a.u0) * (a.v1 - a.v0) - (c.u1 - c.u0) * (c.v1 - c.v0))[0]
    const { du, dv } = egen(rundt ?? b)
    return { ...o, punkter: på[i]!.map((q) => iKartet(q.u + du, q.v + dv)) }
  })
}

const likt = (a: number, b: number) => Math.abs(a - b) < 1e-6

/**
 * Arrangementet med layouten som vises i løypa (eller delen) lagt på `ark`.
 * Objekter som er lagt ut på et annet ark — i en annen målestokk eller på et
 * ark av en annen størrelse — flyttes dit og merkes med det nye; resten står
 * som de er. Gir det samme arrangementet tilbake når ingenting flyttes.
 */
export function layoutPåArket(
  event: EventData,
  løypeId: string | null,
  del: Delvalg | null | undefined,
  ark: Arkplass,
  standard: number,
  /** Kartet dreies på arket: hvite felt man har tegnet selv, følger da kartet, se `kartfaste`. */
  dreid = false,
): EventData {
  if (!event.objekter?.length) return event
  const vises = objekterIVisningen(event.objekter, løypeId, del)
  const synlige = new Set(vises.map((o) => o.id))
  // Løypas egne hvite felt i terrenget ligger på kartet, ikke på arket.
  const påKartet = kartfaste(vises, løypeId, { dreid })
  // Objektene som skal flyttes, gruppert etter arket de er lagt ut på: det
  // som er lagt ut sammen, flyttes sammen.
  const grupper = new Map<string, { fra: Papirplass; til: Papirplass; ider: string[] }>()
  for (const o of event.objekter) {
    if (!synlige.has(o.id) || påKartet.has(o.id)) continue
    const målestokk = layoutmålestokk(o, event, standard)
    const papir = o.ark ?? ark.vanligPapir ?? ark.papir
    const tilPapir = ark.papir ?? papir
    // Midten av arket objektet er lagt ut på. Layouten står fast på papiret,
    // så et flyttet ark tar den med seg, og kartet glir under. Uten merke
    // står objektet der det er lagt ut på dette arket — eller der arket stod
    // før det ble flyttet i utskriften.
    const fraMidt = o.arkmidt ?? ark.lagtVed ?? ark.midt
    if (
      likt(fraMidt.x, ark.midt.x) &&
      likt(fraMidt.y, ark.midt.y) &&
      likt(målestokk, ark.målestokk) &&
      (!papir || !tilPapir || (likt(papir.bredde, tilPapir.bredde) && likt(papir.høyde, tilPapir.høyde)))
    ) {
      continue
    }
    // Uten kjent ark er det bare målestokken som endres; et tenkt ark på 1 mm
    // gir ren skalering om midten.
    const fraPapir = papir ?? { bredde: 1, høyde: 1 }
    const nøkkel = `${målestokk}|${fraPapir.bredde}|${fraPapir.høyde}|${fraMidt.x}|${fraMidt.y}`
    let g = grupper.get(nøkkel)
    if (!g) {
      g = {
        fra: { midt: fraMidt, kartmålestokk: ark.kartmålestokk, målestokk, papir: fraPapir },
        til: { midt: ark.midt, kartmålestokk: ark.kartmålestokk, målestokk: ark.målestokk, papir: tilPapir ?? fraPapir },
        ider: [],
      }
      grupper.set(nøkkel, g)
    }
    g.ider.push(o.id)
  }
  if (grupper.size === 0) return event

  const nye = new Map<string, Kartobjekt>()
  for (const g of grupper.values()) {
    const ider = new Set(g.ider)
    const flyttet = flyttTilArk(
      event.objekter.filter((o) => ider.has(o.id)),
      g.fra,
      g.til,
    )
    for (const o of flyttet) {
      nye.set(o.id, {
        ...o,
        målestokk: ark.målestokk,
        ...(ark.papir || o.ark ? { ark: { bredde: g.til.papir.bredde, høyde: g.til.papir.høyde } } : {}),
        ...(o.arkmidt ? { arkmidt: { ...ark.midt } } : {}),
      })
    }
  }
  return { ...event, objekter: event.objekter.map((o) => nye.get(o.id) ?? o) }
}
