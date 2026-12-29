/**
 * Leser et spor fra en GPX- eller FIT-fil, til samme form som loggsporene.
 *
 * Den som har løpt med en klokke eller en app som ikke deler posisjonen, kan
 * laste opp sporet etterpå og se det over kartet — og om hen var innom
 * postene. Se lib/postnaerhet.ts.
 *
 * Ingen avhengigheter, og ingen `DOMParser`, så serveren leser filene likt
 * (se lib/lopsspor.ts): GPX leses med en liten leser for punktene, og FIT med
 * en liten leser her som bare bryr seg om posisjonene. FIT-formatet er langt
 * større enn det, men alt annet hoppes over etter lengden definisjonen oppgir.
 */

/** `[lat, lon, tid]`, tid i ms. Samme form som `Loggspor.punkter`. */
export type Sporpunkt = [number, number, number]

/**
 * En pulsmåling: `[tid, slag i minuttet]`, tid i ms. Pulsen er en egen rekke
 * ved siden av punktene, siden klokka måler den også der den ikke har posisjon,
 * og siden den er en helseopplysning som ikke skal følge med sporet til alle.
 */
export type Pulspunkt = [number, number]

/** Flere punkter enn dette, og sporet tynnes jevnt ut. Et døgn med 1 Hz. */
export const MAKS_PUNKTER = 20_000

/**
 * Leser en GPX-fil: spor- og rutepunkter, i rekkefølgen de står.
 *
 * Uten XML-parser, som `silPpen` på serveren: serveren har ingen `DOMParser`
 * og skal lese de samme filene likt, se lib/lopsspor.ts. GPX er flatt nok til
 * det — et punkt er et element med `lat` og `lon`, og kanskje en `<time>`.
 */
export function lesGpx(tekst: string): Sporpunkt[] {
  if (!/<(?:[\w.-]+:)?gpx[\s>]/.test(tekst) || !/<\/(?:[\w.-]+:)?gpx\s*>/.test(tekst)) {
    throw new Error('Fila er ikke gyldig GPX.')
  }
  return (gpxPunkter(tekst) ?? []).map(({ lat, lon, tid }) => [lat, lon, tid])
}

/** Pulsen i en GPX-fil, fra utvidelsene til punktene (`gpxtpx:hr` hos Garmin og Strava). */
export function lesGpxPuls(tekst: string): Pulspunkt[] {
  return (gpxPunkter(tekst) ?? []).flatMap(({ tid, innhold }): Pulspunkt[] => {
    const treff = innhold.match(/<(?:[\w.-]+:)?(?:hr|heartrate)\s*>\s*(\d+(?:\.\d+)?)\s*</i)
    const slag = treff ? Math.round(Number(treff[1])) : 0
    return gyldigPuls(slag) ? [[tid, slag]] : []
  })
}

/** Punktene i sporet. En fil uten spor kan ha en rute — en planlagt vei er også en vei å vise. */
function gpxPunkter(tekst: string): GpxPunkt[] | null {
  return lesPunkter(tekst, 'trkpt') ?? lesPunkter(tekst, 'rtept')
}

interface GpxPunkt {
  lat: number
  lon: number
  tid: number
  /** Det som står inni punktet, til det andre leserne trenger. */
  innhold: string
}

/** Punktene i elementene med navnet, eller `null` når fila ikke har noen. */
function lesPunkter(tekst: string, element: string): GpxPunkt[] | null {
  const mønster = new RegExp(
    `<(?:[\\w.-]+:)?${element}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</(?:[\\w.-]+:)?${element}\\s*>)`,
    'g',
  )
  const punkter: GpxPunkt[] = []
  let i = 0
  let funnet = false
  for (const treff of tekst.matchAll(mønster)) {
    funnet = true
    const lat = Number(attributt(treff[1], 'lat'))
    const lon = Number(attributt(treff[1], 'lon'))
    const indeks = i++
    if (!gyldig(lat, lon)) continue
    const tidTekst = treff[2]?.match(/<(?:[\w.-]+:)?time\s*>([^<]*)</)?.[1]?.trim()
    const tid = tidTekst ? Date.parse(tidTekst) : NaN
    // Uten tid står punktene ett sekund fra hverandre: da deles sporet ikke
    // opp, og rekkefølgen er den fila har.
    punkter.push({ lat, lon, tid: Number.isFinite(tid) ? tid : indeks * 1000, innhold: treff[2] ?? '' })
  }
  return funnet ? punkter : null
}

function attributt(attributter: string, navn: string): string | null {
  const treff = attributter.match(new RegExp(`(?:^|\\s)${navn}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`))
  return treff ? (treff[1] ?? treff[2]) : null
}

/** Sekunder fra 1970 til FIT-tidens nullpunkt, 31.12.1989. */
const FIT_EPOKE_S = 631_065_600
/** Grader per «semicircle», FIT-enheten for breddegrad og lengdegrad. */
const GRAD_PER_SEMI = 180 / 2 ** 31
/** Den globale meldingen `record`, ett punkt i aktiviteten. */
const RECORD = 20
/** Feltet `heart_rate` i `record`: ett byte, 0xFF er «ikke målt». */
const PULSFELT = 3

interface Felt {
  nr: number
  størrelse: number
}
interface Definisjon {
  global: number
  little: boolean
  felt: Felt[]
  /** Samlet størrelse på utviklerfeltene, som bare hoppes over. */
  utvikler: number
}

/**
 * Leser en FIT-fil: posisjonene i `record`-meldingene, med tid.
 *
 * Komprimerte tidsstempler (header med høyeste bit satt) regnes ut fra det
 * forrige fulle stempelet, slik formatet sier. Flere filer etter hverandre i
 * samme fil — det Garmin kaller «chained» — leses alle.
 */
export function lesFit(buffer: ArrayBuffer): Sporpunkt[] {
  return lesFitAlt(buffer).punkter
}

/** Pulsen i en FIT-fil, også fra meldingene uten posisjon. */
export function lesFitPuls(buffer: ArrayBuffer): Pulspunkt[] {
  return lesFitAlt(buffer).puls
}

interface Fitdata {
  punkter: Sporpunkt[]
  puls: Pulspunkt[]
}

function lesFitAlt(buffer: ArrayBuffer): Fitdata {
  const v = new DataView(buffer)
  const ut: Fitdata = { punkter: [], puls: [] }
  if (v.byteLength < 12) throw new Error('Fila er ikke en FIT-fil.')
  let start = 0
  while (start + 12 <= v.byteLength) {
    const hodelengde = v.getUint8(start)
    if (hodelengde < 12) {
      if (start === 0) throw new Error('Fila er ikke en FIT-fil.')
      break
    }
    const datalengde = v.getUint32(start + 4, true)
    const merke = String.fromCharCode(
      v.getUint8(start + 8),
      v.getUint8(start + 9),
      v.getUint8(start + 10),
      v.getUint8(start + 11),
    )
    if (merke !== '.FIT') {
      if (start === 0) throw new Error('Fila er ikke en FIT-fil.')
      break
    }
    const slutt = Math.min(start + hodelengde + datalengde, v.byteLength)
    lesFitDel(v, start + hodelengde, slutt, ut)
    // To byte sjekksum etter dataene.
    start = slutt + 2
  }
  return ut
}

function lesFitDel(v: DataView, fra: number, til: number, ut: Fitdata) {
  const definisjoner = new Map<number, Definisjon>()
  let sisteTid = 0
  let p = fra
  while (p < til) {
    const hode = v.getUint8(p++)
    if (hode & 0x80) {
      // Komprimert tidsstempel: en datamelding med de fem nederste bitene av
      // tiden i hodet.
      const lokal = (hode >> 5) & 0x03
      const forskyvning = hode & 0x1f
      let tid = ((sisteTid & ~0x1f) >>> 0) + forskyvning
      if (forskyvning < (sisteTid & 0x1f)) tid += 0x20
      sisteTid = tid
      const def = definisjoner.get(lokal)
      if (!def) throw new Error('Fila er skadet: data uten definisjon.')
      p = lesData(v, p, til, def, tid, ut, (t) => (sisteTid = t))
    } else if (hode & 0x40) {
      if (p + 5 > til) break
      const lokal = hode & 0x0f
      const medUtvikler = Boolean(hode & 0x20)
      const little = v.getUint8(p + 1) === 0
      const global = v.getUint16(p + 2, little)
      const antall = v.getUint8(p + 4)
      p += 5
      if (p + antall * 3 > til) break
      const felt: Felt[] = []
      for (let i = 0; i < antall; i++) {
        felt.push({ nr: v.getUint8(p), størrelse: v.getUint8(p + 1) })
        p += 3
      }
      let utvikler = 0
      if (medUtvikler) {
        if (p + 1 > til) break
        const n = v.getUint8(p++)
        if (p + n * 3 > til) break
        for (let i = 0; i < n; i++) {
          utvikler += v.getUint8(p + 1)
          p += 3
        }
      }
      definisjoner.set(lokal, { global, little, felt, utvikler })
    } else {
      const def = definisjoner.get(hode & 0x0f)
      if (!def) throw new Error('Fila er skadet: data uten definisjon.')
      p = lesData(v, p, til, def, null, ut, (t) => (sisteTid = t))
    }
  }
}

/** Leser én datamelding fra `p`, og gir posisjonen etter den. */
function lesData(
  v: DataView,
  p: number,
  til: number,
  def: Definisjon,
  komprimertTid: number | null,
  ut: Fitdata,
  settTid: (t: number) => void,
): number {
  let lat: number | null = null
  let lon: number | null = null
  let slag = 0
  let tid = komprimertTid
  for (const f of def.felt) {
    if (p + f.størrelse > til) return til
    if (f.nr === 253 && f.størrelse === 4) {
      const t = v.getUint32(p, def.little)
      if (t !== 0xffffffff) {
        tid = t
        settTid(t)
      }
    } else if (def.global === RECORD && f.størrelse === 4 && (f.nr === 0 || f.nr === 1)) {
      const verdi = v.getInt32(p, def.little)
      // 0x7FFFFFFF er «ugyldig»: klokka hadde ingen posisjon.
      if (verdi !== 0x7fffffff) {
        if (f.nr === 0) lat = verdi * GRAD_PER_SEMI
        else lon = verdi * GRAD_PER_SEMI
      }
    } else if (def.global === RECORD && f.størrelse === 1 && f.nr === PULSFELT) {
      slag = v.getUint8(p)
    }
    p += f.størrelse
  }
  p += def.utvikler
  if (def.global === RECORD && tid !== null) {
    const ms = (tid + FIT_EPOKE_S) * 1000
    if (lat !== null && lon !== null && gyldig(lat, lon)) ut.punkter.push([lat, lon, ms])
    if (gyldigPuls(slag)) ut.puls.push([ms, slag])
  }
  return p
}

/** 0 og 255 er «ikke målt», og utenfor dette er det målingen som er feil. */
export function gyldigPuls(slag: number) {
  return slag >= 30 && slag <= 240
}

function gyldig(lat: number, lon: number) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180 &&
    // (0, 0) er en enhet uten posisjon, ikke et sted i Guineabukta.
    !(lat === 0 && lon === 0)
  )
}

/** Tynner sporet jevnt ut til høyst `maks` punkter, med første og siste med. */
export function tynn(punkter: Sporpunkt[], maks = MAKS_PUNKTER): Sporpunkt[] {
  if (punkter.length <= maks) return punkter
  const steg = (punkter.length - 1) / (maks - 1)
  return Array.from({ length: maks }, (_, i) => punkter[Math.round(i * steg)])
}

/**
 * Leser en fil etter endelsen, med alle punktene, eller sier hvorfor ikke.
 * Serveren bruker denne til løpssporene, som aldri tynnes.
 */
export function lesSporbytes(filnavn: string, data: Uint8Array): Sporpunkt[] {
  const navn = filnavn.toLowerCase()
  let punkter: Sporpunkt[]
  if (navn.endsWith('.gpx')) punkter = lesGpx(new TextDecoder().decode(data))
  else if (navn.endsWith('.fit')) {
    punkter = lesFit(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer)
  } else throw new Error('Bare GPX- og FIT-filer kan lastes opp.')
  if (punkter.length === 0) throw new Error('Fant ingen posisjoner i fila.')
  return punkter
}

/**
 * Pulsen i en fil, i tidsrekkefølge, eller tom når den ikke har noen. Serveren
 * leser den av originalfila, også for spor som ble lastet opp før pulsen ble
 * vist. En fil som ikke kan leses, har ingen puls.
 */
export function lesPulsbytes(filnavn: string, data: Uint8Array): Pulspunkt[] {
  const navn = filnavn.toLowerCase()
  try {
    const puls = navn.endsWith('.gpx')
      ? lesGpxPuls(new TextDecoder().decode(data))
      : navn.endsWith('.fit')
        ? lesFitPuls(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer)
        : []
    return puls.sort((a, b) => a[0] - b[0])
  } catch {
    return []
  }
}

/** Leser en opplastet fil til et spor på enheten, tynnet til `MAKS_PUNKTER`, med pulsen når den har noen. */
export async function lesSporfil(fil: File): Promise<{ punkter: Sporpunkt[]; puls?: Pulspunkt[] }> {
  const data = new Uint8Array(await fil.arrayBuffer())
  const punkter = tynn(lesSporbytes(fil.name, data))
  const puls = lesPulsbytes(fil.name, data)
  return puls.length > 0 ? { punkter, puls } : { punkter }
}
