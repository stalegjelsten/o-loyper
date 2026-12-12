import { lesFargejustering, type Fargejustering, type Kartfarge } from './fargejustering.ts'

/**
 * Klubbens fargeoppsett: kartfarger klubben har lagret på tjenesten, typisk
 * ett per skriver («Klubbhuset HP», «Trykkeriet»), så medlemmene kan velge
 * dem i «Kartets farger» i utskriften uten å justere selv.
 *
 * Felles for appen og serveren (`server/src/klubbfarger.ts`), og uten React.
 * En administrator (rollen, som kartarkivet) lagrer, gir nytt navn og tar
 * bort; alle innloggede (ikke gjester) ser dem. Et oppsett kan være anbefalt
 * for kart i kartarkivet (`kart`, id-ene til arkivkartene); et løp som er
 * laget av et kart derfra, vet det (`MapRevision.arkivkart`), og viser de
 * anbefalte først.
 *
 * Justeringen gjelder fargenumrene i kartfila, som `Fargejustering` ellers.
 * Navnene på fargene følger med (`fargenavn`), så appen kan si fra når et
 * oppsett er laget for et kart med andre farger.
 */
export interface Klubbfargeoppsett {
  id: string
  navn: string
  /** Hva oppsettet er til: skriveren, papiret … */
  beskrivelse: string
  justering: Fargejustering
  /** Navnet på hver farge i kartet oppsettet ble laget for, per fargenummer. */
  fargenavn: Record<string, string>
  /** Arkivkartene oppsettet er anbefalt for. */
  kart: string[]
  /** Millisekunder. */
  endret: number
}

/**
 * Det utskriften trenger for å vise og lagre klubbens oppsett: hvor serveren
 * er, og arkivkartet kartversjonen kom fra (`MapRevision.arkivkart`).
 */
export interface Klubbfargekobling {
  /** Adressen til serveren, som `ServerConfig`. */
  config: { url: string }
  arkivkart: string | null
}

/** Det `GET /api/klubbfarger` gir. */
export interface Klubbfargeliste {
  oppsett: Klubbfargeoppsett[]
  /** Om den som spør, er administrator og kan lagre og ta bort. */
  kanStyre: boolean
}

export const MAKS_NAVN = 80
export const MAKS_BESKRIVELSE = 500
/** Flere arkivkart enn dette for ett oppsett er tull. */
const MAKS_KART = 500

/** Navnene på fargene i kartet, til `Klubbfargeoppsett.fargenavn`. */
export function fargenavnFor(justering: Fargejustering, farger: readonly Kartfarge[]): Record<string, string> {
  const navn = new Map(farger.map((f) => [String(f.nummer), f.navn]))
  const ut: Record<string, string> = {}
  for (const nr of Object.keys(justering)) {
    const n = navn.get(nr)
    if (n) ut[nr] = n
  }
  return ut
}

/**
 * Fargene i oppsettet som ikke finnes i kartet, eller har et annet navn der —
 * som `lesFargefil` gjør for en fil.
 */
export function avvikMotKartet(
  o: Pick<Klubbfargeoppsett, 'justering' | 'fargenavn'>,
  farger: readonly Kartfarge[],
): string[] {
  const perNummer = new Map(farger.map((f) => [String(f.nummer), f]))
  const avvik: string[] = []
  for (const nr of Object.keys(o.justering)) {
    const navn = o.fargenavn[nr]
    const f = perNummer.get(nr)
    const vist = navn || `farge ${nr}`
    if (!f) avvik.push(vist)
    else if (navn && f.navn && navn !== f.navn) avvik.push(vist)
  }
  return avvik
}

/** Oppsettene anbefalt for arkivkartet, og resten, hver i sin liste. */
export function delEtterKart(
  oppsett: readonly Klubbfargeoppsett[],
  arkivkart: string | null | undefined,
): { anbefalt: Klubbfargeoppsett[]; andre: Klubbfargeoppsett[] } {
  const anbefalt = arkivkart ? oppsett.filter((o) => o.kart.includes(arkivkart)) : []
  return { anbefalt, andre: oppsett.filter((o) => !anbefalt.includes(o)) }
}

/** Arkivkartene som er anbefalt for oppsettet, med ett kart lagt til eller tatt bort. */
export function medKart(kart: readonly string[], id: string, på: boolean): string[] {
  const uten = kart.filter((k) => k !== id)
  return på ? [...uten, id] : uten
}

/** Id-ene til oppsettene som er anbefalt for arkivkartet. */
export function anbefaltFor(oppsett: readonly Klubbfargeoppsett[], arkivkart: string): string[] {
  return oppsett.filter((o) => o.kart.includes(arkivkart)).map((o) => o.id)
}

const tekst = (v: unknown, maks: number) => (typeof v === 'string' ? v.trim().slice(0, maks) : undefined)

/**
 * Det som kan settes på et oppsett, lest fra en kropp som har kommet over
 * nettet. Bare feltene som står, er med. Kaster med en tekst til brukeren når
 * formen er gal; en justering uten endringer er gal (et oppsett må gjøre noe).
 */
export function lesKlubbfargefelt(
  verdi: unknown,
): Partial<Pick<Klubbfargeoppsett, 'navn' | 'beskrivelse' | 'justering' | 'fargenavn' | 'kart'>> {
  if (typeof verdi !== 'object' || verdi === null || Array.isArray(verdi)) {
    throw new Error('Fargeoppsettet må være et objekt.')
  }
  const v = verdi as Record<string, unknown>
  const ut: ReturnType<typeof lesKlubbfargefelt> = {}
  if ('navn' in v) {
    const navn = tekst(v.navn, MAKS_NAVN)
    if (!navn) throw new Error('Fargeoppsettet må ha et navn.')
    ut.navn = navn
  }
  if ('beskrivelse' in v) ut.beskrivelse = tekst(v.beskrivelse, MAKS_BESKRIVELSE) ?? ''
  if ('justering' in v) {
    const justering = lesFargejustering(v.justering)
    if (!justering) throw new Error('Fargeoppsettet endrer ingen farger.')
    ut.justering = justering
  }
  if ('fargenavn' in v) {
    const rå = v.fargenavn
    const navn: Record<string, string> = {}
    if (typeof rå === 'object' && rå !== null && !Array.isArray(rå)) {
      for (const [nr, n] of Object.entries(rå as Record<string, unknown>).slice(0, 1000)) {
        if (/^\d{1,6}$/.test(nr) && typeof n === 'string' && n.trim()) navn[nr] = n.trim().slice(0, 80)
      }
    }
    ut.fargenavn = navn
  }
  if ('kart' in v) {
    if (!Array.isArray(v.kart)) throw new Error('Kartene må være en liste.')
    ut.kart = [
      ...new Set(v.kart.filter((k): k is string => typeof k === 'string' && k.length > 0 && k.length <= 64)),
    ].slice(0, MAKS_KART)
  }
  return ut
}

/** Lista slik den er lagret på enheten, eller `null` når den ikke kan leses. */
export function lesKlubbfargeliste(verdi: unknown): Klubbfargeoppsett[] | null {
  if (!Array.isArray(verdi)) return null
  const ut: Klubbfargeoppsett[] = []
  for (const rå of verdi) {
    try {
      const r = rå as Record<string, unknown>
      if (typeof r?.id !== 'string') continue
      const felt = lesKlubbfargefelt(r)
      if (!felt.navn || !felt.justering) continue
      ut.push({
        id: r.id,
        navn: felt.navn,
        beskrivelse: felt.beskrivelse ?? '',
        justering: felt.justering,
        fargenavn: felt.fargenavn ?? {},
        kart: felt.kart ?? [],
        endret: typeof r.endret === 'number' ? r.endret : 0,
      })
    } catch {
      // Et oppsett som ikke kan leses, hoppes over.
    }
  }
  return ut
}
