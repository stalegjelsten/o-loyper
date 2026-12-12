// Ingen importer: serveren leser denne fila rett av Node, se
// `server/tsconfig.json`.

/**
 * Postregisteret: kodene klubben faktisk har postenheter til.
 *
 * En løypelegger som begynner i OCAD eller Purple Pen får kodene 31, 32, 33 …
 * av programmet, og det er helt i orden i et utkast. Men kartene trykkes med
 * kodene som står i fila, og da må det henge en enhet med nettopp den koden i
 * skogen. Hvilke enheter klubben har, vet utstyrsregisteret i arrangørsystemet:
 * det kjenner numrene, hvilket brikkesystem de hører til, og om noen har meldt
 * at en enhet er skadet.
 *
 * Registeret kommer derfra, sammen med arrangementet, og brukes til tre ting:
 *
 *  - å **foreslå** koder løypeleggeren kan bruke: de som finnes, er ledige og
 *    ikke har noe avvik på seg,
 *  - en **liten** merknad om koder i løypa som ikke står i registeret. Det er
 *    den vanlige tilstanden tidlig, og ikke noe å rope om,
 *  - en **stor** advarsel om koder der enheten har et åpent avvik. Det er en
 *    enhet som finnes, og som derfor lett blir med ut — med sprukket display
 *    eller flatt batteri.
 *
 * Bare koder og korte tekster; registeret sier ingenting om løypene.
 */

/**
 * Stemplingssystemet løpet bruker.
 *
 * emiTag er det berøringsfrie, Emit med EKT-brikke det gamle. Enhetene i de to
 * virker ikke sammen, så et løp bruker bare enheter fra sitt system — og
 * registeret som kommer hit, er alt silt på det.
 */
export type Brikkesystem = 'emitag' | 'ekt'

export const BRIKKESYSTEMNAVN: Record<Brikkesystem, string> = {
  emitag: 'emiTag',
  ekt: 'Emit (EKT)',
}

/** Én utstyrspakke fra klubbens utstyrsregister i arrangørsystemet. */
export interface Registerpakke {
  id: string
  navn: string
  /** Sti i pakketreet når pakken ligger i en annen pakke, f.eks. «Postutstyr / Kasse 1». */
  sti?: string | null
}

/** Én kode i registeret. Uten `avvik` og `opptatt` er den ledig. */
export interface Registerkode {
  code: string
  /** Det åpne avviket på enheten: «Sprukket display». */
  avvik?: string | null
  /** Hvorfor enheten ikke er ledig til dette løpet: «i bruk samme dag: Nattcup». */
  opptatt?: string | null
  /** Pakke-id-er (inkludert overordnede pakker) som har en enhet med koden. */
  pakker?: string[]
  /** Typer/navn på enhetene med koden (f.eks. «Hengende emit», «Postenhet på bukk»). */
  typer?: string[]
  /** Antall brukbare (ledige og uten avvik) enheter med koden, når det er flere enn én. */
  antall?: number
  /** Sant når minst én enhet med koden er satt av til dette løpet i utstyrsmodulen. */
  satAv?: boolean
}

export interface Postregister {
  system: Brikkesystem
  units: Registerkode[]
  /** Utstyrspakker (samlebokser) som inneholder postenheter i dette registeret. */
  pakker?: Registerpakke[]
}

/** Valg for hvilke enheter i postregisteret som skal foreslås ved løypelegging. */
export interface Registerfilter {
  pakkeId?: string | null
  type?: string | null
  bareSatAv?: boolean
}

const MAKS_KODER = 2000
const MAKS_KODE = 12
const MAKS_TEKST = 300
const MAKS_PAKKER = 500
const MAKS_LISTE = 50

/**
 * Koden slik den sammenliknes: tall uten ledende nuller, bokstaver store.
 *
 * «031» i løypefila og «31» i registeret er samme enhet. Samme regel som i
 * Arrangørsystemet (`normalKode`), ellers ville de to appene vært uenige om hvilke
 * koder som mangler.
 */
export function normalKode(kode: string | null | undefined): string | null {
  const k = (kode ?? '').trim()
  if (!k) return null
  return /^\d+$/.test(k) ? String(Number(k)) : k.toUpperCase()
}

/**
 * Registeret slik det kom over nettet, sjekket og ryddet.
 *
 * Kaster med en tekst som kan vises når formen er feil. Koder skrevet to
 * ganger slås sammen framfor å avvises, som i `lesPlan`: registeret kommer fra
 * et annet program, og en dobbeltføring der skal ikke stanse noe her.
 */
export function lesPostregister(verdi: unknown): Postregister {
  const feil = () => new Error('Postregisteret har feil form.')
  if (!verdi || typeof verdi !== 'object') throw feil()
  const { system, units, pakker: raPakker } = verdi as Record<string, unknown>
  if (system !== 'emitag' && system !== 'ekt') throw feil()
  if (!Array.isArray(units) || units.length > MAKS_KODER) throw feil()

  const tekst = (v: unknown): string | null => {
    if (v == null) return null
    if (typeof v !== 'string' || v.length > MAKS_TEKST) throw feil()
    return v.trim() || null
  }
  const strengListe = (v: unknown): string[] | undefined => {
    if (v == null) return undefined
    if (!Array.isArray(v) || v.length > MAKS_LISTE) throw feil()
    const ut: string[] = []
    const sett = new Set<string>()
    for (const x of v as unknown[]) {
      if (typeof x !== 'string' || x.length > MAKS_TEKST) throw feil()
      const t = x.trim()
      if (t && !sett.has(t)) {
        sett.add(t)
        ut.push(t)
      }
    }
    return ut.length > 0 ? ut : undefined
  }

  let pakker: Registerpakke[] | undefined
  if (raPakker != null) {
    if (!Array.isArray(raPakker) || raPakker.length > MAKS_PAKKER) throw feil()
    const settP = new Set<string>()
    const listeP: Registerpakke[] = []
    for (const p of raPakker as unknown[]) {
      if (!p || typeof p !== 'object') throw feil()
      const { id, navn, sti } = p as Record<string, unknown>
      const pId = tekst(id)
      const pNavn = tekst(navn)
      if (!pId || !pNavn) throw feil()
      if (settP.has(pId)) continue
      settP.add(pId)
      const pSti = tekst(sti)
      listeP.push({ id: pId, navn: pNavn, ...(pSti ? { sti: pSti } : {}) })
    }
    if (listeP.length > 0) pakker = listeP
  }

  const sett = new Set<string>()
  const koder: Registerkode[] = []
  for (const u of units as unknown[]) {
    if (!u || typeof u !== 'object') throw feil()
    const { code, avvik, opptatt, pakker: uPakker, typer, antall, satAv } = u as Record<string, unknown>
    if (typeof code !== 'string' || code.length > MAKS_KODE) throw feil()
    const kode = normalKode(code)
    if (!kode || sett.has(kode)) continue
    sett.add(kode)
    const pListe = strengListe(uPakker)
    const tListe = strengListe(typer)
    let n: number | undefined
    if (antall != null) {
      if (typeof antall !== 'number' || !Number.isInteger(antall) || antall < 0 || antall > 1000) throw feil()
      if (antall > 1) n = antall
    }
    if (satAv != null && typeof satAv !== 'boolean') throw feil()
    koder.push({
      code: kode,
      avvik: tekst(avvik),
      opptatt: tekst(opptatt),
      ...(pListe ? { pakker: pListe } : {}),
      ...(tListe ? { typer: tListe } : {}),
      ...(n !== undefined ? { antall: n } : {}),
      ...(satAv === true ? { satAv: true } : {}),
    })
  }
  return { system, units: koder, ...(pakker ? { pakker } : {}) }
}

/** Hva registeret sier om kodene i løypa. */
export interface Registersjekk {
  /** Koder der enheten har et åpent avvik. Den store advarselen. */
  avvik: { kode: string; tekst: string }[]
  /** Koder som ikke står i registeret. Den lille merknaden. */
  ukjente: string[]
  /** Koder der enheten finnes, men ikke er ledig til dette løpet. */
  opptatte: { kode: string; tekst: string }[]
  /** Koder klubben har, som er ledige og som løypa ikke bruker. Forslagene. */
  ledige: string[]
}

/**
 * Holder kodene i løypa opp mot registeret.
 *
 * `koder` er kodene som gjelder nå — feltets, ikke løypefilas, der de er ulike
 * (se `visningskode`). Start, mål og andre poster uten kode skal ikke med: de
 * har ingen kode å slå opp.
 */
export function sjekkMotRegister(
  register: Postregister,
  koder: Iterable<string | null | undefined>,
): Registersjekk {
  const perKode = new Map(register.units.map((u) => [u.code, u]))
  const brukte = new Set<string>()
  for (const k of koder) {
    const kode = normalKode(k)
    if (kode) brukte.add(kode)
  }

  const sjekk: Registersjekk = { avvik: [], ukjente: [], opptatte: [], ledige: [] }
  for (const kode of [...brukte].sort(påKode)) {
    const enhet = perKode.get(kode)
    if (!enhet) sjekk.ukjente.push(kode)
    else if (enhet.avvik) sjekk.avvik.push({ kode, tekst: enhet.avvik })
    else if (enhet.opptatt) sjekk.opptatte.push({ kode, tekst: enhet.opptatt })
  }
  sjekk.ledige = register.units
    .filter((u) => !u.avvik && !u.opptatt && !brukte.has(u.code))
    .map((u) => u.code)
    .sort(påKode)
  return sjekk
}

/** Hva registeret sier om én kode, til raden i postoversikten. */
export type Kodemerke = 'avvik' | 'ukjent' | 'opptatt'

export function merkeFor(sjekk: Registersjekk, kode: string | undefined): Kodemerke | undefined {
  const k = normalKode(kode)
  if (!k) return undefined
  if (sjekk.avvik.some((a) => a.kode === k)) return 'avvik'
  if (sjekk.ukjente.includes(k)) return 'ukjent'
  if (sjekk.opptatte.some((o) => o.kode === k)) return 'opptatt'
  return undefined
}

/**
 * «31–40, 45, 50–52»: tallkodene slått sammen til områder.
 *
 * Et register på hundre enheter er en uleselig rekke tall, men nesten alltid
 * noen få sammenhengende serier. Bokstavkoder står for seg til slutt.
 */
export function kodeområder(koder: string[]): string {
  const tall = [...new Set(koder.filter((k) => /^\d+$/.test(k)).map(Number))].sort(
    (a, b) => a - b,
  )
  const deler: string[] = []
  for (let i = 0; i < tall.length; ) {
    let j = i
    while (j + 1 < tall.length && tall[j + 1] === tall[j]! + 1) j++
    deler.push(j > i ? `${tall[i]}–${tall[j]}` : String(tall[i]))
    i = j + 1
  }
  return [...deler, ...koder.filter((k) => !/^\d+$/.test(k))].join(', ')
}

/** Den laveste ledige tallkoden, til nummereringen i utkastet. */
export function førsteLedige(register: Postregister, filter?: Registerfilter | null): number | null {
  const tall = filtrerteLedige(register, [], filter)
    .filter((k) => /^\d+$/.test(k))
    .map(Number)
  return tall.length > 0 ? Math.min(...tall) : null
}

/** Valgene som finnes i postregisteret (pakker, typer og om noe er satt av til løpet). */
export function registerValg(register: Postregister): {
  pakker: Registerpakke[]
  typer: string[]
  harSatAv: boolean
} {
  const pakker = register.pakker ?? []
  const typer = [
    ...new Set(register.units.flatMap((u) => u.typer ?? [])),
  ].sort((a, b) => a.localeCompare(b, 'nb'))
  const harSatAv = register.units.some((u) => u.satAv)
  return { pakker, typer, harSatAv }
}

/** Sant når registeret har pakker, flere posttyper eller forhåndsreserverte enheter å velge mellom. */
export function harRegistervalg(register: Postregister | null | undefined): boolean {
  if (!register) return false
  const v = registerValg(register)
  return v.pakker.length > 0 || v.typer.length > 1 || v.harSatAv
}

/**
 * Filteret med standarden for «Kun satt av til løpet» fylt inn: på når
 * registeret har enheter satt av til løpet, så de blir poolen nye koder hentes
 * fra. Et valg løypeleggeren har gjort selv, står.
 */
export function medStandardfilter(
  filter: Registerfilter,
  register: Postregister | null | undefined,
): Registerfilter {
  if (filter.bareSatAv !== undefined) return filter
  return { ...filter, bareSatAv: Boolean(register?.units.some((u) => u.satAv)) }
}

/** Om en enhet i registeret passer det valgte pakke-/typefilteret. */
export function matcherRegisterfilter(
  unit: Registerkode,
  filter?: Registerfilter | null,
): boolean {
  if (!filter) return true
  if (filter.pakkeId && !unit.pakker?.includes(filter.pakkeId)) return false
  if (filter.type && !unit.typer?.includes(filter.type)) return false
  if (filter.bareSatAv && !unit.satAv) return false
  return true
}

/**
 * Ledige koder i registeret som ikke er i `brukte` og som passer valgt filter
 * (pakke, posttype, kun satt av til løpet).
 */
export function filtrerteLedige(
  register: Postregister,
  brukte: Iterable<string | null | undefined>,
  filter?: Registerfilter | null,
): string[] {
  const bruktSett = new Set<string>()
  for (const k of brukte) {
    const kode = normalKode(k)
    if (kode) bruktSett.add(kode)
  }
  return register.units
    .filter(
      (u) =>
        !u.avvik &&
        !u.opptatt &&
        !bruktSett.has(u.code) &&
        matcherRegisterfilter(u, filter),
    )
    .map((u) => u.code)
    .sort(påKode)
}

/** Tall som tall, så «100» kommer etter «31». Bokstavkoder til slutt. */
function påKode(a: string, b: string): number {
  const ta = /^\d+$/.test(a)
  const tb = /^\d+$/.test(b)
  if (ta && tb) return Number(a) - Number(b)
  if (ta !== tb) return ta ? -1 : 1
  return a.localeCompare(b, 'nb')
}
