import crsGridsTabell from 'ocad2geojson/src/ocad-reader/crs-grids'
import { projDefinition, type MapCrs } from './geo'

/**
 * Koordinatsystemet i en OCAD-kartfil, og å arve det fra kartet som er i bruk.
 *
 * OCAD lagrer georefereringen i skalaparameteret (parameterstreng 1039):
 * origo (`x`, `y`), målestokk (`m`), grivasjon (`a`) og hvilket koordinatsystem
 * origo er oppgitt i (`i`, OCADs egen nummerering). Lagres kartet med
 * koordinatsystemet nullstilt — i1000, «ingen» — står origo der fortsatt, men
 * appen kan ikke lenger regne det om til GPS-posisjoner. Det skjedde med et
 * klubbløp: en ny utgave av kartet var lik den forrige på alt unntatt `i`.
 *
 * Har den nye fila samme origo, målestokk og grivasjon som kartet den skal
 * erstatte, er det trygt å skrive koordinatsystemet tilbake. Det er ett felt i
 * én streng, og strengen har fast plass i fila — resten av fila røres ikke.
 */

/** Parameterstrengtypen for målestokk og georeferering. */
const SKALAPARAMETER = 1039

/** Plassen til `stringIndexBlock` i filhodet. */
const STRENGINDEKS_I_HODET = 32
/** Strengindeksen begynner med en peker til neste blokk. */
const BLOKKHODE = 4
const PER_BLOKK = 256
const OPPFØRING = 16

/** OCAD-rutenett-id, EPSG-kode, katalog og navn, fra ocad2geojson. */
type Rutenett = [number, number, string | null, string | null]
const RUTENETT = crsGridsTabell as unknown as Rutenett[]

/** Skalaparameteret slik det står i fila. */
export interface OcadKoordinatsystem {
  easting: number
  northing: number
  scale: number
  /** OCADs nummer på koordinatsystemet; 1000 betyr «ingen». */
  rutenett: number
  /** EPSG-koden rutenettet svarer til, eller null. */
  code: number | null
  /** I grader, som ellers i appen. */
  grivation: number
}

interface Streng {
  pos: number
  plass: number
  tekst: string
}

function finnSkalaparameter(bytes: Uint8Array): Streng | null {
  if (bytes.length < STRENGINDEKS_I_HODET + 4) return null
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (dv.getUint16(0, true) !== 0x0cad) return null

  let blokk = dv.getInt32(STRENGINDEKS_I_HODET, true)
  const besøkt = new Set<number>()
  while (
    blokk > 0 &&
    !besøkt.has(blokk) &&
    blokk + BLOKKHODE + PER_BLOKK * OPPFØRING <= bytes.length
  ) {
    besøkt.add(blokk)
    for (let i = 0; i < PER_BLOKK; i++) {
      const oppføring = blokk + BLOKKHODE + i * OPPFØRING
      const pos = dv.getInt32(oppføring, true)
      const plass = dv.getInt32(oppføring + 4, true)
      const type = dv.getInt32(oppføring + 8, true)
      if (type !== SKALAPARAMETER || pos <= 0 || plass <= 0) continue
      if (pos + plass > bytes.length) return null
      let slutt = pos
      while (slutt < pos + plass && bytes[slutt] !== 0) slutt++
      const tekst = new TextDecoder().decode(bytes.subarray(pos, slutt))
      return { pos, plass, tekst }
    }
    blokk = dv.getInt32(blokk, true)
  }
  return null
}

/** Feltene i en parameterstreng: `<første>\t<kode><verdi>\t…`. */
function felt(tekst: string): Map<string, string> {
  const ut = new Map<string, string>()
  for (const del of tekst.split('\t').slice(1)) {
    if (del && !ut.has(del[0])) ut.set(del[0], del.slice(1))
  }
  return ut
}

/** EPSG-koden til et OCAD-rutenett, hvis appen kan regne i den. */
function epsgFor(rutenett: number): number | null {
  const treff = RUTENETT.find((g) => g[0] === rutenett)
  return treff && treff[1] && projDefinition(treff[1]) ? treff[1] : null
}

/** OCAD-rutenettet for en EPSG-kode, det første i tabellen som passer. */
export function rutenettFor(epsg: number): number | null {
  return RUTENETT.find((g) => g[1] === epsg)?.[0] ?? null
}

/** Leser skalaparameteret, eller null hvis fila ikke har et vi forstår. */
export function lesKoordinatsystem(buffer: ArrayBuffer): OcadKoordinatsystem | null {
  const streng = finnSkalaparameter(new Uint8Array(buffer))
  if (!streng) return null
  const f = felt(streng.tekst)
  const tall = (k: string) => Number(f.get(k) ?? NaN)
  const easting = tall('x')
  const northing = tall('y')
  const scale = tall('m')
  if (![easting, northing, scale].every(Number.isFinite)) return null
  const rutenett = Number.isFinite(tall('i')) ? tall('i') : 1000
  const grivation = Number.isFinite(tall('a')) ? tall('a') : 0
  return { easting, northing, scale, rutenett, code: epsgFor(rutenett), grivation }
}

/** Hva som skjer med georefereringen hvis den nye kartfila tas i bruk. */
export type Koordinatsjekk =
  /** Ingenting går tapt: fila er georeferert, eller det gjeldende kartet var det ikke. */
  | { kind: 'ok' }
  /** Fila mangler koordinatsystem, men ligger likt — det kan arves. */
  | { kind: 'kan-arve'; navn: string }
  /** Fila mangler koordinatsystem og ligger ikke likt. Kalibrering trengs. */
  | { kind: 'mangler' }

/** Toleransen for at origo er «det samme», i meter. */
const ORIGO_TOLERANSE = 0.5
/** Og for grivasjonen, i grader. */
const GRIVASJON_TOLERANSE = 0.001

/**
 * Holder den nye kartfila opp mot kartet som er i bruk.
 *
 * Bare et kart som er georeferert av seg selv har noe å miste. Er det gjeldende
 * kartet kalibrert for hånd, ligger kalibreringen på arrangementet og overlever
 * byttet uansett.
 */
export function sjekkKoordinatsystem(
  ny: ArrayBuffer,
  gjeldende: MapCrs,
): Koordinatsjekk {
  if (!gjeldende.code || !projDefinition(gjeldende.code)) return { kind: 'ok' }
  const lest = lesKoordinatsystem(ny)
  if (lest?.code) return { kind: 'ok' }
  if (
    lest &&
    rutenettFor(gjeldende.code) !== null &&
    lest.scale === gjeldende.scale &&
    Math.abs(lest.easting - gjeldende.easting) <= ORIGO_TOLERANSE &&
    Math.abs(lest.northing - gjeldende.northing) <= ORIGO_TOLERANSE &&
    Math.abs(lest.grivation - (gjeldende.grivation ?? 0)) <= GRIVASJON_TOLERANSE
  ) {
    return { kind: 'kan-arve', navn: gjeldende.name ?? `EPSG:${gjeldende.code}` }
  }
  return { kind: 'mangler' }
}

/**
 * Skriver koordinatsystemet til `gjeldende` inn i en kopi av kartfila.
 *
 * Bare `i`-feltet endres. Får ikke strengen plass der den står, eller leses
 * kopien ikke tilbake med det koordinatsystemet som var meningen, kastes en
 * feil framfor å gi fra seg en fil som er halvveis rettet.
 */
export function arvKoordinatsystem(ny: ArrayBuffer, gjeldende: MapCrs): ArrayBuffer {
  const rutenett = gjeldende.code ? rutenettFor(gjeldende.code) : null
  if (rutenett === null) {
    throw new Error('Kartet som er i bruk har et koordinatsystem OCAD ikke har et nummer for.')
  }
  const bytes = new Uint8Array(ny.slice(0))
  const streng = finnSkalaparameter(bytes)
  if (!streng) throw new Error('Fant ikke målestokk og koordinatsystem i kartfila.')

  const deler = streng.tekst.split('\t')
  const i = deler.findIndex((d, n) => n > 0 && d[0] === 'i')
  if (i > 0) deler[i] = `i${rutenett}`
  else deler.push(`i${rutenett}`)

  const kodet = new TextEncoder().encode(deler.join('\t'))
  if (kodet.length + 1 > streng.plass) {
    throw new Error('Koordinatsystemet får ikke plass i kartfila. Rett det i OCAD i stedet.')
  }
  bytes.fill(0, streng.pos, streng.pos + streng.plass)
  bytes.set(kodet, streng.pos)

  const ut = bytes.buffer as ArrayBuffer
  if (lesKoordinatsystem(ut)?.code !== gjeldende.code) {
    throw new Error('Klarte ikke å skrive koordinatsystemet inn i kartfila.')
  }
  return ut
}
