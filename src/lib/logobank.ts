/**
 * Logobanken: bilder som er lette å legge på arket med bildeverktøyet i
 * Utskrift, så klubbmerket ikke må lastes opp fra PC-en for hvert løp.
 *
 * Banken har fem kilder: bildene i klubbprofilen (`lib/klubbprofil.ts`),
 * klubbens logoer på tjenesten og sponsorene fra arrangørsystemet
 * (`lib/klubblogoer.ts`), logoene brukeren har lagt i banken på denne enheten
 * (`meta`-lageret i IndexedDB, felles for alle arrangementer), og bildene som
 * alt står på arkene i arrangementet som er åpent.
 */
import { klubbnordpil } from './nordpil'
import { getMeta, setMeta } from './db'
import type { Klubbprofil } from './klubbprofil'
import { bildetype, lesSvg, svgData } from './svgVektor'
import type { Kartobjekt } from './types'

export interface Logo {
  id: string
  navn: string
  /** `'svg'`, `'jpeg'` eller `'png'`, som `Kartobjekt.bilde.format`. */
  format: string
  /** Bildet i base64, uten `data:`-hode. */
  data: string
  /** Høyde delt på bredde. */
  forhold: number
  /**
   * Kretsens godkjenningsmerke fra klubbprofilen (`lib/godkjenningsmerke.ts`),
   * med navnet på kretsen: legges ut i sin egen størrelse, med
   * `Kartobjekt.godkjenningsmerke`. Står aldri i banken.
   */
  godkjenningsmerke?: string
  /** Godkjenningsmerket: trykkfargen (CMYK), når profilen har satt den. */
  farge?: string
}

const NØKKEL = 'logobank'
/** Banken skal være en håndfull logoer, ikke et bildearkiv. */
export const MAKS_LOGOER = 40

/** Bildene i klubbprofilen: merket, nordpila og de andre logoene, og nordpila appen tegner i klubbfargene. */
export function innebygdeLogoer(profil: Klubbprofil | null): Logo[] {
  if (!profil) return []
  const bilder = [
    ...(profil.merke ? [{ id: 'profil-merke', b: profil.merke }] : []),
    ...(profil.nordpil ? [{ id: 'profil-nordpil', b: profil.nordpil }] : []),
    ...(profil.farger.length > 0 ? [{ id: 'profil-nordpil-farger', b: { ...klubbnordpil(profil), navn: 'Nordpil i klubbfargene' } }] : []),
    ...profil.logoer.map((b, i) => ({ id: `profil-${i}`, b })),
  ]
  return bilder.map(({ id, b }) => ({ id, navn: b.navn, format: b.format, data: b.data, forhold: b.forhold }))
}

export function dataUrl(logo: Pick<Logo, 'format' | 'data'>): string {
  return `data:${bildetype(logo.format)};base64,${logo.data}`
}

/** Legger logoen først i banken. Står samme bilde der fra før, flyttes det fram. */
export function medLogo(bank: Logo[], logo: Logo): Logo[] {
  return [logo, ...bank.filter((l) => l.data !== logo.data && l.id !== logo.id)].slice(
    0,
    MAKS_LOGOER,
  )
}

/** Bildene som står på arkene i arrangementet, ett av hvert. */
export function bilderIArrangementet(objekter: readonly Kartobjekt[] | undefined): Logo[] {
  const sett = new Set<string>()
  const ut: Logo[] = []
  for (const o of objekter ?? []) {
    // Godkjenningsmerket får året når det tegnes, og hører ikke hjemme i banken.
    if (o.art !== 'bilde' || !o.bilde || o.godkjenningsmerke || sett.has(o.bilde.data)) continue
    sett.add(o.bilde.data)
    const [a, b] = o.punkter
    const bredde = a && b ? Math.abs(b.x - a.x) : 0
    const høyde = a && b ? Math.abs(b.y - a.y) : 0
    ut.push({
      id: `objekt-${o.id}`,
      navn: o.tekst || 'Bilde',
      format: o.bilde.format,
      data: o.bilde.data,
      forhold: bredde > 0 && høyde > 0 ? høyde / bredde : 1,
    })
  }
  return ut
}

export async function hentLogobank(): Promise<Logo[]> {
  const lagret = await getMeta<Logo[]>(NØKKEL)
  return Array.isArray(lagret) ? lagret : []
}

export async function leggILogobanken(logo: Omit<Logo, 'id'> & { id?: string }): Promise<Logo[]> {
  const ny = medLogo(await hentLogobank(), { ...logo, id: logo.id ?? crypto.randomUUID() })
  await setMeta(NØKKEL, ny)
  return ny
}

export async function fjernFraLogobanken(id: string): Promise<Logo[]> {
  const ny = (await hentLogobank()).filter((l) => l.id !== id)
  await setMeta(NØKKEL, ny)
  return ny
}

/** Leser et bilde og gjør det lite nok til å ligge i løypefila. */
export async function lesBilde(fil: File): Promise<Omit<Logo, 'id'>> {
  // En SVG er vektorgrafikk: den lagres som den er, og blir skarp på trykk.
  if (fil.type === 'image/svg+xml' || /\.svg$/i.test(fil.name)) {
    const tekst = await fil.text()
    const svg = lesSvg(tekst)
    if (svg.former.length === 0) throw new Error('SVG-en har ingen flater eller streker appen kan tegne.')
    return { format: 'svg', data: svgData(tekst), forhold: svg.høyde / svg.bredde, navn: fil.name }
  }
  const url = URL.createObjectURL(fil)
  try {
    const bilde = new Image()
    await new Promise<void>((ok, feil) => {
      bilde.onload = () => ok()
      bilde.onerror = () => feil(new Error('Klarte ikke å lese bildet.'))
      bilde.src = url
    })
    // En logo trenger ikke flere piksler enn dette på et kart, og fila skal
    // deles med hele laget.
    const skala = Math.min(1, 1400 / Math.max(bilde.naturalWidth, bilde.naturalHeight))
    const lerret = document.createElement('canvas')
    lerret.width = Math.max(1, Math.round(bilde.naturalWidth * skala))
    lerret.height = Math.max(1, Math.round(bilde.naturalHeight * skala))
    lerret.getContext('2d')!.drawImage(bilde, 0, 0, lerret.width, lerret.height)
    const jpeg = fil.type === 'image/jpeg'
    const data = lerret.toDataURL(jpeg ? 'image/jpeg' : 'image/png', 0.9)
    return {
      format: jpeg ? 'jpeg' : 'png',
      data: data.slice(data.indexOf(',') + 1),
      forhold: lerret.height / lerret.width,
      navn: fil.name,
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}
