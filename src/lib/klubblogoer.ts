/**
 * Klubbens logoer: sponsorene, klubbmerket i flere utgaver og andre bilder
 * klubben vil ha for hånden på arkene, lagret på tjenesten, så de står i
 * logobanken (bildeverktøyet i Utskrift) på hver enhet uten å lastes opp for
 * hvert løp.
 *
 * Felles for appen og serveren (`server/src/klubblogoer.ts`), og uten React.
 * En administrator (rollen, som kartarkivet), eller hvem som helst med det
 * felles passordet (der alle er eiere), legger dem inn, gir nytt navn og tar
 * dem bort i logobanken; alle innloggede (ikke gjester) ser dem.
 *
 * Ved siden av står sponsorene fra arrangørsystemet (`Sponsorlogo`) når
 * koblingen er på (`ARRANGORSYSTEM=på`): arrangørklubbene når løpet er koblet
 * til et arrangement der, ellers alle klubbenes. Der styres sponsorene og
 * avtalene, og her vises bare logoene.
 */

export type Logoslag = 'sponsor' | 'klubb' | 'annet'

export const LOGOSLAG: readonly { slag: Logoslag; navn: string }[] = [
  { slag: 'sponsor', navn: 'Sponsorer' },
  { slag: 'klubb', navn: 'Klubben' },
  { slag: 'annet', navn: 'Andre' },
]

export type Logoformat = 'svg' | 'png' | 'jpeg'

export interface Klubblogo {
  id: string
  navn: string
  slag: Logoslag
  format: Logoformat
  /** Bildet i base64, uten `data:`-hode. */
  data: string
  /** Høyde delt på bredde. */
  forhold: number
  /** Millisekunder. */
  endret: number
}

/** Det `GET /api/klubblogoer` gir. */
export interface Klubblogoliste {
  logoer: Klubblogo[]
  /** Om den som spør, kan legge inn og ta bort. */
  kanStyre: boolean
}

/** En sponsor fra arrangørsystemet, med logoen. */
export interface Sponsorlogo {
  id: string
  navn: string
  /** Klubben i arrangørsystemet sponsoren hører til, når den er oppgitt. */
  klubb: string | null
  /** Hovedsponsorene står først. */
  hoved: boolean
  /** Fast sponsor; en som ikke er det, er bare med i enkelte løp. */
  aktiv: boolean
  /** Det som står om avtalen i arrangørsystemet. */
  avtale: string | null
  /** Når avtalen går ut (ÅÅÅÅ-MM-DD). */
  utløper: string | null
  /** Bildetypen, som `image/png`. */
  mimetype: string
  /** Logoen i base64. */
  data: string
}

export const MAKS_KLUBBLOGOER = 60
export const MAKS_LOGONAVN = 80
/** En logo i base64; mer enn dette er et bilde i feil størrelse. */
export const MAKS_LOGODATA = 1_500_000

const tekst = (v: unknown, maks: number) => (typeof v === 'string' ? v.trim().slice(0, maks) : undefined)

/**
 * Det som kan settes på en logo, lest fra en kropp som har kommet over
 * nettet. Bare feltene som står, er med. Kaster med en tekst til brukeren når
 * formen er gal.
 */
export function lesKlubblogofelt(
  verdi: unknown,
): Partial<Pick<Klubblogo, 'navn' | 'slag' | 'format' | 'data' | 'forhold'>> {
  if (typeof verdi !== 'object' || verdi === null || Array.isArray(verdi)) {
    throw new Error('Logoen må være et objekt.')
  }
  const v = verdi as Record<string, unknown>
  const ut: ReturnType<typeof lesKlubblogofelt> = {}
  if ('navn' in v) {
    const navn = tekst(v.navn, MAKS_LOGONAVN)
    if (!navn) throw new Error('Logoen må ha et navn.')
    ut.navn = navn
  }
  if ('slag' in v) {
    if (!LOGOSLAG.some((s) => s.slag === v.slag)) throw new Error('Ukjent slag logo.')
    ut.slag = v.slag as Logoslag
  }
  if ('format' in v) {
    if (v.format !== 'svg' && v.format !== 'png' && v.format !== 'jpeg') {
      throw new Error('Logoen må være SVG, PNG eller JPEG.')
    }
    ut.format = v.format
  }
  if ('data' in v) {
    if (typeof v.data !== 'string' || !v.data || !/^[A-Za-z0-9+/]+=*$/.test(v.data)) {
      throw new Error('Bildet mangler.')
    }
    if (v.data.length > MAKS_LOGODATA) throw new Error('Bildet er for stort.')
    ut.data = v.data
  }
  if ('forhold' in v) {
    if (typeof v.forhold !== 'number' || !Number.isFinite(v.forhold) || v.forhold <= 0 || v.forhold > 100) {
      throw new Error('Ukjent størrelse på bildet.')
    }
    ut.forhold = v.forhold
  }
  return ut
}

/** Lista slik den er lagret på enheten, eller `null` når den ikke kan leses. */
export function lesKlubblogoliste(verdi: unknown): Klubblogo[] | null {
  if (!Array.isArray(verdi)) return null
  const ut: Klubblogo[] = []
  for (const rå of verdi) {
    try {
      const r = rå as Record<string, unknown>
      if (typeof r?.id !== 'string') continue
      const f = lesKlubblogofelt(r)
      if (!f.navn || !f.data || !f.format || !f.forhold) continue
      ut.push({
        id: r.id,
        navn: f.navn,
        slag: f.slag ?? 'annet',
        format: f.format,
        data: f.data,
        forhold: f.forhold,
        endret: typeof r.endret === 'number' ? r.endret : 0,
      })
    } catch {
      // En logo som ikke kan leses, hoppes over.
    }
  }
  return ut
}

const DATO = /^\d{4}-\d{2}-\d{2}$/

/**
 * Sponsorene i svaret fra arrangørsystemet (`/api/loypelegging/sponsorer` og
 * `…/sponsorer/:eventId` der), de uten logo tatt bort. Hovedsponsorene først, ellers i rekkefølgen
 * arrangørsystemet ga.
 */
export function lesSponsorer(verdi: unknown): Sponsorlogo[] {
  const liste = (verdi as { sponsorer?: unknown } | null)?.sponsorer
  if (!Array.isArray(liste)) return []
  const ut: Sponsorlogo[] = []
  for (const rå of liste) {
    if (!rå || typeof rå !== 'object') continue
    const s = rå as Record<string, unknown>
    const logo = s.logo as Record<string, unknown> | null | undefined
    if (typeof s.id !== 'string' || typeof s.navn !== 'string' || !logo) continue
    if (typeof logo.mimetype !== 'string' || !/^image\/[a-z+.-]+$/.test(logo.mimetype)) continue
    if (typeof logo.data !== 'string' || !logo.data) continue
    ut.push({
      id: s.id,
      navn: s.navn.trim().slice(0, 100) || 'Sponsor',
      klubb: typeof s.klubb === 'string' && s.klubb.trim() ? s.klubb.trim().slice(0, 100) : null,
      hoved: s.niva === 'hoved',
      aktiv: s.aktiv !== false,
      avtale: typeof s.avtale === 'string' && s.avtale.trim() ? s.avtale.trim().slice(0, 500) : null,
      utløper: typeof s.utloper === 'string' && DATO.test(s.utloper) ? s.utloper : null,
      mimetype: logo.mimetype,
      data: logo.data,
    })
  }
  return [...ut.filter((s) => s.hoved), ...ut.filter((s) => !s.hoved)]
}

/**
 * Sponsorene slik serveren vår gir dem videre (`GET /api/sponsorer` og
 * `/api/events/:kode/sponsorer`): allerede lest med `lesSponsorer`, så de
 * står som `Sponsorlogo`, ikke i formatet fra arrangørsystemet. Den med feil
 * form tas bort.
 */
export function lesSponsorlogoer(verdi: unknown): Sponsorlogo[] {
  const liste = (verdi as { sponsorer?: unknown } | null)?.sponsorer
  if (!Array.isArray(liste)) return []
  const tekst = (v: unknown) => (typeof v === 'string' ? v : null)
  const ut: Sponsorlogo[] = []
  for (const rå of liste) {
    if (!rå || typeof rå !== 'object') continue
    const s = rå as Record<string, unknown>
    if (typeof s.id !== 'string' || typeof s.navn !== 'string') continue
    if (typeof s.mimetype !== 'string' || !/^image\/[a-z+.-]+$/.test(s.mimetype)) continue
    if (typeof s.data !== 'string' || !s.data) continue
    const utløper = tekst(s.utløper)
    ut.push({
      id: s.id,
      navn: s.navn,
      klubb: tekst(s.klubb),
      hoved: s.hoved === true,
      aktiv: s.aktiv !== false,
      avtale: tekst(s.avtale),
      utløper: utløper && DATO.test(utløper) ? utløper : null,
      mimetype: s.mimetype,
      data: s.data,
    })
  }
  return ut
}

/** Om avtalen har gått ut før `idag` (ÅÅÅÅ-MM-DD). */
export function avtalenErUte(s: Pick<Sponsorlogo, 'utløper'>, idag: string): boolean {
  return s.utløper !== null && s.utløper < idag
}

/** Dagen i dag som ÅÅÅÅ-MM-DD, lokal tid. */
export function idag(nå = new Date()): string {
  const to = (n: number) => String(n).padStart(2, '0')
  return `${nå.getFullYear()}-${to(nå.getMonth() + 1)}-${to(nå.getDate())}`
}
