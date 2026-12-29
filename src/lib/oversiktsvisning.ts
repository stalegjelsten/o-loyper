/**
 * Hvilke poster postoversikten viser, og i hvilken rekkefølge.
 *
 * Åtti poster i én liste sortert på kode er til å slå opp i, men ikke til å
 * svare på «hvilke trenger bukk», «hva gjenstår i løype 3» og «hva har Jens
 * igjen». Her er filtrene, søket, grupperingen og sorteringen, som rene
 * funksjoner over radene fra lib/postoversikt.ts.
 *
 * Filtrene snevrer inn sammen: løype 3, planlagt og «Trenger bukk» er postene
 * alle tre gjelder. Tallene på hvert valg regnes uten det valget selv
 * (`treff` med `utenom`), så de sier hva man får ved å trykke.
 */
import type { OversiktRad } from './postoversikt'
import { STATE_LABEL, STEG, erUtsatt } from './status'
import { erViktigTagg, harTagg, taggNøkkel } from './tagger'
import type { ControlState } from './types'

/** Noe ved posten som er verdt å se på før løpet. */
export type Merknad =
  | 'ordnes'
  | 'kommentar'
  | 'duplikat'
  | 'register'
  | 'sjekkpunkt'
  | 'samme-person'
  | 'ufordelt'
  | 'mine'

export type Gruppering = 'ingen' | 'status' | 'løype' | 'tagg' | 'ansvar'

export type Sorteringskolonne = 'kode' | 'status' | 'løyper' | 'endret'

/**
 * Hvilke poster lista tar utgangspunkt i. Løypefiler har ofte poster ingen
 * løype bruker, og de skal verken settes ut eller telles med når bilen pakkes.
 */
export type Bruk = 'i-bruk' | 'ubrukt' | 'alle'

export interface Oversiktsvisning {
  bruk: Bruk
  søk: string
  /** Navnet på løypa, eller null for alle. */
  løype: string | null
  /** Statusene som vises. Tom: alle. */
  status: ControlState[]
  tagg: string | null
  /** Den som har fått minst ett trinn på posten. */
  person: string | null
  merknad: Merknad | null
  grupper: Gruppering
  sorter: Sorteringskolonne
  synkende: boolean
}

export const START_VISNING: Oversiktsvisning = {
  bruk: 'i-bruk',
  søk: '',
  løype: null,
  status: [],
  tagg: null,
  person: null,
  merknad: null,
  grupper: 'ingen',
  sorter: 'kode',
  synkende: false,
}

type Filter = 'søk' | 'løype' | 'status' | 'tagg' | 'person' | 'merknad'

/** Om noe er filtrert bort, utenom postene ingen løype bruker. */
export function erFiltrert(v: Oversiktsvisning): boolean {
  return Boolean(v.søk.trim() || v.løype || v.status.length || v.tagg || v.person || v.merknad)
}

/** Visningen uten filtrene. Grupperingen og sorteringen står. */
export function utenFiltre(v: Oversiktsvisning): Oversiktsvisning {
  const { søk, løype, status, tagg, person, merknad } = START_VISNING
  return { ...v, søk, løype, status, tagg, person, merknad }
}

/** Postene lista tar utgangspunkt i, se `Bruk`. */
export function grunnlag(rader: OversiktRad[], bruk: Bruk): OversiktRad[] {
  if (bruk === 'alle') return rader
  // Et arrangement uten løyper har ingen ubrukte poster, bare poster.
  if (rader.every((r) => r.løyper.length === 0)) return bruk === 'i-bruk' ? rader : []
  return rader.filter((r) => r.løyper.length > 0 === (bruk === 'i-bruk'))
}

/** Radene filtrene slipper gjennom. `utenom` er et filter som ikke skal regnes med. */
export function treff(
  rader: OversiktRad[],
  v: Oversiktsvisning,
  utenom?: Filter,
  /** Kontrolltrinnene arrangementet vil ha en annen på, til «samme person». */
  kontrollAvAnnen: ControlState[] = [],
): OversiktRad[] {
  const søk = utenom === 'søk' ? null : søkefunksjon(v.søk)
  return grunnlag(rader, v.bruk).filter(
    (r) =>
      (!søk || søk(r)) &&
      (utenom === 'løype' || !v.løype || r.løyper.includes(v.løype)) &&
      (utenom === 'status' || v.status.length === 0 || v.status.includes(r.state)) &&
      (utenom === 'tagg' || !v.tagg || harTagg(r.tagger, v.tagg)) &&
      (utenom === 'person' || !v.person || r.ansvar.some((a) => a.navn === v.person)) &&
      (utenom === 'merknad' || !v.merknad || harMerknad(r, v.merknad, kontrollAvAnnen)),
  )
}

export function harMerknad(
  r: OversiktRad,
  merknad: Merknad,
  kontrollAvAnnen: ControlState[] = [],
): boolean {
  switch (merknad) {
    case 'ordnes':
      return r.gjøremål.some((g) => !g.ordnet)
    case 'kommentar':
      return r.åpne > 0
    case 'duplikat':
      return r.duplikat
    case 'register':
      return r.register === 'avvik' || r.register === 'opptatt'
    case 'sjekkpunkt':
      return r.glemteSjekkpunkter
    case 'samme-person':
      return r.sammePerson.some((t) => kontrollAvAnnen.includes(t))
    case 'ufordelt':
      return Boolean(r.neste && !r.neste.navn)
    case 'mine':
      return r.mine.length > 0
  }
}

/**
 * Søket som en test på raden, eller null når det er tomt.
 *
 * Et søk som bare er koder, er en liste med koder: «31-38, 45» er de ni
 * postene, slik de står i en melding eller på en lapp. Ett enkelt tall treffer
 * kodene som begynner slik, så lista følger med mens man skriver. Alt annet er
 * ord, og alle må finnes et sted på raden.
 */
export function søkefunksjon(søk: string): ((r: OversiktRad) => boolean) | null {
  const rein = søk.trim()
  if (!rein) return null
  const koder = kodeliste(rein)
  if (koder) return (r) => koder(r.kode)
  const ord = rein.toLocaleLowerCase('nb').split(/\s+/)
  return (r) => {
    const tekst = søketekst(r)
    return ord.every((o) => tekst.includes(o))
  }
}

const KODE = /^[a-zæøå]{0,2}\d+$/i
const INTERVALL = /^(\d+)-(\d*)$/

function kodeliste(søk: string): ((kode: string) => boolean) | null {
  const deler = søk
    .replace(/\s*[-–]\s*/g, '-')
    .split(/[\s,;]+/)
    .filter(Boolean)
  if (!deler.length || !deler.every((d) => KODE.test(d) || INTERVALL.test(d))) return null
  if (deler.length === 1 && KODE.test(deler[0])) {
    const start = deler[0].toLocaleLowerCase('nb')
    return (kode) => kode.toLocaleLowerCase('nb').startsWith(start)
  }
  const enkle = new Set<string>()
  const intervaller: [number, number][] = []
  for (const d of deler) {
    const i = INTERVALL.exec(d)
    if (!i) enkle.add(d.toLocaleLowerCase('nb'))
    // «31-» er et intervall som ikke er skrevet ferdig: foreløpig bare 31.
    else if (!i[2]) enkle.add(i[1])
    else intervaller.push([Math.min(+i[1], +i[2]), Math.max(+i[1], +i[2])])
  }
  return (kode) =>
    enkle.has(kode.toLocaleLowerCase('nb')) ||
    (/^\d+$/.test(kode) && intervaller.some(([fra, til]) => +kode >= fra && +kode <= til))
}

function søketekst(r: OversiktRad): string {
  return [
    r.kode,
    r.varKode,
    r.beskrivelse,
    r.statusTekst,
    ...r.løyper,
    ...r.tagger,
    ...r.ansvar.map((a) => a.navn),
    r.av,
    ...r.notat,
  ]
    .filter(Boolean)
    .join('\n')
    .toLocaleLowerCase('nb')
}

/** Hvor langt fram på stigen posten er. Problem først: det haster mest. */
function statusrang(r: OversiktRad): number {
  return STEG.indexOf(r.state)
}

/** Radene i rekkefølgen overskriften som er trykket på, gir. Like rader står etter kode. */
export function sortert(rader: OversiktRad[], v: Pick<Oversiktsvisning, 'sorter' | 'synkende'>): OversiktRad[] {
  const { sorter, synkende } = v
  if (sorter === 'kode') return synkende ? [...rader].reverse() : rader
  const fortegn = synkende ? -1 : 1
  return [...rader].sort((a, b) => {
    if (sorter === 'status') return fortegn * (statusrang(a) - statusrang(b))
    if (sorter === 'løyper') return fortegn * (a.løyper.length - b.løyper.length)
    // En post ingen har rørt, står nederst begge veier.
    if (!a.når || !b.når) return Number(!a.når) - Number(!b.når)
    return fortegn * a.når.localeCompare(b.når)
  })
}

export interface Radgruppe {
  nøkkel: string
  /** Tomt når lista ikke er gruppert. */
  navn: string
  rader: OversiktRad[]
  /** Hvor mange av dem som er satt ut nå, til framdriften i overskriften. */
  utsatt: number
}

/**
 * Radene delt i grupper.
 *
 * En post kan stå i flere: den er med i tre løyper og har to tagger. Gruppa
 * for dem som ikke har noe, står sist — også den er et svar.
 */
export function gruppert(
  rader: OversiktRad[],
  grupper: Gruppering,
  /** Løypene i den rekkefølgen de står i fila. */
  løyper: string[] = [],
): Radgruppe[] {
  const gruppe = (nøkkel: string, navn: string, inni: OversiktRad[]): Radgruppe => ({
    nøkkel,
    navn,
    rader: inni,
    utsatt: inni.filter((r) => erUtsatt(r.state)).length,
  })
  const medInnhold = (g: Radgruppe[]) => g.filter((x) => x.rader.length > 0)

  switch (grupper) {
    case 'ingen':
      return medInnhold([gruppe('alle', '', rader)])
    case 'status':
      return medInnhold(
        (['problem', ...STEG] as ControlState[]).map((s) =>
          gruppe(s, STATE_LABEL[s], rader.filter((r) => r.state === s)),
        ),
      )
    case 'løype':
      return medInnhold([
        ...[...new Set(løyper)].map((l) =>
          gruppe(`l:${l}`, l, rader.filter((r) => r.løyper.includes(l))),
        ),
        gruppe('uten', 'Ikke i noen løype', rader.filter((r) => r.løyper.length === 0)),
      ])
    case 'tagg':
      return medInnhold([
        ...taggoversikt(rader).map((t) =>
          gruppe(`t:${taggNøkkel(t.navn)}`, t.navn, rader.filter((r) => harTagg(r.tagger, t.navn))),
        ),
        gruppe('uten', 'Uten tagger', rader.filter((r) => r.tagger.length === 0)),
      ])
    case 'ansvar': {
      const navn = [...new Set(rader.flatMap((r) => r.neste?.navn ?? []))].sort((a, b) =>
        a.localeCompare(b, 'nb'),
      )
      return medInnhold([
        ...navn.map((n) => gruppe(`p:${n}`, n, rader.filter((r) => r.neste?.navn === n))),
        gruppe('uten', 'Ingen har fått den', rader.filter((r) => r.neste && !r.neste.navn)),
        gruppe('ferdig', 'Problem eller ferdig', rader.filter((r) => !r.neste)),
      ])
    }
  }
}

/** En tagg i bruk: hvor mange poster den står på, og hvor mange som er ordnet. */
export interface Taggtelling {
  navn: string
  antall: number
  /** Bare for gjøremål, se lib/tagger.ts. */
  ordnet?: number
}

/** Taggene som er i bruk på radene: gjøremålene først, så meldepost og postvakt, så resten. */
export function taggoversikt(rader: OversiktRad[]): Taggtelling[] {
  const ut = new Map<string, Taggtelling>()
  for (const r of rader) {
    for (const navn of r.tagger) {
      const n = taggNøkkel(navn)
      const t = ut.get(n) ?? { navn, antall: 0 }
      t.antall++
      const mål = r.gjøremål.find((g) => g.navn === navn)
      if (mål) t.ordnet = (t.ordnet ?? 0) + Number(Boolean(mål.ordnet))
      ut.set(n, t)
    }
  }
  const rang = (t: Taggtelling) => (t.ordnet !== undefined ? 0 : erViktigTagg(t.navn) ? 1 : 2)
  return [...ut.values()].sort((a, b) => rang(a) - rang(b) || a.navn.localeCompare(b.navn, 'nb'))
}
