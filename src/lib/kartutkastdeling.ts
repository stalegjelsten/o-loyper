/**
 * Det felles kartutkastet, slik det går mellom appen og serveren.
 *
 * Kartutkastet (`Kartutkast` i kartobjekt.ts) er en liste over det som er
 * endret i kartfila. Delt med laget er hver ting i den en egen **post** — et
 * endret, slettet eller nytt objekt, en kartretting, en konflikt — med hver sin
 * verdi. To som tegner på hver sin sti, endrer hver sin post, og kommer aldri i
 * veien for hverandre.
 *
 * Serveren gir hver endring et løpenummer (`seq`), og det er rekkefølgen den tar
 * dem imot i, som gjelder. En endring sier hvilket nummer posten hadde da den
 * ble gjort (`sett`). Har noen andre endret posten siden, avvises den, og
 * enheten får den andres utgave: da er det en konflikt et menneske må avgjøre
 * (`kartutkastsynk.ts`).
 *
 * Modulen er ren og importeres av serveren, så den har bare typer med seg.
 */
import type { Kartobjekt, Kartretting, Utkastkonflikt } from './kartobjekt'

/** Verdien til en post. En post uten verdi (`null`) er ikke i utkastet lenger. */
export type Utkastverdi =
  | { objekt: Kartobjekt }
  | { slettet: true }
  | { retting: Omit<Kartretting, 'id'> }
  | { konflikt: Omit<Utkastkonflikt, 'id'> }
  | { overført: true }

/** En endring på vei til serveren. */
export interface Utkastendring {
  id: string
  /** Løpenummeret posten hadde da endringen ble gjort; 0 når den ikke fantes. */
  sett: number
  /**
   * Bare om ingen har rørt posten. For det som er flyttet hit fra en eldre
   * kartversjon, og som alt var felles der: alle enhetene flytter det, og den
   * første som kommer, gjelder.
   */
  svak?: true
  verdi: Utkastverdi | null
}

/** En post slik den står på serveren. */
export interface Utkastrad {
  id: string
  seq: number
  verdi: Utkastverdi | null
  av?: string
  /** Om det var den som spør, som endret den sist. */
  min?: true
}

/** Hvor i kartet en som tegner, holder på. Ferskvare, som posisjonen i felt. */
export interface Her {
  /** Nøklene til objektene som er valgt. */
  valgt: number[]
  /** Det som synes på skjermen, i hundredels mm: minst x og y, størst x og y. */
  utsnitt?: [number, number, number, number]
}

/** En annen som har kartredigereren framme på den samme kartversjonen. */
export interface Tegner extends Her {
  enhet: string
  navn: string
}

export interface Utkastspørsmål {
  /** Løpenummeret enheten har hentet til. */
  fra: number
  endringer: Utkastendring[]
  enhet: string
  navn: string
  /** Hvor den som spør, holder på. Uten: hen har ikke kartredigereren framme. */
  her?: Her
}

export interface Utkastsvar {
  /** Det siste løpenummeret i utkastet. */
  seq: number
  /** Postene som er endret siden `fra`, og dem en endring ble avvist på. */
  rader: Utkastrad[]
  /** Endringene som ble tatt imot, med nummeret de fikk. */
  tatt: { id: string; seq: number }[]
  avvist: string[]
  /** Noen skriver utkastet inn i en kartversjon. Ingenting tas imot imens. */
  lukket?: { av?: string; min?: true }
  /** Laget bruker en annen kartversjon. Utkastet kan leses, men ikke endres. */
  utdatert?: true
  /** De andre som tegner nå. */
  andre?: Tegner[]
}

/** Så mange endringer sendes i slengen. */
export const MAKS_ENDRINGER = 400
/** Så mange valgte objekter sendes. Flere enn det er en ramme rundt et helt område. */
export const MAKS_VALGT = 60
/** Uten livstegn så lenge tegner hen ikke lenger. Noen er alene i Kart, og spør sjelden. */
export const HER_MS = 25_000
/** Så lenge er utkastet lukket om den som lukket det, blir borte. */
export const LUKKET_MS = 5 * 60_000

const ID = /^(?:o(?:0|-?[1-9]\d{0,15})|[rkf]:[\w./:-]{1,160})$/

/** Posten til et objekt. */
export const objektpost = (nøkkel: number) => `o${nøkkel}`

/** Nøkkelen til objektet posten gjelder, eller `null` for en annen slags post. */
export function nøkkelAv(id: string): number | null {
  return id.startsWith('o') ? Number(id.slice(1)) : null
}

const heltall = (v: unknown, fra: number, til: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= fra && v <= til

const STØRSTE_NØKKEL = Number.MAX_SAFE_INTEGER

function erObjekt(v: unknown): v is Kartobjekt {
  if (!v || typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  return (
    heltall(o.nøkkel, -STØRSTE_NØKKEL, STØRSTE_NØKKEL) &&
    heltall(o.sym, 0, 2 ** 31) &&
    heltall(o.type, 1, 7) &&
    typeof o.ang === 'number' &&
    Number.isFinite(o.ang) &&
    Array.isArray(o.punkter) &&
    o.punkter.length > 0 &&
    o.punkter.length <= 30_000 &&
    o.punkter.every(
      (p: Record<string, unknown> | null) =>
        p !== null &&
        typeof p === 'object' &&
        heltall(p.x, -0x7fffff, 0x7fffff) &&
        heltall(p.y, -0x7fffff, 0x7fffff) &&
        heltall(p.xf, 0, 255) &&
        heltall(p.yf, 0, 255),
    )
  )
}

const kortTekst = (v: unknown, maks: number): v is string => typeof v === 'string' && v.length <= maks
const erNøkler = (v: unknown): v is number[] =>
  Array.isArray(v) && v.length <= 50_000 && v.every((n) => heltall(n, -STØRSTE_NØKKEL, STØRSTE_NØKKEL))

function erVerdi(id: string, v: unknown): v is Utkastverdi {
  if (!v || typeof v !== 'object') return false
  const d = v as Record<string, unknown>
  switch (id[0]) {
    case 'o': {
      const nøkkel = nøkkelAv(id)!
      // Et nytt objekt som er slettet, er bare borte.
      if ('slettet' in d) return d.slettet === true && nøkkel >= 0
      return erObjekt(d.objekt) && d.objekt.nøkkel === nøkkel
    }
    case 'r': {
      const t = d.retting as Record<string, unknown> | undefined
      return !!t && typeof t === 'object' && kortTekst(t.kommentar, 10_000) && erNøkler(t.nøkler)
    }
    case 'k': {
      const k = d.konflikt as Record<string, unknown> | undefined
      return (
        !!k &&
        typeof k === 'object' &&
        ['ny', 'endret', 'slettet'].includes(k.art as string) &&
        ['endret', 'slettet', 'symbol', 'egen'].includes(k.grunn as string) &&
        [k.før, k.min, k.deres].every((o) => o === undefined || erObjekt(o)) &&
        (k.retting === undefined || kortTekst(k.retting, 200)) &&
        (k.av === undefined || kortTekst(k.av, 200)) &&
        (k.nøkkel === undefined || heltall(k.nøkkel, -STØRSTE_NØKKEL, STØRSTE_NØKKEL))
      )
    }
    default:
      return d.overført === true
  }
}

/** Hvor noen er, vasket. Feil form er det samme som ikke noe: det er bare til pynt. */
function lesHer(rå: unknown): Her | undefined {
  if (!rå || typeof rå !== 'object') return undefined
  const v = rå as Record<string, unknown>
  if (!erNøkler(v.valgt) || v.valgt.length > MAKS_VALGT) return undefined
  const u = v.utsnitt
  const utsnitt =
    Array.isArray(u) && u.length === 4 && u.every((n) => heltall(n, -(2 ** 31), 2 ** 31))
      ? (u as [number, number, number, number])
      : undefined
  return { valgt: v.valgt, ...(utsnitt ? { utsnitt } : {}) }
}

/** Leser et spørsmål utenfra, eller sier nei med `null`. */
export function lesUtkastspørsmål(rå: unknown): Utkastspørsmål | null {
  if (!rå || typeof rå !== 'object') return null
  const v = rå as Record<string, unknown>
  if (!heltall(v.fra, 0, STØRSTE_NØKKEL)) return null
  if (!kortTekst(v.enhet, 100) || !kortTekst(v.navn, 200)) return null
  if (!Array.isArray(v.endringer) || v.endringer.length > MAKS_ENDRINGER) return null
  const endringer: Utkastendring[] = []
  for (const e of v.endringer as (Record<string, unknown> | null)[]) {
    if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !ID.test(e.id)) return null
    if (!heltall(e.sett, 0, STØRSTE_NØKKEL)) return null
    if (e.verdi !== null && !erVerdi(e.id, e.verdi)) return null
    endringer.push({
      id: e.id,
      sett: e.sett,
      ...(e.svak === true ? { svak: true as const } : {}),
      verdi: e.verdi as Utkastverdi | null,
    })
  }
  const her = lesHer(v.her)
  return { fra: v.fra, endringer, enhet: v.enhet, navn: v.navn, ...(her ? { her } : {}) }
}
