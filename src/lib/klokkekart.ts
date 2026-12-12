/**
 * Kartbildene klokka viser rundt postene.
 *
 * En Garmin-klokke kan ikke lese OCAD, og har hverken minne eller regnekraft
 * til å tegne et o-kart. Telefonen som har kartet, tegner derfor ett lite
 * bilde rundt hver post og laster dem opp. Klokka henter bildet til posten den
 * viser vei til, og tegner trådkorset og din egen posisjon oppå selv — så
 * bildet kan brukes om igjen mens du nærmer deg, og statusene kan endre seg
 * uten at noe tegnes på nytt.
 *
 * Bildene står med kartets egen «opp» øverst, slik papirkartet holdes. Klokka
 * kan ikke rotere bilder (fēnix 6 har Connect IQ 3), og et o-kart er uansett
 * tegnet mot magnetisk nord.
 *
 * Klokka får ingen kartprojeksjon. Den får en affin avbildning fra bredde- og
 * lengdegrad til piksler i én felles kartflate, regnet ut her rundt midten av
 * postene — over et par kilometer er feilen langt under en piksel. Bildet til
 * en post har midten i postens piksel, avrundet, så klokka finner selv ut hvor
 * du står på det.
 *
 * Modulen er ren og uten avhengigheter, og importeres av serveren.
 */

/**
 * Bildenes side i piksler: hele skjermen på en fēnix 6X (280 × 280). Klokka
 * tegner bildet midt på, så på en mindre skjerm skjæres kantene bort.
 */
export const BILDE_PIKSLER = 280

/**
 * Så mye større det store bildesettet er, hver vei. Klokkene med AMOLED-skjerm
 * (Forerunner 165, 265, 965 og 970) har 390–454 piksler, og et bilde på 280
 * må forstørres og blir uskarpt. De får samme utsnitt tegnet med 420 piksler,
 * som klokka skalerer det siste lille stykket selv.
 */
export const STOR_FAKTOR = 1.5

/** Siden i det store bildesettet, i piksler. */
export const STOR_PIKSLER = BILDE_PIKSLER * STOR_FAKTOR

/** Meter per piksel: 280 piksler er et utsnitt på 350 meter. */
export const METER_PER_PIKSEL = 1.25

/** Største kartflate som tegnes, på hver led i piksler — 5 km i 1,25 m/px. */
export const MAKS_FLATE_PIKSLER = 4000

/** Største bilde serveren tar imot, i byte. Et detaljrikt bilde er sjelden over 60 kB. */
export const MAKS_BILDE_BYTE = 300 * 1024

/**
 * Kartflisene: hele kartet rundt postene i biter, så klokker som kan dreie et
 * bilde (Connect IQ 4.2), kan vise kartet der du er, ikke bare rundt posten.
 * Flisene ligger i den samme kartflaten som bildene rundt postene, med flis
 * (i, j) fra piksel (i·FLIS_PIKSLER, j·FLIS_PIKSLER); i og j kan være
 * negative, for flisene går ut over flaten. Klokka henter de den trenger,
 * og setter dem sammen selv.
 */
export const FLIS_PIKSLER = 128

/** Så langt ut fra postene flisene går, i meter. */
export const FLIS_MARG_M = 300

/**
 * Så mange fliser hver vei telefonen tegner i én blokk. Å tegne kartet har en
 * fast kostnad per bilde (tegnelista bygges for området), så en blokk på
 * 4 × 4 er langt raskere enn seksten fliser hver for seg.
 */
export const BLOKK_FLISER = 4

/** Flest fliser i et kart: 40 × 40 er 6,4 km på hver led. */
export const MAKS_FLISER = 1600

/** Flisene som dekker kartet, fra og med `i0`/`j0` til og med `i1`/`j1`. */
export interface Flisrutenett {
  i0: number
  i1: number
  j0: number
  j1: number
}

/** Navnet på flis (i, j), slik klokka spør etter den. */
export function flisId(i: number, j: number): string {
  return `${i}_${j}`
}

/** Flis (i, j) fra navnet, eller `null`. */
export function lesFlisId(id: string): { i: number; j: number } | null {
  const m = /^(-?\d{1,4})_(-?\d{1,4})$/.exec(id)
  return m ? { i: Number(m[1]), j: Number(m[2]) } : null
}

/**
 * Flisene rundt postene: rektangelet rundt dem i flatens piksler, med
 * `FLIS_MARG_M` på hver side. Null uten poster, eller når det blir flere
 * enn `MAKS_FLISER`.
 */
export function flisrutenett(
  poster: { px: number; py: number }[],
  meterPerPiksel = METER_PER_PIKSEL,
): Flisrutenett | null {
  if (poster.length === 0) return null
  const marg = FLIS_MARG_M / meterPerPiksel
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of poster) {
    minX = Math.min(minX, p.px)
    minY = Math.min(minY, p.py)
    maxX = Math.max(maxX, p.px)
    maxY = Math.max(maxY, p.py)
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null
  const nett = {
    i0: Math.floor((minX - marg) / FLIS_PIKSLER),
    i1: Math.floor((maxX + marg) / FLIS_PIKSLER),
    j0: Math.floor((minY - marg) / FLIS_PIKSLER),
    j1: Math.floor((maxY + marg) / FLIS_PIKSLER),
  }
  if ((nett.i1 - nett.i0 + 1) * (nett.j1 - nett.j0 + 1) > MAKS_FLISER) return null
  return nett
}

/**
 * Blokkene telefonen tegner: øvre venstre hjørne i flatens piksler, hver
 * `BLOKK_FLISER` fliser på hver led, til de dekker hele rutenettet.
 */
export function flisblokker(nett: Flisrutenett): { id: string; x: number; y: number }[] {
  const blokker: { id: string; x: number; y: number }[] = []
  for (let j = nett.j0; j <= nett.j1; j += BLOKK_FLISER) {
    for (let i = nett.i0; i <= nett.i1; i += BLOKK_FLISER) {
      blokker.push({ id: flisId(i, j), x: i * FLIS_PIKSLER, y: j * FLIS_PIKSLER })
    }
  }
  return blokker
}

export interface Klokkekart {
  /** Merke for innholdet. Endres når kartet eller en post flyttes. */
  v: string
  /** Bildenes side i piksler. */
  r: number
  /**
   * Siden i det store bildesettet, når serveren har det, se `STOR_FAKTOR`.
   * Samme utsnitt og samme avbildning; bare flere piksler.
   */
  stor?: number
  /** Meter per piksel. */
  mpp: number
  /**
   * Fra bredde- og lengdegrad til piksler i kartflaten, med y nedover:
   * `[lat0, lon0, x0, xLat, xLon, y0, yLat, yLon]`, der
   * `x = x0 + xLat·(lat − lat0) + xLon·(lon − lon0)`, og tilsvarende for `y`.
   */
  g: [number, number, number, number, number, number, number, number]
  /**
   * Merket til kartflisene, når serveren har dem, se `FLIS_PIKSLER`. Eget
   * merke, så en post som flyttes, ikke tegner alle flisene på nytt — bare
   * når avbildningen eller rutenettet endres.
   */
  fv?: string
  /** Flisenes side i piksler, `FLIS_PIKSLER`, når `fv` er satt. */
  fl?: number
}

/** Et område i kartets millimeter, med y oppover som i OCAD. */
export interface Mmboks {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** Flaten bildene skjæres ut av, i kartets millimeter. */
export interface Kartflate {
  /** Øvre venstre hjørne er (minX, maxY). */
  område: Mmboks
  /** Piksler per kartmillimeter. */
  skala: number
  bredde: number
  høyde: number
}

/**
 * Flaten som dekker et bilde rundt hver post.
 *
 * `meterPerMm` er hvor mange meter én kartmillimeter er i terrenget — 15 for et
 * kart i 1:15 000. Null når det ikke er noen poster, eller postene ligger så
 * spredt at flaten ville blitt større enn det en telefon tegner i ett.
 */
export function lagKartflate(
  poster: { x: number; y: number }[],
  meterPerMm: number,
): Kartflate | null {
  if (!(meterPerMm > 0) || !Number.isFinite(meterPerMm)) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of poster) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
  }
  if (!Number.isFinite(minX)) return null

  const skala = meterPerMm / METER_PER_PIKSEL
  // Et halvt bilde rundt hver post, og en piksel til for avrundingen.
  const marg = (BILDE_PIKSLER / 2 + 2) / skala
  const bredde = Math.ceil((maxX - minX + 2 * marg) * skala)
  const høyde = Math.ceil((maxY - minY + 2 * marg) * skala)
  if (bredde > MAKS_FLATE_PIKSLER || høyde > MAKS_FLATE_PIKSLER) return null
  return {
    område: { minX: minX - marg, maxX: minX - marg + bredde / skala, maxY: maxY + marg, minY: maxY + marg - høyde / skala },
    skala,
    bredde,
    høyde,
  }
}

/** Fra kartmillimeter til piksler i flaten, med y nedover. */
export function mmTilPiksel(flate: Kartflate, x: number, y: number): { px: number; py: number } {
  return {
    px: (x - flate.område.minX) * flate.skala,
    py: (flate.område.maxY - y) * flate.skala,
  }
}

/**
 * Øvre venstre hjørne av bildet rundt en post, i flatens piksler. Klokka regner
 * ut det samme: postens piksel avrundet, minus et halvt bilde.
 */
export function bildehjørne(midt: { px: number; py: number }): { x: number; y: number } {
  return {
    x: Math.round(midt.px) - BILDE_PIKSLER / 2,
    y: Math.round(midt.py) - BILDE_PIKSLER / 2,
  }
}

/** Fra bredde- og lengdegrad til flatens piksler, slik klokka regner det. */
export function avbild(g: Klokkekart['g'], lat: number, lon: number): { px: number; py: number } {
  const [lat0, lon0, x0, xLat, xLon, y0, yLat, yLon] = g
  return {
    px: x0 + xLat * (lat - lat0) + xLon * (lon - lon0),
    py: y0 + yLat * (lat - lat0) + yLon * (lon - lon0),
  }
}

/**
 * Den affine avbildningen klokka bruker, regnet ut av georefereringen rundt
 * midten av flaten. `tilMm` er georefereringen fra WGS84 til kartets
 * millimeter, se `wgs84ToMm` i lib/geo.ts.
 */
export function lagAvbildning(
  flate: Kartflate,
  tilWgs84: (x: number, y: number) => { lat: number; lon: number },
  tilMm: (lat: number, lon: number) => [number, number],
): Klokkekart['g'] {
  const midtX = (flate.område.minX + flate.område.maxX) / 2
  const midtY = (flate.område.minY + flate.område.maxY) / 2
  const { lat: lat0, lon: lon0 } = tilWgs84(midtX, midtY)
  // Et lite steg, så krumningen ikke kommer med, men stort nok til at
  // flyttallene ikke gjør det: 0,001° er om lag hundre meter.
  const d = 0.001
  const p0 = mmTilPiksel(flate, ...tilMm(lat0, lon0))
  const pLat = mmTilPiksel(flate, ...tilMm(lat0 + d, lon0))
  const pLon = mmTilPiksel(flate, ...tilMm(lat0, lon0 + d))
  return [
    lat0,
    lon0,
    p0.px,
    (pLat.px - p0.px) / d,
    (pLon.px - p0.px) / d,
    p0.py,
    (pLat.py - p0.py) / d,
    (pLon.py - p0.py) / d,
  ]
}

/** Kartet fra en kropp, eller `null` når det ikke er et gyldig klokkekart. */
export function lesKlokkekart(rå: unknown): Klokkekart | null {
  if (!rå || typeof rå !== 'object') return null
  const { v, r, mpp, g, stor, fv, fl } = rå as Record<string, unknown>
  if (typeof v !== 'string' || !/^[\w-]{1,40}$/.test(v)) return null
  if (r !== BILDE_PIKSLER) return null
  if (typeof mpp !== 'number' || !(mpp > 0) || mpp > 100) return null
  if (!Array.isArray(g) || g.length !== 8) return null
  if (!g.every((t) => typeof t === 'number' && Number.isFinite(t))) return null
  if (stor !== undefined && stor !== STOR_PIKSLER) return null
  if (fv !== undefined && (typeof fv !== 'string' || !/^[\w-]{1,40}$/.test(fv))) return null
  if ((fv === undefined) !== (fl === undefined)) return null
  if (fl !== undefined && fl !== FLIS_PIKSLER) return null
  return {
    v,
    r,
    mpp,
    g: g as Klokkekart['g'],
    ...(stor ? { stor } : {}),
    ...(fv ? { fv: fv as string, fl: FLIS_PIKSLER } : {}),
  }
}
