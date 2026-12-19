/**
 * Kartbildet rundt en post, gjort om til tekst klokka kan tegne selv.
 *
 * Klokka kan ikke hente PNG-en rett: `makeImageRequest` går via en Garmin-
 * tjeneste som aldri når serveren vår, og `makeWebRequest` kan bare gi JSON
 * eller tekst på en fēnix 6 (API 3.x). Bildet sendes derfor som JSON, én
 * tekst per rad, og klokka tegner radene inn i et bilde i minnet.
 *
 * Skjermen har 64 farger, to biter per fargekanal (0x00, 0x55, 0xAA, 0xFF).
 * Hver farge er dermed et tall fra 0 til 63, `r * 16 + g * 4 + b`. En rad er
 * en rekke fargeløp, to tegn hver: fargen, og lengden minus én. Lengre løp
 * deles. Tegnene er `0-9A-Za-z-_`, så teksten trenger aldri escaping i JSON.
 */
import { inflateSync } from 'node:zlib'

/**
 * Så mange rader sendes i ett svar. Et helt bilde på 280 × 280 er rundt 55 kB,
 * og klokka avviser et svar på 43 kB (-402); 35 rader er 7–8 kB, som er så
 * mye som er prøvd og virker.
 */
export const RADER_PER_DEL = 35

/**
 * Flest rader klokka kan be om i ett svar (`/<første rad>/<antall>`). Hver
 * forespørsel koster et par sekunder over Bluetooth, så klokka ber om 70
 * (rundt 18 kB) og halverer selv om svaret blir for stort.
 */
export const MAKS_RADER_PER_DEL = 140

/**
 * Så mange rader tegnet eldre utgaver av klokkeappen per tikk, men aldri
 * flere enn det som er igjen av biten den har fått. Nyere utgaver tegner
 * etter antall løp og sier fra med `?lop=1` (se `raderEtterStørrelse`).
 */
export const RADER_PER_TIKK = 18

/**
 * Flest fargeløp klokka får tegne i ett tikk. Hvert løp er noen titalls
 * instruksjoner, og blir det for mange i samme kall, stopper vakthunden
 * appen («Code Executed Too Long»). På fēnix 6X Pro gikk 2306 løp, mens 2463
 * krasjet (et klubbløp, post 31, 6. desember 2026). Grensen her har god
 * margin under det som er prøvd.
 */
export const MAKS_LØP_PER_TIKK = 1900

/**
 * Hvor mange rader fra `fra` ett svar kan ha, høyst `antall`, uten at noe
 * tikk på klokka får mer enn `MAKS_LØP_PER_TIKK` løp å tegne.
 *
 * Klokka tegner en bit `RADER_PER_TIKK` rader om gangen fra starten av biten,
 * og den siste gruppen er det som er igjen. Biten slutter derfor rett før
 * raden som ville gjort en gruppe for tung; neste bit begynner en ny gruppe
 * der. Et detaljert kart gir da flere og mindre biter, et enkelt kart like
 * store som før. Bildet blir det samme.
 */
export function raderIDelen(
  r: string[],
  fra: number,
  antall: number,
  maksLøp = MAKS_LØP_PER_TIKK,
): number {
  const slutt = Math.min(r.length, fra + antall)
  let iGruppe = 0
  let løp = 0
  for (let y = fra; y < slutt; y++) {
    if (iGruppe === RADER_PER_TIKK) {
      iGruppe = 0
      løp = 0
    }
    const n = r[y]!.length / 2
    if (iGruppe > 0 && løp + n > maksLøp) return y - fra
    iGruppe++
    løp += n
  }
  return slutt - fra
}

/**
 * Flest tegn med rader i ett svar til en klokke som tegner etter antall løp
 * (`?lop=1`). Klokka avviser et svar på 43 kB (-402); 70 rader på et vanlig
 * kart er rundt 18 kB.
 */
export const MAKS_TEGN_PER_DEL = 24000

/**
 * Hvor mange rader fra `fra` ett svar kan ha, høyst `antall`, til en klokke
 * som selv fordeler tegningen etter antall løp. Bare svarets størrelse
 * begrenser biten, så et detaljert kart ikke gir et svar klokka avviser.
 */
export function raderEtterStørrelse(
  r: string[],
  fra: number,
  antall: number,
  maksTegn = MAKS_TEGN_PER_DEL,
): number {
  const slutt = Math.min(r.length, fra + antall)
  let tegn = 0
  for (let y = fra; y < slutt; y++) {
    // Anførselstegn og komma rundt hver rad.
    const n = r[y]!.length + 3
    if (y > fra && tegn + n > maksTegn) return y - fra
    tegn += n
  }
  return slutt - fra
}

const TEGN = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_'
const MAKS_LØP = TEGN.length

export interface Bildepiksler {
  bredde: number
  høyde: number
  /** RGBA, fire byte per piksel. */
  rgba: Uint8Array
}

/** Klokkas utgave av bildet: bredden og radene. */
export interface Klokkerader {
  w: number
  r: string[]
  /** Paletten bildet er tegnet med, når det har fire farger. */
  p?: number[]
}

/**
 * Leser en PNG med 8 biter per kanal, uten fletting: RGB, RGBA, grå eller grå
 * med alfa. Det er det et lerret i nettleseren lager. `null` for alt annet.
 */
/** Største bildeside `lesPng` godtar, så en misdannet PNG ikke kan spise minnet. */
const MAKS_PNG_SIDE = 2048

export function lesPng(fil: Uint8Array): Bildepiksler | null {
  const data = Buffer.from(fil.buffer, fil.byteOffset, fil.byteLength)
  if (data.length < 33 || data.readUInt32BE(0) !== 0x89504e47) return null
  let bredde = 0
  let høyde = 0
  let fargetype = -1
  const idat: Buffer[] = []
  for (let i = 8; i + 12 <= data.length; ) {
    const lengde = data.readUInt32BE(i)
    if (i + 12 + lengde > data.length) return null
    const type = data.toString('latin1', i + 4, i + 8)
    const innhold = data.subarray(i + 8, i + 8 + lengde)
    if (type === 'IHDR') {
      if (lengde < 13) return null
      bredde = innhold.readUInt32BE(0)
      høyde = innhold.readUInt32BE(4)
      const bitdybde = innhold[8]
      fargetype = innhold[9]!
      if (bitdybde !== 8 || innhold[12] !== 0) return null
    } else if (type === 'IDAT') {
      idat.push(innhold)
    } else if (type === 'IEND') {
      break
    }
    i += 12 + lengde
  }
  const kanaler = { 0: 1, 2: 3, 4: 2, 6: 4 }[fargetype]
  if (
    !kanaler ||
    bredde === 0 ||
    høyde === 0 ||
    bredde > MAKS_PNG_SIDE ||
    høyde > MAKS_PNG_SIDE
  ) {
    return null
  }

  const linje = bredde * kanaler
  const forventet = høyde * (linje + 1)
  let rå: Buffer
  try {
    rå = inflateSync(Buffer.concat(idat), { maxOutputLength: forventet })
  } catch {
    return null
  }
  if (rå.length < forventet) return null

  // Fjern filtrene rad for rad (PNG-spesifikasjonen, kapittel 9).
  const ut = new Uint8Array(høyde * linje)
  for (let y = 0; y < høyde; y++) {
    const filter = rå[y * (linje + 1)]!
    const inn = y * (linje + 1) + 1
    const rad = y * linje
    for (let x = 0; x < linje; x++) {
      const a = x >= kanaler ? ut[rad + x - kanaler]! : 0
      const b = y > 0 ? ut[rad - linje + x]! : 0
      const c = x >= kanaler && y > 0 ? ut[rad - linje + x - kanaler]! : 0
      let v = rå[inn + x]!
      if (filter === 1) v += a
      else if (filter === 2) v += b
      else if (filter === 3) v += (a + b) >> 1
      else if (filter === 4) {
        const p = a + b - c
        const pa = Math.abs(p - a)
        const pb = Math.abs(p - b)
        const pc = Math.abs(p - c)
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      } else if (filter !== 0) return null
      ut[rad + x] = v & 0xff
    }
  }

  if (kanaler === 4) return { bredde, høyde, rgba: ut }
  const antall = bredde * høyde
  const rgba = new Uint8Array(antall * 4)
  if (kanaler === 3) {
    for (let i = 0, p = 0, o = 0; i < antall; i++, p += 3, o += 4) {
      rgba[o] = ut[p]!
      rgba[o + 1] = ut[p + 1]!
      rgba[o + 2] = ut[p + 2]!
      rgba[o + 3] = 255
    }
  } else if (kanaler === 2) {
    for (let i = 0, p = 0, o = 0; i < antall; i++, p += 2, o += 4) {
      const g = ut[p]!
      rgba[o] = g
      rgba[o + 1] = g
      rgba[o + 2] = g
      rgba[o + 3] = ut[p + 1]!
    }
  } else {
    for (let i = 0, o = 0; i < antall; i++, o += 4) {
      const g = ut[i]!
      rgba[o] = g
      rgba[o + 1] = g
      rgba[o + 2] = g
      rgba[o + 3] = 255
    }
  }
  return { bredde, høyde, rgba }
}

/** Nærmeste av skjermens 64 farger, med hvitt under det som er gjennomsiktig. */
function farge(rgba: Uint8Array, i: number): number {
  const alfa = rgba[i + 3]! / 255
  const kanal = (v: number) => Math.round((v * alfa + 255 * (1 - alfa)) / 85)
  return kanal(rgba[i]!) * 16 + kanal(rgba[i + 1]!) * 4 + kanal(rgba[i + 2]!)
}

/**
 * De fire fargene klokker med lite minne får (fēnix 5, Forerunner 935 og 245
 * har 128 kB til appen). Med fire farger i paletten tar bildet to biter per
 * piksel: 14 kB for 240 × 240, mot 57 kB med alle 64.
 *
 * Fargene er valgt etter hva kartet viser rundt en post: flatene (åpent, skog
 * og vegetasjon) og alle linjer og punkter i én mørk farge. Koter, stier,
 * steiner og vann skilles da bare på formen.
 */
export const FIRE_FARGER = {
  hvit: 63, // 0xFFFFFF: skog, og det som er lyst
  gul: 57, // 0xFFAA55: åpent, og brunt fyll i veger og fast dekke
  grønn: 25, // 0x55AA55: vegetasjon
  mørk: 0, // 0x000000: koter, stier, steiner, vann
} as const

/** Rekkefølgen paletten sendes i. */
export const FIRE_FARGER_PALETT: number[] = Object.values(FIRE_FARGER)

/**
 * Blått, 0x00AAFF. Et utsnitt der myr og bekker dekker mer enn vegetasjonen,
 * får det i stedet for grønt: der sier myra mer om terrenget enn det grønne,
 * og som mørke streker forsvinner den blant koter og stier. Se `velgBlå`.
 */
export const BLÅ = 11

/** Paletten for et utsnitt som får blått i stedet for grønt. */
export const BLÅ_PALETT: number[] = [FIRE_FARGER.hvit, FIRE_FARGER.gul, BLÅ, FIRE_FARGER.mørk]

/** Om en av skjermens 64 farger er blå: myr, bekker og vann, ikke lilla. */
export function erBlå(f: number): boolean {
  const r = (f >> 4) & 3
  const g = (f >> 2) & 3
  const b = f & 3
  return b >= 2 && b > r && b >= g && g >= r
}

/**
 * Hvilken av de fire fargene en av skjermens 64 farger blir. Med `blå` er
 * paletten `BLÅ_PALETT`: det blå blir blått, og det grønne hvitt.
 */
export function tilFireFarger(f: number, blå = false): number {
  const r = (f >> 4) & 3
  const g = (f >> 2) & 3
  const b = f & 3
  const maks = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  if (maks <= 1) return FIRE_FARGER.mørk
  if (blå && erBlå(f)) return BLÅ
  // Gult, også det lyse (vanskelig åpent), er åpent. Brunt fyll (veg og fast
  // dekke, brun 50 %) får samme farge: det er en flate, ikke en strek.
  if (r === 3 && g >= 2 && b <= 2) return FIRE_FARGER.gul
  // Grønt, også det lyse, og olivengrønt (gul + grønn 50 %).
  if (g >= 2 && g >= r && g > b) return blå ? FIRE_FARGER.hvit : FIRE_FARGER.grønn
  // Grått, nesten hvitt og lyse blåflater er bakgrunn; mørkt blått er vann.
  if (min >= 2) return FIRE_FARGER.hvit
  if (b > r && b >= g) return min >= 1 ? FIRE_FARGER.hvit : FIRE_FARGER.mørk
  // Resten, som rødbrunt (koter, jord), er linjer.
  return FIRE_FARGER.mørk
}

export interface Klokkevalg {
  /**
   * Bare et kvadrat med denne siden midt i bildet: posten står midt i, og
   * en mindre skjerm ser uansett bare midten.
   */
  side?: number
  /** Fire farger i stedet for 64, se `FIRE_FARGER`. */
  fireFarger?: boolean
}

/** Så langt unna en blå piksel ser etter noe som ikke er blått. */
const STREKBREDDE = 2

/** Hva hver piksel er av blått, se `blåttI`. */
export const IKKE_BLÅ = 0
export const BLÅ_STREK = 1
export const BLÅ_FLATE = 2

/** Om en av skjermens 64 farger er lilla, som skraveringen for forbudt område. */
export function erLilla(f: number): boolean {
  const r = (f >> 4) & 3
  const g = (f >> 2) & 3
  const b = f & 3
  return r >= 2 && b >= 2 && g <= 1
}

/**
 * Skiller blå streker (myr, bekker, kanten av et vann) fra blå flater (åpent
 * vann). En blå piksel er en strek når en av pikslene `STREKBREDDE` til siden,
 * over eller under ikke er blå; inne i et vann er alle blå. Lilla regnes som
 * blått her: skraveringen for forbudt område over et vann deler det ellers
 * opp i ruter som alle ser ut som streker.
 */
export function blåttI(koder: Uint8Array, w: number, h: number): Uint8Array {
  const ut = new Uint8Array(w * h)
  const blå = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return true
    const f = koder[y * w + x]!
    return erBlå(f) || erLilla(f)
  }
  const d = STREKBREDDE
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!erBlå(koder[y * w + x]!)) continue
      const strek = !blå(x - d, y) || !blå(x + d, y) || !blå(x, y - d) || !blå(x, y + d)
      ut[y * w + x] = strek ? BLÅ_STREK : BLÅ_FLATE
    }
  }
  return ut
}

/**
 * Om utsnittet skal ha blått i stedet for grønt: når myr og bekker dekker mer
 * enn vegetasjonen. Bare blå streker teller, ikke åpent vann: et vann kjennes
 * igjen på formen også uten blått, mens et skogområde ved et vann ville mistet
 * all vegetasjonen.
 */
export function velgBlå(koder: Uint8Array, w: number, h: number, blått = blåttI(koder, w, h)): boolean {
  let streker = 0
  let grønn = 0
  for (let i = 0; i < w * h; i++) {
    if (blått[i] === BLÅ_STREK) streker++
    else if (blått[i] === IKKE_BLÅ && tilFireFarger(koder[i]!) === FIRE_FARGER.grønn) grønn++
  }
  return streker > grønn
}

/** Bildet som fargeløp, én tekst per rad. */
export function tilKlokkerader(
  { bredde, høyde, rgba }: Bildepiksler,
  { side, fireFarger = false }: Klokkevalg = {},
): Klokkerader {
  const w = side ? Math.min(side, bredde) : bredde
  const h = side ? Math.min(side, høyde) : høyde
  const x0 = Math.floor((bredde - w) / 2)
  const y0 = Math.floor((høyde - h) / 2)
  // Fargene i utsnittet, én gang: valget av palett trenger dem alle.
  const koder = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) koder[y * w + x] = farge(rgba, ((y0 + y) * bredde + x0 + x) * 4)
  }
  const blått = fireFarger ? blåttI(koder, w, h) : null
  const blå = blått !== null && velgBlå(koder, w, h, blått)
  let sluttKoder = koder
  if (blått) {
    const lut = new Uint8Array(64)
    for (let k = 0; k < 64; k++) lut[k] = tilFireFarger(k, blå)
    sluttKoder = new Uint8Array(w * h)
    for (let i = 0; i < sluttKoder.length; i++) {
      // Med grønn palett er åpent vann hvitt, med en mørk kant.
      sluttKoder[i] = !blå && blått[i] === BLÅ_FLATE ? FIRE_FARGER.hvit : lut[koder[i]!]!
    }
  }
  const r: string[] = []
  for (let y = 0; y < h; y++) {
    const radStart = y * w
    let rad = ''
    let x = 0
    while (x < w) {
      const f = sluttKoder[radStart + x]!
      let n = 1
      while (x + n < w && n < MAKS_LØP && sluttKoder[radStart + x + n] === f) n++
      rad += TEGN[f]! + TEGN[n - 1]!
      x += n
    }
    r.push(rad)
  }
  return fireFarger ? { w, r, p: blå ? BLÅ_PALETT : FIRE_FARGER_PALETT } : { w, r }
}
