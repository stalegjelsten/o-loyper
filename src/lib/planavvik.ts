// Endelsene står med vilje, og importene er bare typer: serveren skal kunne
// lese denne fila rett av Node, se `server/tsconfig.json`.
import type { Course } from './types.ts'
import type { Klasseplan } from './utkast.ts'

/**
 * Løypefila holdt opp mot klasseplanen fra arrangørsystemet.
 *
 * Klassene og løypene bestemmes i arrangørsystemet før løypeleggeren tegner noe, og
 * det er den planen innbydelsen og Eventor bygger på. Laster løypeleggeren opp
 * en fil der H 17-20 går en annen løype enn planen sier, eller der en klasse
 * er glemt, sier ingen fra her: avviket vises først i arrangørsystemet under
 * Klasser, og dit ser ikke løypeleggeren. Da trykkes kartene med feil klasse
 * på, eller en klasse står uten løype på løpsdagen.
 *
 * Sammenlikningen går på **klassene**, ikke på løypenavnene. «Løype 1» i planen
 * og «1» i fila er samme løype når de samme klassene går den, og det er
 * nettopp den forskjellen i skrivemåte utkastet finnes for å unngå — ikke noe
 * å advare om. Klassenavnene sammenliknes på samme måte: «H 21-» og «H21» er
 * samme klasse.
 *
 * Rene funksjoner, uten DOM. Advarselen hindrer aldri en opplasting: det kan
 * like gjerne være planen som er gammel.
 */

/**
 * Klassenavnet slik det sammenliknes.
 *
 * Samme regel som `klassenokkel` i arrangørsystemet (server/klasser/sammenlign.ts):
 * små bokstaver, alle bindestreker like, mellomrom og punktum bort, og en
 * bindestrek på slutten bort. Ellers ville de to appene vært uenige om hva
 * som er et avvik.
 */
export function klassenøkkel(navn: string): string {
  return navn
    .toLowerCase()
    .replace(/[–—−]/g, '-')
    .replace(/[\s.]+/g, '')
    .replace(/-$/, '')
}

/**
 * Deler en liste med klasser: «H 21-, H 17-20», «H21 / D21», «D21 og D20».
 *
 * Uten `\s*` rundt skilletegnene: det tar kvadratisk tid på lange mellomrom.
 */
export function delKlasser(tekst: string): string[] {
  return tekst
    .split(/,|;|\/|\bog\b|&/)
    .map((d) => d.trim())
    .filter(Boolean)
}

/**
 * Klassene som går løypa, slik løypefila sier det.
 *
 * Klassefeltet i OCAD først, ellers undertittelen i Purple Pen, der
 * løypeleggerne skriver dem. Slik leser arrangørsystemet dem også
 * (server/loyper/klasser.ts der). Tom når ingen av delene er fylt ut.
 */
export function klasserILøype(løype: Pick<Course, 'klasser' | 'undertittel'>): string[] {
  if (løype.klasser && løype.klasser.length > 0) return løype.klasser
  return delKlasser(løype.undertittel ?? '')
}

/** En klasse som går en annen løype i fila enn i planen. */
export interface FeilLøype {
  /** Klassen, slik planen skriver den. */
  klasse: string
  /** Løypa klassen står på i fila, og de andre klassene der. */
  filløype: string
  medIFila: string[]
  /** Løypa klassen går i planen, og de andre klassene der. */
  planløype: string
  medIPlanen: string[]
}

export interface Planavvik {
  /** Klasser i planen som ikke står i løypefila. */
  manglerIFila: string[]
  /** Klasser i løypefila som ikke står i planen. */
  ikkeIPlanen: string[]
  /** Klasser som går sammen med andre klasser i fila enn i planen. */
  feilLøype: FeilLøype[]
  /**
   * Løyper i fila der klassene ikke er fylt ut.
   *
   * Mildere enn resten: da kobler arrangørsystemet klassene gjennom løypenavnet.
   */
  utenKlasser: string[]
}

type Filløype = Pick<Course, 'name' | 'klasser' | 'undertittel'>

/**
 * Finner det som er annerledes i løypefila enn i planen.
 *
 * `null` når det ikke er noe å si: ingen plan, en plan uten løyper, eller en
 * fil som stemmer.
 */
export function finnPlanavvik(
  plan: Klasseplan | null | undefined,
  løyper: Filløype[],
): Planavvik | null {
  if (!plan || plan.courses.length === 0) return null

  // Hver klasse hører til den første løypa den står på, begge steder.
  const iPlanen = new Map<string, { navn: string; løype: number }>()
  plan.courses.forEach((l, i) => {
    for (const k of l.classes) {
      const nøkkel = klassenøkkel(k)
      if (nøkkel && !iPlanen.has(nøkkel)) iPlanen.set(nøkkel, { navn: k, løype: i })
    }
  })
  // En plan med løyper, men uten en eneste klasse, har ingenting å sammenlikne.
  if (iPlanen.size === 0) return null

  const fil = løyper.map((l) => ({ navn: l.name, klasser: klasserILøype(l) }))
  const iFila = new Map<string, { navn: string; løype: number }>()
  fil.forEach((l, i) => {
    for (const k of l.klasser) {
      const nøkkel = klassenøkkel(k)
      if (nøkkel && !iFila.has(nøkkel)) iFila.set(nøkkel, { navn: k, løype: i })
    }
  })

  const utenKlasser = fil.filter((l) => l.klasser.length === 0).map((l) => l.navn)
  // Står det ingen klasser i fila i det hele tatt, er det den ene beskjeden som
  // gjelder. Å ramse opp hver klasse i planen som «mangler» ville bare gjentatt den.
  if (iFila.size === 0) {
    return utenKlasser.length > 0
      ? { manglerIFila: [], ikkeIPlanen: [], feilLøype: [], utenKlasser }
      : null
  }

  const manglerIFila = [...iPlanen].filter(([n]) => !iFila.has(n)).map(([, k]) => k.navn)
  const ikkeIPlanen = [...iFila].filter(([n]) => !iPlanen.has(n)).map(([, k]) => k.navn)

  // Hvilken planløype hver filløype er. Den med flest felles klasser først, så
  // en klasse som er flyttet ikke får resten av løypa si til å se feil ut.
  const felles: { f: number; p: number; antall: number }[] = []
  fil.forEach((_, f) => {
    const antall = new Map<number, number>()
    for (const [nøkkel, k] of iFila) {
      const p = k.løype === f ? iPlanen.get(nøkkel)?.løype : undefined
      if (p !== undefined) antall.set(p, (antall.get(p) ?? 0) + 1)
    }
    for (const [p, n] of antall) felles.push({ f, p, antall: n })
  })
  felles.sort((a, b) => b.antall - a.antall || a.p - b.p || a.f - b.f)
  const planFor = new Map<number, number>()
  const tatt = new Set<number>()
  for (const { f, p } of felles) {
    if (planFor.has(f) || tatt.has(p)) continue
    planFor.set(f, p)
    tatt.add(p)
  }

  const feilLøype: FeilLøype[] = []
  for (const [nøkkel, plass] of iPlanen) {
    const iFil = iFila.get(nøkkel)
    if (!iFil || planFor.get(iFil.løype) === plass.løype) continue
    const andre = (liste: string[]) => liste.filter((k) => klassenøkkel(k) !== nøkkel)
    feilLøype.push({
      klasse: plass.navn,
      filløype: fil[iFil.løype]!.navn,
      medIFila: andre(fil[iFil.løype]!.klasser),
      planløype: plan.courses[plass.løype]!.name,
      medIPlanen: andre(plan.courses[plass.løype]!.classes),
    })
  }

  if (
    manglerIFila.length === 0 &&
    ikkeIPlanen.length === 0 &&
    feilLøype.length === 0 &&
    utenKlasser.length === 0
  ) {
    return null
  }
  return { manglerIFila, ikkeIPlanen, feilLøype, utenKlasser }
}

/** Advarselen som tekst: det som er galt, og det som bare er verdt å vite. */
export interface Planavviktekst {
  /** Avvik mellom fila og planen. Tom når bare klassene mangler i fila. */
  avvik: string[]
  /** Den mildere beskjeden: løyper uten klasser i fila. */
  merknader: string[]
}

/** Hvor planen endres, når det er fila som har rett. Står under avvikene. */
export const PLAN_ENDRES =
  'Er det løypefila som har rett, endres planen i arrangørsystemet under Løyper → Klasser.'

const ramse = (navn: string[]): string =>
  navn.length <= 1
    ? (navn[0] ?? '')
    : `${navn.slice(0, -1).join(', ')} og ${navn[navn.length - 1]}`

const med = (navn: string[]): string =>
  navn.length > 0 ? `sammen med ${ramse(navn)}` : 'alene'

export function planavvikTekst(avvik: Planavvik): Planavviktekst {
  const linjer: string[] = []
  if (avvik.manglerIFila.length > 0) {
    linjer.push(
      `${ramse(avvik.manglerIFila)} står i klasseplanen, men ikke i løypefila.`,
    )
  }
  if (avvik.ikkeIPlanen.length > 0) {
    linjer.push(
      `${ramse(avvik.ikkeIPlanen)} står i løypefila, men ikke i klasseplanen.`,
    )
  }
  for (const f of avvik.feilLøype) {
    linjer.push(
      `${f.klasse} går «${f.filløype}» ${med(f.medIFila)} i løypefila, ` +
        `men «${f.planløype}» ${med(f.medIPlanen)} i klasseplanen.`,
    )
  }
  const merknader =
    avvik.utenKlasser.length > 0
      ? [
          `${ramse(avvik.utenKlasser.map((n) => `«${n}»`))} har ingen klasser i løypefila. ` +
            'Da kobler arrangørsystemet klassene til løypene gjennom løypenavnet, ' +
            'så navnene må være de samme som i klasseplanen.',
        ]
      : []
  return { avvik: linjer, merknader }
}

/** Hvordan en løype i planen står i fila. */
export type Planstatus = 'stemmer' | 'ulik' | 'mangler'

/** En løype i planen, og løypa i fila den svarer til. */
export interface Planrad {
  plan: Klasseplan['courses'][number]
  /** Indeksen til løypa i fila, eller `null` når den ikke finnes der. */
  fil: number | null
  status: Planstatus
}

export interface Planoversikt {
  rader: Planrad[]
  /** Indeksene til løypene i fila som ingen løype i planen svarer til. */
  utenforPlanen: number[]
  /** Klasser i planen som ingen løype i fila har. */
  ufordelte: string[]
}

const løypenøkkel = (navn: string) => navn.trim().toLowerCase().replace(/\s+/g, ' ')

/**
 * Planen løype for løype, holdt opp mot løypene i fila.
 *
 * Til oversikten i løypeleggeren: hva som skal lages, og hvilke klasser hver
 * løype skal ha. En planløype svarer til løypa i fila med samme navn, ellers
 * den som har flest av de samme klassene. Hver løype i fila brukes én gang.
 */
export function planMotLøypene(plan: Klasseplan, løyper: Filløype[]): Planoversikt {
  const fil = løyper.map((l) => ({
    navn: løypenøkkel(l.name),
    klasser: new Set(klasserILøype(l).map(klassenøkkel).filter(Boolean)),
  }))
  const tatt = new Set<number>()
  const valgt: (number | null)[] = plan.courses.map(() => null)

  // Navnet først: det er det arrangørsystemet og tidtakingen kjenner løypa på.
  plan.courses.forEach((p, i) => {
    const f = fil.findIndex((l, j) => !tatt.has(j) && l.navn === løypenøkkel(p.name))
    if (f >= 0) {
      valgt[i] = f
      tatt.add(f)
    }
  })
  // Så klassene, den med flest felles først.
  const par: { p: number; f: number; n: number }[] = []
  plan.courses.forEach((p, i) => {
    if (valgt[i] !== null) return
    const nøkler = p.classes.map(klassenøkkel)
    fil.forEach((l, j) => {
      if (tatt.has(j)) return
      const n = nøkler.filter((k) => l.klasser.has(k)).length
      if (n > 0) par.push({ p: i, f: j, n })
    })
  })
  par.sort((a, b) => b.n - a.n || a.p - b.p || a.f - b.f)
  for (const { p, f } of par) {
    if (valgt[p] !== null || tatt.has(f)) continue
    valgt[p] = f
    tatt.add(f)
  }

  const iFila = new Set(fil.flatMap((l) => [...l.klasser]))
  const ufordelte: string[] = []
  const sett = new Set<string>()
  for (const p of plan.courses) {
    for (const k of p.classes) {
      const n = klassenøkkel(k)
      if (n && !iFila.has(n) && !sett.has(n)) {
        sett.add(n)
        ufordelte.push(k)
      }
    }
  }

  const rader = plan.courses.map((p, i): Planrad => {
    const f = valgt[i]!
    if (f === null) return { plan: p, fil: null, status: 'mangler' }
    const planens = new Set(p.classes.map(klassenøkkel).filter(Boolean))
    const har = fil[f]!.klasser
    const like = planens.size === har.size && [...planens].every((k) => har.has(k))
    return { plan: p, fil: f, status: like ? 'stemmer' : 'ulik' }
  })
  return {
    rader,
    utenforPlanen: fil.map((_, j) => j).filter((j) => !tatt.has(j)),
    ufordelte,
  }
}
