// Endelsene står med vilje: serveren importerer denne fila rett i Node.
import { allePostIderILøype } from './gafling.ts'
import { klyperFraAttributt } from './klypeo.ts'
import type { Course, EventData } from './types.ts'

/**
 * Lenker til enkelte løyper: til en løypekontrollør, eller bare til å se på.
 *
 * Delingsnøkkelen gir hele arrangementet. En gjestelenke gir bare løypene
 * eieren har krysset av, og serveren siler alt den sender ut — løypefila,
 * løypene i versjonene, poststatusen og kommentarene — så det som ikke er med,
 * aldri når enheten til den som har lenka. Appen skjuler i tillegg det som ikke
 * gjelder en gjest, men det er pynt: grensen går på serveren.
 *
 * Lenka har samme form som en delingsnøkkel og brukes på samme sted i
 * adressene (`/api/events/:kode/…`). Å kunne den er hele innloggingen, så en
 * kontrollør utenfor laget slipper passord og Eventor. Den røper ikke
 * arrangementets egen nøkkel, som ville gitt alt.
 */

/**
 * - `visning`: se løypene og skrive dem ut
 * - `kontroll`: i tillegg kommentere, og se og føre status på postene i løypene
 */
export type Lenkemodus = 'visning' | 'kontroll'

export const LENKEMODUSER: readonly Lenkemodus[] = ['kontroll', 'visning']

export const MODUSNAVN: Record<Lenkemodus, string> = {
  visning: 'Visning',
  kontroll: 'Løypekontroll',
}

export const MODUSFORKLARING: Record<Lenkemodus, string> = {
  visning: 'Ser løypene og kan skrive dem ut.',
  kontroll:
    'Ser løypene, skriver dem ut, kommenterer og fører status på postene i dem. Ser bare sine egne kommentarer.',
}

export function lesLenkemodus(verdi: unknown): Lenkemodus | null {
  return verdi === 'visning' || verdi === 'kontroll' ? verdi : null
}

/**
 * En løype lenka gjelder. Navnet står ved siden av id-en: får løypa ny id i en
 * ny versjon (en løypefil fra et annet program), finnes den igjen på navnet.
 */
export interface Lenkeløype {
  id: string
  navn: string
}

/** En gjestelenke slik eieren ser den. */
export interface Gjestelenke {
  id: string
  /** Nøkkelen i lenka. Står her så eieren kan kopiere lenka igjen. */
  nøkkel: string
  /** Hvem lenka er til: «Kari (kontrollør)». */
  navn: string
  modus: Lenkemodus
  løyper: Lenkeløype[]
  opprettet: number
  sistBrukt: number | null
}

/** Det gjesten selv får vite, gjennom `MinTilgang.gjest`. */
export interface Gjestetilgang {
  modus: Lenkemodus
  navn: string
  /**
   * Lenka er fra «Se sporene» på resultatsida til et klokkeløp: den gir
   * sporene i løpet, og appen åpner i avspillingen.
   */
  løp?: boolean
}

/**
 * Id-ene i arrangementet til løypene lenka gjelder. Id-en går foran navnet;
 * en løype som ikke finnes på noen av delene, er borte og gir ingenting.
 */
export function løypeIder(courses: readonly Pick<Course, 'id' | 'name'>[], valgte: readonly Lenkeløype[]): Set<string> {
  const påId = new Set(courses.map((c) => c.id))
  const ut = new Set<string>()
  for (const v of valgte) {
    if (påId.has(v.id)) {
      ut.add(v.id)
      continue
    }
    const navn = v.navn.trim().toLowerCase()
    const treff = navn ? courses.find((c) => c.name.trim().toLowerCase() === navn) : undefined
    if (treff) ut.add(treff.id)
  }
  return ut
}

/**
 * Løypelista med bare de valgte løypene, postene de bruker, strekkene mellom
 * dem og påtrykket og layouten som står i dem.
 *
 * Påtrykk uten løypeliste står i alle løyper, og blir med. Det som bare står i
 * «Alle poster» (løype `0`), blir ikke med: den visningen har ikke gjesten.
 */
export function silArrangement(event: EventData, beholdt: ReadonlySet<string>): EventData {
  const courses = event.courses.filter((c) => beholdt.has(c.id))
  const poster = new Set(
    courses.flatMap(allePostIderILøype),
  )
  const iLøypene = <T extends { løyper?: string[]; deler?: Record<string, number[]> }>(
    ting: T,
  ): T | null => {
    if (!ting.løyper || ting.løyper.length === 0) return ting
    const løyper = ting.løyper.filter((id) => beholdt.has(id))
    if (løyper.length === 0) return null
    const ut: T = { ...ting, løyper }
    if (ting.deler) {
      const deler = Object.fromEntries(
        Object.entries(ting.deler).filter(([id]) => beholdt.has(id)),
      )
      if (Object.keys(deler).length > 0) ut.deler = deler
      else delete ut.deler
    }
    return ut
  }

  const ut: EventData = {
    ...event,
    controls: event.controls.filter((c) => poster.has(c.id)),
    courses,
  }
  if (event.legs) {
    ut.legs = event.legs.filter(
      (l) =>
        poster.has(l.fromId) &&
        poster.has(l.toId) &&
        (l.courseId === undefined || beholdt.has(l.courseId)),
    )
  }
  if (event.veivalg) {
    ut.veivalg = event.veivalg.filter(
      (v) =>
        poster.has(v.fromId) &&
        poster.has(v.toId) &&
        (v.courseId === undefined || beholdt.has(v.courseId)),
    )
  }
  if (event.symboler) {
    ut.symboler = event.symboler.flatMap((s) => iLøypene(s) ?? [])
  }
  if (event.objekter) {
    ut.objekter = event.objekter.flatMap((o) => iLøypene(o) ?? [])
  }
  return ut
}

/** Post-id-ene i løypene, slik appen navngir dem (`pp:11`). */
export function posterILøypene(event: EventData): Set<string> {
  return new Set(
    event.courses.flatMap(allePostIderILøype),
  )
}

// --- Purple Pen-fila --------------------------------------------------------
//
// Serveren har ingen XML-parser, og trenger ingen: en .ppen er en flat liste av
// elementer under rota (`event`, `control`, `course`, `course-control`, `leg`,
// `special-object`), som peker på hverandre med id-er. Silingen finner hvert
// element på øverste nivå, følger pekerne fra løypene som skal med, og klipper
// ut resten. Teksten i elementene som blir stående, røres ikke.

interface Toppelement {
  navn: string
  /** Attributtene på starttaggen. */
  attr: Record<string, string>
  fra: number
  til: number
}

const MERKNAD = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<![A-Za-z][^>]*>/y
const TAGG =
  /<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y
const ATTR = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g

function attributter(tekst: string): Record<string, string> {
  const ut: Record<string, string> = {}
  for (const m of tekst.matchAll(ATTR)) ut[m[1]] = m[2] ?? m[3] ?? ''
  return ut
}

/** Elementene rett under rota, med hvor de står i teksten. */
function toppelementer(xml: string): Toppelement[] {
  const ut: Toppelement[] = []
  let dybde = 0
  let åpent: Toppelement | null = null
  let i = 0
  while (true) {
    const neste = xml.indexOf('<', i)
    if (neste < 0) break
    MERKNAD.lastIndex = neste
    const merknad = MERKNAD.exec(xml)
    if (merknad) {
      i = MERKNAD.lastIndex
      continue
    }
    TAGG.lastIndex = neste
    const tagg = TAGG.exec(xml)
    if (!tagg) throw new Error('Løypefila kunne ikke leses.')
    i = TAGG.lastIndex
    const [, slutt, navn, attr, tom] = tagg
    if (slutt) {
      dybde--
      if (dybde === 1 && åpent) {
        åpent.til = i
        ut.push(åpent)
        åpent = null
      }
      if (dybde < 0) throw new Error('Løypefila kunne ikke leses.')
      continue
    }
    if (dybde === 1) {
      const el = { navn, attr: attributter(attr), fra: neste, til: i }
      if (tom) ut.push(el)
      else åpent = el
    }
    if (!tom) dybde++
  }
  if (dybde !== 0) throw new Error('Løypefila kunne ikke leses.')
  return ut
}

/** Verdiene av attributtet `navn` i alle taggene i teksten. */
function pekere(tekst: string, navn: string): string[] {
  const re = new RegExp(`\\s${navn}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'g')
  return [...tekst.matchAll(re)].map((m) => m[1] ?? m[2] ?? '')
}

/**
 * Løypefila med bare løypene `beholdt` (id-ene i fila), postene og strekkene
 * de bruker, og spesialobjektene som står i dem.
 *
 * Et spesialobjekt med løypeliste får lista kortet ned til løypene som er med,
 * og faller bort når ingen er igjen. Et uten løypeliste står i alle løyper, og
 * blir med.
 */
export function silPpen(xml: string, beholdt: ReadonlySet<string>): string {
  const elementer = toppelementer(xml)
  const tekst = (el: Toppelement) => xml.slice(el.fra, el.til)

  const løyper = elementer.filter((el) => el.navn === 'course' && beholdt.has(el.attr.id ?? ''))
  const ledd = new Map(
    elementer.filter((el) => el.navn === 'course-control').map((el) => [el.attr.id ?? '', el]),
  )

  // Leddene løypene når: `first`, `next`, greinene i en gafling og enden av den.
  const nådd = new Set<string>()
  const kø = løyper.flatMap((el) => [...pekere(tekst(el), 'course-control')])
  while (kø.length > 0) {
    const id = kø.pop()!
    if (nådd.has(id)) continue
    const el = ledd.get(id)
    if (!el) continue
    nådd.add(id)
    const t = tekst(el)
    kø.push(...pekere(t.slice(t.indexOf('>')), 'course-control'), ...pekere(t, 'variation-end'))
  }
  const poster = new Set(
    [...nådd].map((id) => ledd.get(id)!.attr.control ?? '').filter(Boolean),
  )
  // Ekstrapostene i klype-O har ikke noe ledd: de står i et attributt på løypa.
  for (const el of løyper) {
    for (const k of klyperFraAttributt(el.attr['layout-clothespins'])) poster.add(k.ekstra)
  }

  const erstatt = new Map<Toppelement, string | null>()
  for (const el of elementer) {
    switch (el.navn) {
      case 'course':
        if (!beholdt.has(el.attr.id ?? '')) erstatt.set(el, null)
        break
      case 'course-control':
        if (!nådd.has(el.attr.id ?? '')) erstatt.set(el, null)
        break
      case 'control':
        if (!poster.has(el.attr.id ?? '')) erstatt.set(el, null)
        break
      case 'leg':
        if (!poster.has(el.attr['start-control'] ?? '') || !poster.has(el.attr['end-control'] ?? '')) {
          erstatt.set(el, null)
        }
        break
      case 'special-object': {
        const t = tekst(el)
        if (!/<courses[\s>/]/.test(t)) break
        let igjen = 0
        const ny = t.replace(
          /<course\s[^>]*?\bcourse\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*?(?:\/>|>\s*<\/course>)/g,
          (hele, a?: string, b?: string) => {
            const id = a ?? b ?? ''
            if (beholdt.has(id)) {
              igjen++
              return hele
            }
            return ''
          },
        )
        erstatt.set(el, igjen > 0 ? ny : null)
        break
      }
    }
  }

  let ut = ''
  let i = 0
  for (const el of elementer) {
    if (!erstatt.has(el)) continue
    const ny = erstatt.get(el)
    // Tar med innrykket foran et element som fjernes, så fila ikke fylles av tomme linjer.
    let fra = el.fra
    if (ny === null) {
      while (fra > i && /[ \t]/.test(xml[fra - 1])) fra--
      if (fra > i && xml[fra - 1] === '\n') fra--
      if (fra > i && xml[fra - 1] === '\r') fra--
    }
    ut += xml.slice(i, fra) + (ny ?? '')
    i = el.til
  }
  return ut + xml.slice(i)
}
