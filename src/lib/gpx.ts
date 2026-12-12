import { KIND_LABEL, kortKode, posisjon, visningskode } from './control'
import { describeControl } from './iof'
import { mmToWgs84 } from './geo'
import { fileNameSafe, medDato } from './revisions'
import type { Control, ControlKind, ControlStatus, Georef } from './types'

/**
 * GPX-eksport av postene, til en GPS-klokke eller en håndholdt GPS.
 *
 * Appen er laget for å bli brukt med kartet i hånda, men den som setter ut
 * poster i ukjent terreng har ofte klokka som eneste hjelpemiddel mellom
 * postene — og en klokke leser ikke et orienteringskart. Et veipunkt per post,
 * med koden som navn og postbeskrivelsen som detalj, gir klokka nok til å
 * navigere dit, og til at den som står der kan se at det er riktig post.
 *
 * Eksporten krever at kartet er georeferert eller kalibrert. Uten det finnes
 * det ingen kobling fra kartmillimeter til breddegrad, og et veipunkt uten
 * riktig posisjon er verre enn ingen fil: klokka sier fortsatt «120 m igjen».
 */

/** Et veipunkt slik det blir stående i fila. */
export interface GpxPunkt {
  lat: number
  lon: number
  /** Navnet klokka viser i lista. Postkoden, eller S/M for start og mål. */
  navn: string
  /** Postbeskrivelsen som lesbar tekst. */
  beskrivelse: string
  /** Notatet fra felt, når det finnes. */
  notat?: string
  kind: ControlKind
}

/**
 * Garmins symbolnavn for veipunkter.
 *
 * Navnene er de klassiske fra Garmins veipunktbibliotek. Enheter som ikke
 * kjenner dem igjen faller tilbake på standardsymbolet framfor å avvise fila,
 * så det koster ingenting å ta dem med — og på en klokke som støtter dem er
 * grønt start og rødt mål verdt et blikk.
 */
const SYMBOL: Record<ControlKind, string> = {
  start: 'Flag, Green',
  normal: 'Flag, Blue',
  finish: 'Flag, Red',
  'crossing-point': 'Flag, Blue',
  'map-exchange': 'Flag, Blue',
  'map-issue': 'Flag, Blue',
}

/**
 * Postene som veipunkter, i den rekkefølgen de står i lista.
 *
 * Koden, beskrivelsen og posisjonen leses gjennom statusen, slik resten av
 * appen gjør det: er ringen flyttet i felt eller koden rettet på stedet, er det
 * dét som skal ut i klokka. Fila skal peke på posten som faktisk henger der.
 */
export function gpxPunkter(
  controls: Control[],
  statuses: Map<string, ControlStatus>,
  georef: Georef,
): GpxPunkt[] {
  return controls.map((control) => {
    const status = statuses.get(control.id)
    const p = posisjon(control, status)
    const { lat, lon } = mmToWgs84(georef, p.x, p.y)
    return {
      lat,
      lon,
      navn: kortKode(control, status),
      beskrivelse: beskrivelseFor(control, status),
      kind: control.kind,
    }
  })
}

/**
 * Teksten som følger veipunktet.
 *
 * Postkoden står allerede i navnet, men navnefeltet er det eneste mange klokker
 * viser i lista — og der kortes det ofte av. Beskrivelsen får derfor rollen den
 * har på beskrivelsesarket: den forteller hva man skal se etter når man er
 * framme. Rollen tas med for start, mål og de andre spesialpostene, som ellers
 * bare ville hett «S» og «M» uten noe mer.
 */
function beskrivelseFor(control: Control, status?: ControlStatus): string {
  const tekst = describeControl(
    status?.descriptions ?? control.descriptions,
    control.kind,
  )
  const kode = visningskode(control, status)
  // En vanlig post med kode har koden i navnet; å gjenta den her ville stjålet
  // plass fra beskrivelsen på en liten skjerm.
  if (control.kind === 'normal' && kode) return tekst
  const rolle = KIND_LABEL[control.kind]
  return tekst.toLowerCase().startsWith(rolle.toLowerCase())
    ? tekst
    : `${rolle} – ${tekst}`
}

export interface GpxMeta {
  /** Navnet på fila slik det står i metadataene, f.eks. arrangementets tittel. */
  navn: string
  /** Tidspunktet fila ble laget, som ISO-streng. */
  tid: string
}

/** Bygger GPX 1.1-dokumentet. */
export function byggGpx(punkter: GpxPunkt[], meta: GpxMeta): string {
  const wpt = punkter.map((p) => {
    const felt = [
      `      <name>${xml(p.navn)}</name>`,
      p.notat ? `      <cmt>${xml(p.notat)}</cmt>` : null,
      `      <desc>${xml(p.beskrivelse)}</desc>`,
      `      <sym>${xml(SYMBOL[p.kind])}</sym>`,
      `      <type>${xml(KIND_LABEL[p.kind])}</type>`,
    ].filter((l): l is string => l !== null)
    // Sju desimaler er rundt en centimeter. Mer ville vært å late som om
    // kalibreringen er nøyaktigere enn den er, mindre ville flyttet posten.
    return (
      `    <wpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(7)}">\n` +
      `${felt.join('\n')}\n` +
      `    </wpt>`
    )
  })

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="O-løyper"',
    '     xmlns="http://www.topografix.com/GPX/1/1"',
    '     xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"',
    '     xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd">',
    '  <metadata>',
    `    <name>${xml(meta.navn)}</name>`,
    `    <time>${xml(meta.tid)}</time>`,
    '  </metadata>',
    ...wpt,
    '</gpx>',
    '',
  ].join('\n')
}

/** Tegn som ikke kan stå fritt i XML-innhold eller i en attributt. */
function xml(tekst: string): string {
  return tekst
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Filnavnet eksporten får.
 *
 * Bygd som filnavnene i versjonsdialogen — dato, arrangement, hva det er — så
 * en nedlastingsmappe med flere arrangementer fortsatt sorterer seg selv.
 * Løypenavnet kommer med når eksporten gjelder én løype, ellers ville to
 * eksporter fra samme arrangement overskrevet hverandre.
 */
export function gpxFilnavn(
  event: { eventDate: string; title: string },
  løypeNavn?: string,
): string {
  const hva = løypeNavn ? `poster ${fileNameSafe(løypeNavn)}` : 'poster'
  return `${medDato(event.eventDate, fileNameSafe(event.title))} ${hva}.gpx`
}
