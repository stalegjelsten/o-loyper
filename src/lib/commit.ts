// Endelsene står med vilje: serveren leser denne fila rett av Node, som ikke
// gjetter seg til `.ts` slik byggverktøyet gjør. Se `server/tsconfig.json`.
import { endretKode, erEndretBeskrivelse, erFlyttet, posisjon } from './control.ts'
import { legNøkkel, legOppslag, strekklengdeMm } from './legs.ts'
import { symbolText } from './iof.ts'
import type {
  Control,
  ControlStatus,
  DescriptionEntry,
  EventData,
} from './types'

/**
 * Feltendringer skrevet inn i løypa som en ny versjon.
 *
 * Rettelser gjort i skogen lever på statusen, ikke på løypa: en ring dratt dit
 * posten faktisk står, en postkode rettet til den som henger på enheten, en
 * beskrivelse som ikke stemte. Det er riktig sted mens man er ute — statusen
 * spres til laget med én gang, uten at noen må laste opp en fil på en telefon
 * med halv strek dekning.
 *
 * Men løypa selv blir liggende med det løypeleggeren opprinnelig tegnet, og da
 * er det ingen som kan si om «flyttet 40 m» er noe som er gjort eller noe som
 * gjenstår. Å lage en versjon av endringene løfter dem inn i løypa: en ny
 * revisjon der ringene står der de står, kodene er de som henger i skogen, og
 * beskrivelsene er dem som gjelder. Derfra kan versjonen sammenliknes,
 * navngis og forklares som alle andre versjoner.
 *
 * To ting blir med vilje stående etter en slik versjon:
 *
 * **Overstyringene på statusen.** De slettes ikke. En annen i laget kan fortsatt
 * ha den gamle løypa — den nye versjonen er ikke nødvendigvis kommet dit ennå —
 * og statusen er det eneste som når fram med én gang, så en sletting ville tatt
 * rettelsen fra dem. I stedet blir overstyringene liggende og peker nå på samme
 * sted som løypa selv, og da regnes de ikke lenger som en endring, se `erFlyttet`
 * i control.ts.
 *
 * **Avkryssingen.** En post som er satt ut og kontrollert, er fortsatt satt ut
 * og kontrollert etter at posisjonen er skrevet inn i fila. Den nye versjonen
 * beskriver det som står i skogen; den ber ingen om å gå ut igjen.
 *
 * En versjon lages aldri av rettelsene alene: de skrives samtidig inn i den
 * opplastede løypefila, slik at versjonen kan lastes ned i sitt eget format og
 * åpnes i Purple Pen eller OCAD, se lib/tilbakeskriving.ts. Uten det ville
 * appen blitt et sidespor løypeleggeren måtte skrive av manuelt.
 */

export type FeltendringArt = 'flyttet' | 'kode' | 'beskrivelse'

/** Én post med rettelser som ennå ikke står i løypa. */
export interface Feltendring {
  controlId: string
  /** Koden posten vises med nå, til lister og overskrifter. */
  label: string
  arter: FeltendringArt[]
  /** Hvor langt ringen er flyttet, i meter i terrenget. */
  movedM?: number
  /** Koden løypefila har, når den er rettet. */
  fraKode?: string
  tilKode?: string
  /** Kolonnene i beskrivelsen som er endret, som «D: kolle → tue». */
  beskrivelser?: string[]
  by?: string
  at?: string
}

/**
 * Rettelsene som ikke er skrevet inn i løypa ennå.
 *
 * Rekkefølgen er den samme som i versjonsdialogen ellers: det som er flyttet
 * krever mest av den som leser, og står øverst.
 */
export function feltendringer(
  event: EventData,
  statuses: Map<string, ControlStatus>,
): Feltendring[] {
  const endringer: Feltendring[] = []

  for (const control of event.controls) {
    const status = statuses.get(control.id)
    if (!status) continue

    const flyttet = erFlyttet(control, status)
    const fraKode = endretKode(control, status)
    const beskrivelse = erEndretBeskrivelse(control, status)
    if (!flyttet && !fraKode && !beskrivelse) continue

    const arter: FeltendringArt[] = []
    if (flyttet) arter.push('flyttet')
    if (fraKode) arter.push('kode')
    if (beskrivelse) arter.push('beskrivelse')

    const p = posisjon(control, status)
    endringer.push({
      controlId: control.id,
      label: status.code ?? control.code ?? navn(control),
      arter,
      movedM: flyttet
        ? (Math.hypot(p.x - control.x, p.y - control.y) * event.mapScale) / 1000
        : undefined,
      fraKode,
      tilKode: fraKode ? status.code : undefined,
      beskrivelser: beskrivelse
        ? beskrivelsesendringer(control.descriptions, status.descriptions ?? [])
        : undefined,
      by: status.by,
      at: status.at,
    })
  }

  return endringer.sort(sorter)
}

/**
 * Statusene, avgrenset til postene som skal med i versjonen.
 *
 * Løypeleggeren plukker selv hvilke rettelser som skal skrives inn: noen er
 * riktige og skal inn i løypa, andre er noe en i laget mente en fredag kveld og
 * som skal ses på først. En post som ikke er plukket, har for resten av
 * versjonsarbeidet ingen status i det hele tatt — da faller både posisjonen,
 * koden og beskrivelsen tilbake på det fila sier, uten at noen av funksjonene
 * under trenger å vite at et utvalg er gjort.
 *
 * Det som blir liggende, slettes ikke. Rettelsen står fortsatt på statusen og er
 * fortsatt spredt til laget, og kan tas med i en senere versjon.
 */
export function bareValgte(
  statuses: Map<string, ControlStatus>,
  valgte: ReadonlySet<string>,
): Map<string, ControlStatus> {
  return new Map([...statuses].filter(([id]) => valgte.has(id)))
}

/** Kolonnene som er endret, som lesbare linjer: «D: kolle → tue». */
function beskrivelsesendringer(
  fila: DescriptionEntry[],
  felt: DescriptionEntry[],
): string[] {
  const førPerBoks = new Map(fila.map((d) => [d.box, d]))
  const etterPerBoks = new Map(felt.map((d) => [d.box, d]))
  const bokser = [...new Set([...førPerBoks.keys(), ...etterPerBoks.keys()])]

  return bokser
    .filter((box) => {
      const a = førPerBoks.get(box)
      const b = etterPerBoks.get(box)
      return a?.ref !== b?.ref || a?.text !== b?.text
    })
    .sort((a, b) => a.localeCompare(b))
    .map(
      (box) =>
        `${box}: ${lesbar(førPerBoks.get(box))} → ${lesbar(etterPerBoks.get(box))}`,
    )
}

function lesbar(entry: DescriptionEntry | undefined): string {
  if (!entry) return '–'
  return symbolText(entry) || entry.ref || '–'
}

/** Det som flytter en ring i terrenget veier tyngst, som i versjonsdiffen. */
function sorter(a: Feltendring, b: Feltendring): number {
  const vekt = (e: Feltendring) => (e.arter.includes('flyttet') ? 0 : 1)
  const orden = vekt(a) - vekt(b)
  if (orden !== 0) return orden
  if (a.movedM !== undefined && b.movedM !== undefined) {
    return b.movedM - a.movedM
  }
  return a.label.localeCompare(b.label, 'nb', { numeric: true })
}

/**
 * Løypa slik den ville sett ut om alle feltrettelsene gikk inn i den.
 *
 * Postene får posisjonen, koden og beskrivelsen de har i felt. Løypelengdene
 * regnes om for de løypene som har fått en post flyttet — en post flyttet
 * hundre meter gjør løypa en annen lengde enn den som står i fila, og lengden
 * er det første løperne ser.
 *
 * Strekkene røres ikke. Knekkpunktene ligger i kartkoordinater og hører til
 * terrenget mellom postene, ikke til postene: en ring flyttet noen meter gjør
 * ikke at knekken utenom det forbudte området skal flyttes med.
 *
 * Merk at dette er *forventningen*, ikke versjonen. Versjonen leses ut av fila
 * som faktisk ble skrevet, se `Tilbakeskrevet` i lib/tilbakeskriving.ts — en
 * kode fila ikke kunne ta, står her, men ikke der. Forventningen er likevel til
 * nytte akkurat i den forskjellen: den forteller hvor hver post var ment å
 * havne, og er derfor det fila kan holdes opp mot når feltarbeidet skal finne
 * postene sine igjen under nye navn. Se `lagVersjonAvEndringer` i App.tsx.
 *
 * Id-ene beholdes med vilje. En post som fikk ny kode heter noe nytt i fila,
 * men her skal den stå med det gamle navnet — det er nettopp fra det navnet
 * feltarbeidet skal kobles.
 */
export function medFeltendringer(
  event: EventData,
  statuses: Map<string, ControlStatus>,
): EventData {
  const flyttede = new Set<string>()

  const controls = event.controls.map((control) => {
    const status = statuses.get(control.id)
    if (!status) return control

    if (erFlyttet(control, status)) flyttede.add(control.id)
    const p = posisjon(control, status)

    return {
      ...control,
      x: p.x,
      y: p.y,
      code: status.code ?? control.code,
      descriptions: status.descriptions ?? control.descriptions,
    }
  })

  return {
    ...event,
    controls,
    courses: medNyeLengder({ ...event, controls }, flyttede),
  }
}

/** Løypene, med lengden regnet om der en post er flyttet. */
function medNyeLengder(event: EventData, flyttede: Set<string>) {
  if (flyttede.size === 0) return event.courses
  const byId = new Map(event.controls.map((c) => [c.id, c]))

  return event.courses.map((course) => {
    if (!course.controlIds.some((id) => flyttede.has(id))) return course

    const oppslag = legOppslag(event.legs ?? [], course.id)
    let mm = 0
    for (let i = 1; i < course.controlIds.length; i++) {
      const a = byId.get(course.controlIds[i - 1])
      const b = byId.get(course.controlIds[i])
      if (!a || !b) continue
      mm += strekklengdeMm(a, b, oppslag.get(legNøkkel(a.id, b.id)))
    }
    return { ...course, lengthM: Math.round((mm * event.mapScale) / 1000) }
  })
}

/** Én linje som oppsummerer hva en versjon av feltendringene inneholder. */
export function oppsummerFeltendringer(endringer: Feltendring[]): string {
  if (endringer.length === 0) return 'Ingen endringer å ta med'
  const antall = (art: FeltendringArt) =>
    endringer.filter((e) => e.arter.includes(art)).length

  const deler: string[] = []
  const flyttet = antall('flyttet')
  const koder = antall('kode')
  const beskrivelser = antall('beskrivelse')

  if (flyttet) deler.push(`${flyttet} flyttet`)
  if (koder) deler.push(`${koder} med ny kode`)
  if (beskrivelser) deler.push(`${beskrivelser} med ny beskrivelse`)
  return deler.join(' · ')
}

/**
 * Forslag til forklaringen som følger versjonen.
 *
 * Notatet er det de andre i laget leser for å skjønne hva som skjedde, og et
 * forslag er lettere å rette enn et tomt felt er å fylle.
 */
export function forslagTilNotat(endringer: Feltendring[]): string {
  const flyttet = endringer.filter((e) => e.arter.includes('flyttet'))
  const koder = endringer.filter((e) => e.arter.includes('kode'))
  const deler: string[] = []
  if (flyttet.length > 0) {
    deler.push(`Flyttet ${flyttet.map((e) => e.label).join(', ')} etter befaring`)
  }
  if (koder.length > 0) {
    deler.push(`ny kode på ${koder.map((e) => e.label).join(', ')}`)
  }
  return deler.join(' · ')
}

function navn(control: Control): string {
  if (control.kind === 'start') return 'Start'
  if (control.kind === 'finish') return 'Mål'
  return control.id
}
