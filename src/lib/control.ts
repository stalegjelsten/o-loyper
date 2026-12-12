import type { Control, ControlKind, ControlStatus, Punkt } from './types'

/** Postens rolle, som norsk ord. */
export const KIND_LABEL: Record<ControlKind, string> = {
  start: 'Start',
  normal: 'Post',
  finish: 'Mål',
  'crossing-point': 'Passeringspunkt',
  'map-exchange': 'Kartbytte',
  'map-issue': 'Kartutdeling',
}

/**
 * Koden posten skal vises med.
 *
 * Er koden endret i felt, er det den som gjelder — løypefila sier hva som var
 * planen, mens statusen sier hva som faktisk henger i skogen.
 */
export function visningskode(
  control: Control,
  status?: ControlStatus,
): string | undefined {
  return status?.code ?? control.code
}

/** Kort merkelapp til lister og ringer: koden, eller S/M for start og mål. */
export function kortKode(
  control: Control,
  status?: ControlStatus,
  nr = 1,
): string {
  const kode = visningskode(control, status)
  if (kode) return kode
  // Start og mål heter S1 og F1 når fila ikke sier noe annet. Det er kodene
  // løypeprogrammene selv bruker, og de er korte nok til å stå i en
  // kodekolonne — «Start» og «Mål» ville vært det bredeste i en tabell full av
  // tresifrede tall. De andre spesialpostene har ingen slik konvensjon, og står
  // med ordet sitt: uten det ville raden vært en tom celle.
  if (control.kind === 'start') return `S${nr}`
  if (control.kind === 'finish') return `F${nr}`
  return KIND_LABEL[control.kind]
}

/**
 * Løpenummeret hver start og hvert mål får når fila ikke gir dem en kode.
 *
 * Teller per rolle, i den rekkefølgen postene står. De aller fleste
 * arrangementer har én start og ett mål, og da er svaret alltid 1 — derfor er
 * det `kortKode` sitt standardvalg. Nummereringen er til for løpet som har to
 * starter, og den hører hjemme der alle postene står under hverandre og to like
 * koder ville vært til å ta feil av.
 */
export function spesialnumre(controls: Control[]): Map<string, number> {
  const brukt = new Map<Control['kind'], number>()
  const numre = new Map<string, number>()
  for (const c of controls) {
    if (c.kind !== 'start' && c.kind !== 'finish') continue
    const n = (brukt.get(c.kind) ?? 0) + 1
    brukt.set(c.kind, n)
    numre.set(c.id, n)
  }
  return numre
}

/** Om koden er overstyrt i felt, og i så fall hva løypefila sa. */
export function endretKode(
  control: Control,
  status?: ControlStatus,
): string | undefined {
  if (!status?.code || status.code === control.code) return undefined
  return control.code ?? '(ingen)'
}

/** Der ringen står nå: den justerte posisjonen når den finnes, ellers filas. */
export function posisjon(control: Control, status?: ControlStatus): Punkt {
  return status?.adjusted ?? { x: control.x, y: control.y }
}

/**
 * Hvor grovt avstander måles når postene sorteres etter dem.
 *
 * GPS-en i en telefon treffer sjelden bedre enn 5–15 meter under trekronene,
 * og posisjonen hopper litt for hver avlesing. Sorterte vi på metertallet
 * direkte, ville to poster som står omtrent like langt unna bytte plass i lista
 * flere ganger i minuttet — og den som står med hansker og skal treffe en rad,
 * ville bomme. Ti meter er grovere enn støyen og finere enn noe man bryr seg om
 * når man velger neste post.
 */
const SORTERINGSOPPLØSNING_M = 10

/**
 * Postene sortert etter avstand fra der du står, nærmest først.
 *
 * Uten kalibrering eller GPS-fiks finnes det ingen avstander, og da er løypas
 * egen rekkefølge et bedre svar enn en vilkårlig omstokking. Poster som mangler
 * avstand havner sist framfor å bli borte — de skal fortsatt kunne krysses av.
 *
 * Rekkefølgen fra lista brukes som skillekriterium når to poster ender i samme
 * avstandstrinn. Da ligger de i løypas rekkefølge innbyrdes, og lista står
 * stille så lenge man ikke flytter seg.
 */
export function sorterEtterAvstand(
  controls: Control[],
  avstandTil?: (control: Control) => number | null,
): Control[] {
  if (!avstandTil) return controls

  const målt = controls.map((control, i) => {
    const m = avstandTil(control)
    return {
      control,
      i,
      trinn: m === null ? null : Math.round(m / SORTERINGSOPPLØSNING_M),
    }
  })
  if (målt.every((p) => p.trinn === null)) return controls

  return målt
    .sort((a, b) => {
      if (a.trinn === null) return b.trinn === null ? a.i - b.i : 1
      if (b.trinn === null) return -1
      return a.trinn - b.trinn || a.i - b.i
    })
    .map((p) => p.control)
}

/**
 * Hundredels millimeter er under det både OCAD og Purple Pen lagrer, og godt
 * under det noen kan dra en ring med en finger. To punkter så nær hverandre er
 * samme punkt.
 */
const SAMME_STED_MM = 0.005

/**
 * Om ringen er flyttet fra der løypefila har den.
 *
 * Sammenlikner posisjoner framfor bare å se om `adjusted` finnes. Forskjellen
 * merkes etter at feltendringene er skrevet inn i en ny løypeversjon: da står
 * overstyringen igjen på statusen — den kan ikke slettes, for en annen i laget
 * kan fortsatt ha den gamle løypa, og statusen er det eneste som når fram med én
 * gang — men den peker nå på samme sted som løypa selv. Da er posten ikke flyttet
 * lenger, og skal ikke merkes som det.
 */
export function erFlyttet(control: Control, status?: ControlStatus): boolean {
  if (!status?.adjusted) return false
  return (
    Math.hypot(status.adjusted.x - control.x, status.adjusted.y - control.y) >
    SAMME_STED_MM
  )
}

/** Om beskrivelsene er overstyrt i felt med noe som skiller seg fra løypefilas. */
export function erEndretBeskrivelse(
  control: Control,
  status?: ControlStatus,
): boolean {
  if (!status?.descriptions) return false
  // Slås opp på kolonne framfor å sammenliknes i rekkefølge: løypefila skriver
  // kolonnene i den rekkefølgen de sto i fila, mens redigeringen i appen
  // sorterer dem. Ellers ville en post sett endret ut uten at noe var endret.
  const fila = new Map(control.descriptions.map((d) => [d.box, d]))
  const felt = new Map(status.descriptions.map((d) => [d.box, d]))
  if (fila.size !== felt.size) return true
  for (const [box, d] of felt) {
    const f = fila.get(box)
    if (!f || f.ref !== d.ref || f.text !== d.text) return true
  }
  return false
}
