/**
 * Formatet til klubbprofilen og lesingen av den, uten noe fra React, så
 * serveren kan bruke det (`server/src/klubbprofil.ts`). Resten står i
 * `klubbprofil.ts`.
 */
import { rensLøypefarge } from './loypefarge.ts'

// Typene står her, og ikke importert fra trykket, så serveren slipper å
// typesjekke tegnerne (`PaatrykkModus` og `Symbolstørrelser` i kartnorm.ts,
// `Strekgruppe` i strektynning.ts, `Lilla` i loypeTegner.ts).
type PaatrykkModus = 'forstørret' | 'utskrift' | 'kart'
export type Strekgruppe = 'terreng' | 'stein' | 'vann' | 'vegetasjon' | 'menneskeskapt'
type Lilla = 'under' | 'blandet' | 'over'
interface Symbolstørrelser {
  ring: number
  strek: number
  nummer: number
}

export type Profilformat = 'svg' | 'png' | 'jpeg'

/** Et bilde i profilen. */
export interface Profilbilde {
  /** Filnavnet, som står ved bildet på arket. */
  navn: string
  format: Profilformat
  /** Bildet i base64, uten `data:`-hode. */
  data: string
  /** Høyde delt på bredde. */
  forhold: number
}

/**
 * Kretsens godkjenningsmerke, se `godkjenningsmerke.ts`: en SVG med «{år}» i
 * teksten der året skal stå. `navn` er kretsen: «Heimby o-krets».
 */
export interface Profilmerke extends Profilbilde {
  format: 'svg'
  /** Trykkfargen til hele merket som CMYK i andeler («1,0,0,0»). Uten: fargene i SVG-en. */
  farge?: string
}

export interface Klubbprofil {
  /** Kort navn foran arkmalene: «HOK A4 stående». */
  kortnavn: string
  /** Hele navnet på klubben, i beskrivelsen av malene. */
  navn: string | null
  /** Én eller to farger (#rrggbb) til ramma: øvre høyre og nedre venstre. */
  farger: string[]
  merke: Profilbilde | null
  nordpil: Profilbilde | null
  /** Andre bilder til logobanken. */
  logoer: Profilbilde[]
  /** Godkjenningsmerkene klubben kan legge på et godkjent kart. */
  godkjenningsmerker: Profilmerke[]
  /**
   * Klubbens egne utskriftsinnstillinger, som oppsettveiviseren tilbyr for en trening eller et nærløp, ved
   * siden av normen, se `lib/trykk/klubbutskrift.ts`.
   */
  utskrift: Klubbutskrift[]
}

/**
 * Utskriftsinnstillinger klubben har lagt i profilen: hvordan løypepåtrykket
 * og kartets streker skal trykkes når kartet skrives ut i en annen
 * målestokk enn det er tegnet i — for eksempel ringer som i 1:15 000 og
 * tynnere høydekurver og stup når et skogskart skrives ut i 1:10 000.
 */
export interface Klubbutskrift {
  navn: string
  /** En setning om hva innstillingene gjør, i veiviseren. */
  beskrivelse: string | null
  /** Valgt når veiviseren åpner for et nytt løp. Høyst én har det. */
  standard: boolean
  /** Hvordan postsymbolene måles opp (`Paatrykk.modus`): `utskrift` holder normens millimeter på arket. */
  modus: PaatrykkModus
  /** Egne størrelser på påtrykket, som forhold til normens (`Paatrykk.størrelser`). */
  størrelser?: Symbolstørrelser
  /** Luft mellom strek og ring i normens mm (`Paatrykk.strekluft`). */
  strekluft?: number
  /** Hvitt omriss rundt postnumrene i normens mm (`Paatrykk.nummeromriss`). */
  nummeromriss?: number
  lilla?: Lilla
  /** Fargen på løypetrykket som CMYK i andeler («0.35,0.85,0,0»), se `loypefarge.ts`. */
  løypefarge?: string
  /** Strekforstørrelsen kartets streker tynnes til (`Trykkvalg.strek`), eller `null` for ren forstørrelse. */
  strek: number | null
  /** Gruppene som tynnes. */
  grupper: Strekgruppe[]
  /** Egen strekforstørrelse for enkelte grupper. */
  perGruppe?: Partial<Record<Strekgruppe, number>>
  /** Norges forslag til ISOM 2030 på symbolene: kortere tagger, tynnere skrent, overtrykk. */
  isom2030Norge: boolean
}

/** Høyst så mange utskriftsinnstillinger i profilen. */
export const MAKS_KLUBBUTSKRIFTER = 10

const STREKGRUPPER: readonly Strekgruppe[] = ['terreng', 'stein', 'vann', 'vegetasjon', 'menneskeskapt']
const MODUSER: readonly PaatrykkModus[] = ['forstørret', 'utskrift', 'kart']
const LILLA: readonly Lilla[] = ['under', 'blandet', 'over']

const iIntervall = (v: unknown, min: number, maks: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= maks ? v : undefined

function lesKlubbutskrift(v: unknown): Klubbutskrift | null {
  if (!v || typeof v !== 'object') return null
  const u = v as Record<string, unknown>
  const navn = typeof u.navn === 'string' ? u.navn.trim().slice(0, 60) : ''
  if (!navn) return null
  const grupper = Array.isArray(u.grupper)
    ? STREKGRUPPER.filter((g) => (u.grupper as unknown[]).includes(g))
    : ['terreng', 'vegetasjon', 'vann'] as Strekgruppe[]
  const perGruppe: Partial<Record<Strekgruppe, number>> = {}
  if (u.perGruppe && typeof u.perGruppe === 'object') {
    for (const g of STREKGRUPPER) {
      const x = iIntervall((u.perGruppe as Record<string, unknown>)[g], 0.5, 4)
      if (x !== undefined) perGruppe[g] = x
    }
  }
  let størrelser: Symbolstørrelser | undefined
  if (u.størrelser && typeof u.størrelser === 'object') {
    const s = u.størrelser as Record<string, unknown>
    const ring = iIntervall(s.ring, 0.3, 3) ?? 1
    const strek = iIntervall(s.strek, 0.3, 3) ?? 1
    const nummer = iIntervall(s.nummer, 0.3, 3) ?? 1
    if (ring !== 1 || strek !== 1 || nummer !== 1) størrelser = { ring, strek, nummer }
  }
  const strekluft = iIntervall(u.strekluft, 0, 2)
  const nummeromriss = iIntervall(u.nummeromriss, 0, 1)
  const løypefarge = rensLøypefarge(u.løypefarge)
  const strek = iIntervall(u.strek, 0.5, 4) ?? null
  return {
    navn,
    beskrivelse: typeof u.beskrivelse === 'string' && u.beskrivelse.trim() ? u.beskrivelse.trim().slice(0, 300) : null,
    standard: u.standard === true,
    modus: MODUSER.includes(u.modus as PaatrykkModus) ? (u.modus as PaatrykkModus) : 'forstørret',
    ...(størrelser ? { størrelser } : {}),
    ...(strekluft !== undefined ? { strekluft } : {}),
    ...(nummeromriss !== undefined ? { nummeromriss } : {}),
    ...(LILLA.includes(u.lilla as Lilla) ? { lilla: u.lilla as Lilla } : {}),
    ...(løypefarge ? { løypefarge } : {}),
    strek,
    grupper,
    ...(Object.keys(perGruppe).length > 0 ? { perGruppe } : {}),
    isom2030Norge: u.isom2030Norge === true,
  }
}

/** Innstillingene i profilen, med unike navn og høyst én standard. */
function lesKlubbutskrifter(v: unknown): Klubbutskrift[] {
  if (!Array.isArray(v)) return []
  const navn = new Set<string>()
  let standard = false
  const ut: Klubbutskrift[] = []
  for (const r of v) {
    const u = lesKlubbutskrift(r)
    if (!u || navn.has(u.navn)) continue
    navn.add(u.navn)
    if (u.standard && standard) u.standard = false
    standard ||= u.standard
    ut.push(u)
    if (ut.length >= MAKS_KLUBBUTSKRIFTER) break
  }
  return ut
}

/** Høyst så mange bilder i `logoer`. */
export const MAKS_PROFILLOGOER = 20
/** Høyst så mange godkjenningsmerker. */
export const MAKS_GODKJENNINGSMERKER = 10

const HEX = /^#[0-9a-f]{6}$/i

function lesBilde(v: unknown): Profilbilde | null {
  if (!v || typeof v !== 'object') return null
  const b = v as Record<string, unknown>
  if (typeof b.navn !== 'string' || typeof b.data !== 'string' || !b.data) return null
  if (b.format !== 'svg' && b.format !== 'png' && b.format !== 'jpeg') return null
  if (typeof b.forhold !== 'number' || !(b.forhold > 0) || !Number.isFinite(b.forhold)) return null
  return { navn: b.navn.slice(0, 120), format: b.format, data: b.data, forhold: b.forhold }
}

function lesMerke(v: unknown): Profilmerke | null {
  const b = lesBilde(v)
  if (!b || b.format !== 'svg' || !b.navn.trim()) return null
  const farge = rensLøypefarge((v as Record<string, unknown>).farge)
  return { ...b, navn: b.navn.trim(), format: 'svg', ...(farge ? { farge } : {}) }
}

/** Leser en profil fra serveren eller lageret, og gir `null` når den ikke henger sammen. */
export function lesKlubbprofil(v: unknown): Klubbprofil | null {
  if (!v || typeof v !== 'object') return null
  const p = v as Record<string, unknown>
  const kortnavn = typeof p.kortnavn === 'string' ? p.kortnavn.trim().slice(0, 30) : ''
  if (!kortnavn) return null
  return {
    kortnavn,
    navn: typeof p.navn === 'string' && p.navn.trim() ? p.navn.trim().slice(0, 120) : null,
    farger: Array.isArray(p.farger)
      ? p.farger.filter((f): f is string => typeof f === 'string' && HEX.test(f)).slice(0, 2)
      : [],
    merke: lesBilde(p.merke),
    nordpil: lesBilde(p.nordpil),
    logoer: Array.isArray(p.logoer)
      ? p.logoer.flatMap((l) => {
          const b = lesBilde(l)
          return b ? [b] : []
        }).slice(0, MAKS_PROFILLOGOER)
      : [],
    godkjenningsmerker: Array.isArray(p.godkjenningsmerker)
      ? p.godkjenningsmerker.flatMap((m) => lesMerke(m) ?? []).slice(0, MAKS_GODKJENNINGSMERKER)
      : [],
    utskrift: lesKlubbutskrifter(p.utskrift),
  }
}


/** Høyst så mye bildedata (base64) i en profil lagret i appen: den huskes i localStorage på hver enhet. */
export const MAKS_PROFILDATA = 2_000_000

/** Det `GET /api/klubbprofil` gir. */
export interface Klubbprofilsvar {
  profil: Klubbprofil | null
  /** Hvor profilen kommer fra: lagret i appen, eller mappa verten har lagt inn. */
  kilde: 'app' | 'mappe' | null
  /** Om det ligger en profil i mappa, som en lagret profil kan byttes tilbake til. */
  harMappe: boolean
  /** Om den som spør, kan endre profilen. */
  kanStyre: boolean
}

/**
 * Leser en profil som skal lagres. Der `lesKlubbprofil` hopper over det som
 * er galt, sier denne fra, så ingenting forsvinner stille.
 */
export function lesNyKlubbprofil(v: unknown): Klubbprofil {
  const profil = lesKlubbprofil(v)
  if (!profil) throw new Error('Klubbprofilen må ha et kortnavn.')
  const p = v as Record<string, unknown>
  const antall = (x: unknown) => (Array.isArray(x) ? x.length : 0)
  if (antall(p.farger) !== profil.farger.length) throw new Error('Høyst to farger, skrevet som #rrggbb.')
  if (antall(p.utskrift) !== profil.utskrift.length) {
    throw new Error(`Utskriftsinnstillingene må ha hvert sitt navn, og det kan være høyst ${MAKS_KLUBBUTSKRIFTER}.`)
  }
  if ((p.merke && !profil.merke) || (p.nordpil && !profil.nordpil) || antall(p.logoer) !== profil.logoer.length) {
    throw new Error('Et av bildene kan ikke leses.')
  }
  if (antall(p.godkjenningsmerker) !== profil.godkjenningsmerker.length) {
    throw new Error(`Godkjenningsmerkene må ha navn og være SVG, og det kan være høyst ${MAKS_GODKJENNINGSMERKER}.`)
  }
  const bilder = [profil.merke, profil.nordpil, ...profil.logoer, ...profil.godkjenningsmerker].filter((b): b is Profilbilde => b !== null)
  if (bilder.some((b) => !/^[A-Za-z0-9+/]+=*$/.test(b.data))) throw new Error('Et av bildene kan ikke leses.')
  if (bilder.reduce((sum, b) => sum + b.data.length, 0) > MAKS_PROFILDATA) {
    throw new Error('Bildene i klubbprofilen er for store til sammen. Bruk mindre bilder, eller legg logoer i «Klubbens logoer».')
  }
  return profil
}
