/**
 * Løperlista: hvem som løper hvilken gafling av en gaflet løype. Hver rad er
 * en løper med navn, startnummer, lag og etappe — det som er kjent — og
 * variantkoden hen har fått (`lib/gaflingsfordeling.ts`). En rad uten navn er
 * et startnummer eller et lag som ikke har fått løperne sine ennå.
 *
 * Lista står på arrangementet (`StoredEvent.løperlister`, per løype), deles med
 * laget som modulene (`løperlisterUsendt`, `synkLøperlister` i
 * lib/deltarrangement.ts, retten `løyper`), og brukes av utskriften (et kart
 * til hver løper), klokkeløpet (`Klokkeløp.tildeling`) og IOF XML-fila. Den er
 * personopplysninger: gjester får den ikke, og `/api/personvern` finner og
 * sletter løperne i den.
 *
 * Ren modul uten React, importeres av serveren.
 */

export interface Listeløper {
  /** Fast for raden, så den kjennes igjen når navnet eller nummeret endres. */
  id: string
  navn: string
  /** Tekst, for noen har «12-1». I en stafett har hele laget det samme. */
  startnr?: string
  lag?: string
  /** Fra 1. */
  etappe?: number
  /** Variantkoden, `Variant.kode`. Uten er løperen ikke fordelt ennå. */
  gafling?: string
}

/** Listene i arrangementet, på id-en til løypa. */
export type Løperlister = Record<string, Listeløper[]>

/** Flest løpere i lista til én løype. */
export const MAKS_LISTELØPERE = 1000
/** Flest løyper med en liste. */
const MAKS_LISTER = 100
const MAKS_NAVN = 60
const MAKS_STARTNR = 12
const MAKS_ETAPPE = 99

/** En tekst med ett mellomrom mellom ordene, høyst `maks` tegn. */
const rent = (verdi: unknown, maks: number): string =>
  typeof verdi === 'string' || typeof verdi === 'number'
    ? String(verdi).normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, maks).trim()
    : ''

/** Raden slik den lagres, eller `null` når den ikke sier hvem den gjelder. */
export function vaskLøper(l: Partial<Record<keyof Listeløper, unknown>>): Listeløper | null {
  const id = rent(l.id, 40)
  const navn = rent(l.navn, MAKS_NAVN)
  const startnr = rent(l.startnr, MAKS_STARTNR)
  const lag = rent(l.lag, MAKS_NAVN)
  const etappe = typeof l.etappe === 'number' && Number.isInteger(l.etappe) ? l.etappe : 0
  const gafling = rent(l.gafling, 60)
  if (!id || (!navn && !startnr && !lag)) return null
  return {
    id,
    navn,
    ...(startnr ? { startnr } : {}),
    ...(lag ? { lag } : {}),
    ...(etappe >= 1 && etappe <= MAKS_ETAPPE ? { etappe } : {}),
    ...(gafling ? { gafling } : {}),
  }
}

/**
 * Listene fra en forespørsel. Kaster med en tekst som sier hva som var galt.
 * `null` når det ikke er noen løpere.
 */
export function lesLøperlister(verdi: unknown): Løperlister | null {
  if (verdi === null) return null
  if (typeof verdi !== 'object' || Array.isArray(verdi)) throw new Error('Ugyldig løperliste.')
  const inn = Object.entries(verdi as Record<string, unknown>)
  if (inn.length > MAKS_LISTER) throw new Error('For mange løperlister.')
  const ut: [string, Listeløper[]][] = []
  for (const [løype, rader] of inn) {
    if (!løype || løype.length > 100 || !Array.isArray(rader)) throw new Error('Ugyldig løperliste.')
    if (rader.length > MAKS_LISTELØPERE) {
      throw new Error(`Lista kan ha høyst ${MAKS_LISTELØPERE} løpere per løype.`)
    }
    const sett = new Set<string>()
    const løpere = (rader as unknown[]).flatMap((r) => {
      const l = r && typeof r === 'object' ? vaskLøper(r) : null
      if (!l || sett.has(l.id)) return []
      sett.add(l.id)
      return [l]
    })
    if (løpere.length > 0) ut.push([løype, løpere])
  }
  return ut.length > 0 ? Object.fromEntries(ut) : null
}

/** Innholdet i en liste uten id-ene, til å se om to lister sier det samme. */
export function listeinnhold(løpere: readonly Listeløper[]): string {
  return JSON.stringify(løpere.map((r) => [r.navn, r.startnr ?? '', r.lag ?? '', r.etappe ?? 0, r.gafling ?? '']))
}

/** Om to enheter har de samme listene. Ingen og tomme er likt. */
export function sammeLøperlister(a: Løperlister | null | undefined, b: Løperlister | null | undefined): boolean {
  const form = (x: Løperlister | null | undefined) =>
    JSON.stringify(
      Object.entries(x ?? {})
        .filter(([, løpere]) => løpere.length > 0)
        .sort(([p], [q]) => (p < q ? -1 : p > q ? 1 : 0))
        .map(([løype, løpere]) => [
          løype,
          løpere.map((l) => [l.id, l.navn, l.startnr ?? '', l.lag ?? '', l.etappe ?? 0, l.gafling ?? '']),
        ]),
    )
  return form(a) === form(b)
}

/** Listene med lista til én løype byttet ut. `undefined` når ingen er igjen. */
export function medLøpere(
  lister: Løperlister | null | undefined,
  løypeId: string,
  løpere: readonly Listeløper[],
): Løperlister | undefined {
  const { [løypeId]: _før, ...andre } = lister ?? {}
  const ut = løpere.length > 0 ? { ...andre, [løypeId]: [...løpere] } : andre
  return Object.keys(ut).length > 0 ? ut : undefined
}

/** Listene når løypene har fått nye id-er (gammel → ny), som når løypefila gjøres om. */
export function medNyeLøypeIder(lister: Løperlister, nyId: ReadonlyMap<string, string>): Løperlister {
  return Object.fromEntries(Object.entries(lister).map(([id, løpere]) => [nyId.get(id) ?? id, løpere]))
}

/** Hva raden heter i lista, også når navnet ikke er kjent: «Startnr 12, etappe 2». */
export function løpernavn(l: Listeløper): string {
  if (l.navn) return l.navn
  const hvem = l.lag ?? (l.startnr ? `Startnr ${l.startnr}` : 'Uten navn')
  return l.etappe ? `${hvem}, etappe ${l.etappe}` : hvem
}

/**
 * Nøkkelen til stafettlaget eller klubben raden hører til: navnet på laget,
 * ellers startnummeret når raden har en etappe. `null` for en løper alene.
 */
export function lagnøkkel(l: Pick<Listeløper, 'lag' | 'startnr' | 'etappe'>): string | null {
  if (l.lag) return `l:${l.lag.toLocaleLowerCase('nb')}`
  return l.etappe && l.startnr ? `n:${l.startnr}` : null
}

/** Radene samlet i lag, i den rekkefølgen lagene kommer. En løper alene er et lag på én. */
export function lagene(løpere: readonly Listeløper[]): Listeløper[][] {
  const ut: Listeløper[][] = []
  const perLag = new Map<string, Listeløper[]>()
  for (const l of løpere) {
    const nøkkel = lagnøkkel(l)
    const lag = nøkkel === null ? undefined : perLag.get(nøkkel)
    if (lag) {
      lag.push(l)
      continue
    }
    const nytt = [l]
    if (nøkkel !== null) perLag.set(nøkkel, nytt)
    ut.push(nytt)
  }
  return ut
}

/** Startnummer etter tur fra `fra`: ett per løper, eller ett per lag i en stafett. */
export function medStartnummer(løpere: readonly Listeløper[], fra: number): Listeløper[] {
  const nummer = new Map<string, string>()
  let neste = fra
  for (const lag of lagene(løpere)) {
    const stafett = lag.some((l) => l.etappe)
    if (stafett) {
      for (const l of lag) nummer.set(l.id, String(neste))
      neste++
    } else {
      for (const l of lag) nummer.set(l.id, String(neste++))
    }
  }
  return løpere.map((l) => ({ ...l, startnr: nummer.get(l.id)! }))
}

/** Rader uten navn, for kart som skal trykkes før påmeldingen er klar. */
export function raderUtenNavn(
  fra: number,
  til: number,
  etapper: number,
  nyId: () => string,
): Listeløper[] {
  const ut: Listeløper[] = []
  for (let nr = fra; nr <= til; nr++) {
    for (let e = 1; e <= etapper; e++) {
      ut.push({ id: nyId(), navn: '', startnr: String(nr), ...(etapper > 1 ? { etappe: e } : {}) })
    }
  }
  return ut
}

const tallsammenligning = new Intl.Collator('nb', { numeric: true, sensitivity: 'base' })

/** Etter startnummer, så etappe. De uten nummer står sist, i rekkefølgen de hadde. */
export function etterStartnummer(løpere: readonly Listeløper[]): Listeløper[] {
  return [...løpere].sort((a, b) => {
    if (!a.startnr || !b.startnr) return (a.startnr ? 0 : 1) - (b.startnr ? 0 : 1)
    return tallsammenligning.compare(a.startnr, b.startnr) || (a.etappe ?? 0) - (b.etappe ?? 0)
  })
}

/** Navnet slik to skrivemåter kan sammenlignes. */
const navneform = (navn: string) => navn.toLocaleLowerCase('nb').replace(/[\s.,-]+/g, ' ').trim()

export interface Listemerknad {
  slag: 'startnr' | 'navn' | 'ukjent' | 'lag'
  tekst: string
  /** Radene det gjelder. */
  ider: string[]
}

/**
 * Det som bør ses på før kartene trykkes: samme startnummer eller navn to
 * ganger, en gafling løypa ikke har lenger, og et stafettlag der to får samme
 * gafling selv om det er nok av dem.
 */
export function sjekkLøpere(løpere: readonly Listeløper[], koder: ReadonlySet<string>): Listemerknad[] {
  const ut: Listemerknad[] = []
  const grupper = (nøkkel: (l: Listeløper) => string | null) => {
    const m = new Map<string, Listeløper[]>()
    for (const l of løpere) {
      const n = nøkkel(l)
      if (n === null) continue
      const liste = m.get(n)
      if (liste) liste.push(l)
      else m.set(n, [l])
    }
    return [...m.values()].filter((g) => g.length > 1)
  }
  for (const g of grupper((l) => (l.startnr ? `${l.startnr}|${l.etappe ?? ''}` : null))) {
    ut.push({
      slag: 'startnr',
      tekst: `Startnummer ${g[0]!.startnr}${g[0]!.etappe ? `, etappe ${g[0]!.etappe},` : ''} står ${g.length} ganger.`,
      ider: g.map((l) => l.id),
    })
  }
  for (const g of grupper((l) => (l.navn ? navneform(l.navn) : null))) {
    ut.push({ slag: 'navn', tekst: `${g[0]!.navn} står ${g.length} ganger.`, ider: g.map((l) => l.id) })
  }
  const ukjente = løpere.filter((l) => l.gafling && !koder.has(l.gafling))
  if (ukjente.length > 0) {
    const hvilke = [...new Set(ukjente.map((l) => l.gafling!))]
    ut.push({
      slag: 'ukjent',
      tekst: `${ukjente.length === 1 ? 'Én løper har' : `${ukjente.length} løpere har`} en gafling løypa ikke har lenger (${hvilke.slice(0, 5).join(', ')}${hvilke.length > 5 ? ' …' : ''}). «Fordel gaflingene» gir dem en ny.`,
      ider: ukjente.map((l) => l.id),
    })
  }
  for (const lag of lagene(løpere)) {
    if (lag.length < 2 || lag.length > koder.size || !lag.some((l) => l.etappe)) continue
    const brukt = new Map<string, Listeløper[]>()
    for (const l of lag) if (l.gafling) brukt.set(l.gafling, [...(brukt.get(l.gafling) ?? []), l])
    for (const [kode, like] of brukt) {
      if (like.length < 2) continue
      ut.push({
        slag: 'lag',
        tekst: `${like.length} på ${lag[0]!.lag ?? `lag ${lag[0]!.startnr}`} har samme gafling (${kode}).`,
        ider: like.map((l) => l.id),
      })
    }
  }
  return ut
}

/** Hvor mange som har hver gafling, i rekkefølgen `koder` står. */
export function antallPerGafling(
  løpere: readonly Listeløper[],
  koder: readonly string[],
): { kode: string; antall: number }[] {
  const antall = new Map(koder.map((k) => [k, 0]))
  for (const l of løpere) {
    if (l.gafling && antall.has(l.gafling)) antall.set(l.gafling, antall.get(l.gafling)! + 1)
  }
  return [...antall].map(([kode, n]) => ({ kode, antall: n }))
}

/** Lista som rader med overskrift, med bare kolonnene som er i bruk. */
export function listetabell(løpere: readonly Listeløper[]): string[][] {
  const kolonner: { navn: string; verdi: (l: Listeløper) => string }[] = [
    { navn: 'Startnr', verdi: (l) => l.startnr ?? '' },
    { navn: 'Navn', verdi: (l) => l.navn },
    { navn: 'Lag', verdi: (l) => l.lag ?? '' },
    { navn: 'Etappe', verdi: (l) => (l.etappe ? String(l.etappe) : '') },
    { navn: 'Gafling', verdi: (l) => l.gafling ?? '' },
  ]
  const med = kolonner.filter((k) => k.navn === 'Navn' || k.navn === 'Gafling' || løpere.some((l) => k.verdi(l)))
  return [med.map((k) => k.navn), ...løpere.map((l) => med.map((k) => k.verdi(l)))]
}
