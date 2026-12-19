/**
 * Hele o-kartet som Garmin Custom Map (KMZ), til klokkas egne kartskjermer.
 *
 * En fēnix med kart viser en KMZ som ligger i `GARMIN/CustomMaps/` over sitt
 * eget topokart, når kartet er slått på under kartoppsettet. Fila kan ikke
 * sendes trådløst: den lastes ned her og kopieres over med kabel. Se
 * docs/garmin-kart-fra-ocad.md.
 *
 * Garmin tar bare JPEG-fliser på høyst om lag én megapiksel, og flisene kan
 * ikke dreies: `LatLonBox` står rett nord–sør. O-kartet står i UTM med
 * grivasjon, så hver flis er et utsnitt som følger lengde- og breddegradene.
 * Over én flis er projeksjonen så godt som lineær, så hver flis tegnes fra
 * kartlerretet med én affin matrise, regnet ut her.
 *
 * Modulen er ren: tegningen gjøres i utskriftsarbeideren.
 */

export type Boks = { minX: number; minY: number; maxX: number; maxY: number }

/** Garmin godtar fliser på høyst omtrent én megapiksel. */
export const FLIS = 1024

/** Tak på fliser per kart; klokka har et tak på om lag 100 til sammen. */
export const MAKS_FLISER = 40

/** Meter per piksel i flisene, når kartet er lite nok. */
export const MPP = 1.5

/**
 * Største lerret kartet tegnes på, i piksler. Safari på iPhone gir opp over
 * 16,7 megapiksler, og arbeideren trenger en hjelpeflate like stor.
 */
export const MAKS_LERRET = 12_000_000

/**
 * Rekkefølgen kartet tegnes i. Over 50 legger det seg over vektorkartene
 * (Garmins topokart og OSM-kart i `.img`); på 50 ble det liggende under et
 * OSM-kart på en fēnix 6X Pro.
 */
export const DRAW_ORDER = 60

const M_PER_GRAD_LAT = 110_574

export interface Garminflis {
  navn: string
  bredde: number
  høyde: number
  nord: number
  sør: number
  øst: number
  vest: number
  /**
   * Fra lerretets piksler til flisens, som til `setTransform(a, b, c, d, e, f)`:
   * `x' = a·x + c·y + e`, `y' = b·x + d·y + f`.
   */
  matrise: [number, number, number, number, number, number]
}

export interface Garminkartplan {
  /** Lerretet kartet tegnes på først: `område` i kartmillimeter. */
  lerret: { område: Boks; skala: number; bredde: number; høyde: number }
  fliser: Garminflis[]
  mpp: number
}

/**
 * Lerretet og flisene for et kart som dekker `utstrekning` (kartmillimeter,
 * y oppover). `tilWgs84` og `tilMm` er kartets georeferering. Null når kartet
 * ikke har noen utstrekning.
 */
export function planleggGarminkart(
  utstrekning: Boks,
  tilWgs84: (x: number, y: number) => { lat: number; lon: number },
  tilMm: (lat: number, lon: number) => [number, number],
  valg: { mpp?: number; maksFliser?: number; maksLerret?: number } = {},
): Garminkartplan | null {
  const u = utstrekning
  if (!(u.maxX > u.minX) || !(u.maxY > u.minY)) return null
  const maksFliser = valg.maksFliser ?? MAKS_FLISER
  const maksLerret = valg.maksLerret ?? MAKS_LERRET

  const hjørner = [
    tilWgs84(u.minX, u.minY),
    tilWgs84(u.minX, u.maxY),
    tilWgs84(u.maxX, u.minY),
    tilWgs84(u.maxX, u.maxY),
  ]
  const sør = Math.min(...hjørner.map((p) => p.lat))
  const nord = Math.max(...hjørner.map((p) => p.lat))
  const vest = Math.min(...hjørner.map((p) => p.lon))
  const øst = Math.max(...hjørner.map((p) => p.lon))
  if (![sør, nord, vest, øst].every(Number.isFinite)) return null
  const midtLat = (sør + nord) / 2
  const mPerGradLon = 111_320 * Math.cos((midtLat * Math.PI) / 180)

  // Meter per kartmillimeter, målt langs kartets x-akse midt i kartet.
  const mx = (u.minX + u.maxX) / 2
  const my = (u.minY + u.maxY) / 2
  const a = tilWgs84(mx, my)
  const b = tilWgs84(mx + 10, my)
  const dLat = (b.lat - a.lat) * M_PER_GRAD_LAT
  const dLon = (b.lon - a.lon) * mPerGradLon
  const meterPerMm = Math.hypot(dLat, dLon) / 10
  if (!(meterPerMm > 0)) return null

  // Grovere piksler til både flisene og lerretet holder seg under taket.
  let mpp = valg.mpp ?? MPP
  let b2 = 0
  let h2 = 0
  let kol = 0
  let rad = 0
  let lerret = { bredde: 0, høyde: 0, skala: 0 }
  for (let i = 0; i < 200; i++) {
    b2 = Math.ceil(((øst - vest) * mPerGradLon) / mpp)
    h2 = Math.ceil(((nord - sør) * M_PER_GRAD_LAT) / mpp)
    kol = Math.ceil(b2 / FLIS)
    rad = Math.ceil(h2 / FLIS)
    const skala = meterPerMm / mpp
    lerret = {
      skala,
      bredde: Math.ceil((u.maxX - u.minX) * skala),
      høyde: Math.ceil((u.maxY - u.minY) * skala),
    }
    if (kol * rad <= maksFliser && lerret.bredde * lerret.høyde <= maksLerret) break
    mpp *= 1.1
  }
  if (!(b2 > 0 && h2 > 0)) {
    throw new Error('Kartområdet er for lite til å lage et Garmin-kart.')
  }
  const gradPerPx = { lat: (nord - sør) / h2, lon: (øst - vest) / b2 }

  /** Fra bredde- og lengdegrad til lerretets piksler, med y nedover. */
  const tilLerret = (lat: number, lon: number): [number, number] => {
    const [x, y] = tilMm(lat, lon)
    return [(x - u.minX) * lerret.skala, (u.maxY - y) * lerret.skala]
  }

  const fliser: Garminflis[] = []
  for (let r = 0; r < rad; r++) {
    for (let k = 0; k < kol; k++) {
      const x0 = k * FLIS
      const y0 = r * FLIS
      const bredde = Math.min(FLIS, b2 - x0)
      const høyde = Math.min(FLIS, h2 - y0)
      const fN = nord - y0 * gradPerPx.lat
      const fS = fN - høyde * gradPerPx.lat
      const fV = vest + x0 * gradPerPx.lon
      const fØ = fV + bredde * gradPerPx.lon
      const nv = tilLerret(fN, fV)
      const nø = tilLerret(fN, fØ)
      const sv = tilLerret(fS, fV)
      fliser.push({
        navn: `f_${r}_${k}`,
        bredde,
        høyde,
        nord: fN,
        sør: fS,
        øst: fØ,
        vest: fV,
        matrise: fraLerret(nv, nø, sv, bredde, høyde),
      })
    }
  }
  return {
    lerret: {
      område: { minX: u.minX, maxX: u.minX + lerret.bredde / lerret.skala, maxY: u.maxY, minY: u.maxY - lerret.høyde / lerret.skala },
      ...lerret,
    },
    fliser,
    mpp,
  }
}

/**
 * Matrisen fra lerret til flis, når flisens hjørner nordvest, nordøst og
 * sørvest ligger i `nv`, `nø` og `sv` på lerretet.
 */
function fraLerret(
  nv: [number, number],
  nø: [number, number],
  sv: [number, number],
  bredde: number,
  høyde: number,
): Garminflis['matrise'] {
  // Fra flis til lerret: s = nv + i·ex + j·ey. Snus.
  const ex = [(nø[0] - nv[0]) / bredde, (nø[1] - nv[1]) / bredde]
  const ey = [(sv[0] - nv[0]) / høyde, (sv[1] - nv[1]) / høyde]
  const det = ex[0]! * ey[1]! - ey[0]! * ex[1]!
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) {
    throw new Error('Georefereringen er degenerert og kan ikke brukes til Garmin-kart.')
  }
  const a = ey[1]! / det
  const c = -ey[0]! / det
  const b = -ex[1]! / det
  const d = ex[0]! / det
  return [a, b, c, d, -(a * nv[0] + c * nv[1]), -(b * nv[0] + d * nv[1])]
}

function escapeXml(tekst: string): string {
  return tekst
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** `doc.kml` for flisene, med kartets navn. */
export function lagKml(tittel: string, fliser: Pick<Garminflis, 'navn' | 'nord' | 'sør' | 'øst' | 'vest'>[]): string {
  const navn = tittel.replace(/[<&>]/g, '').trim() || 'O-kart'
  const overlegg = fliser.map((f) => {
    const flisnavn = escapeXml(f.navn)
    return `  <GroundOverlay>
    <name>${flisnavn}</name>
    <drawOrder>${DRAW_ORDER}</drawOrder>
    <Icon><href>files/${flisnavn}.jpg</href></Icon>
    <LatLonBox>
      <north>${f.nord.toFixed(7)}</north>
      <south>${f.sør.toFixed(7)}</south>
      <east>${f.øst.toFixed(7)}</east>
      <west>${f.vest.toFixed(7)}</west>
    </LatLonBox>
  </GroundOverlay>`
  })
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
<Document>
  <name>${navn}</name>
${overlegg.join('\n')}
</Document>
</kml>
`
}

/** Filnavnet KMZ-en lastes ned som: tittelen uten tegn et filsystem ikke liker. */
export function kmzFilnavn(tittel: string): string {
  const navn = tittel.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim()
  return `${navn || 'o-kart'}.kmz`
}

let crcTabell: Uint32Array | null = null

export function crc32(data: Uint8Array): number {
  if (!crcTabell) {
    crcTabell = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      crcTabell[n] = c >>> 0
    }
  }
  let crc = 0xffffffff
  for (let i = 0; i < data.length; i++) crc = crcTabell[(crc ^ data[i]!) & 0xff]! ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

/**
 * Et zip-arkiv uten komprimering — JPEG-ene blir uansett ikke mindre. Filene
 * står i rekkefølgen de gis, så `doc.kml` kan stå først, som Garmin venter.
 */
export function lagZip(filer: { navn: string; data: Uint8Array }[]): Uint8Array {
  const tekst = new TextEncoder()
  const deler: Uint8Array[] = []
  const katalog: Uint8Array[] = []
  let pos = 0
  for (const f of filer) {
    const navn = tekst.encode(f.navn)
    const crc = crc32(f.data)
    const lokal = new Uint8Array(30 + navn.length)
    const l = new DataView(lokal.buffer)
    l.setUint32(0, 0x04034b50, true)
    l.setUint16(4, 20, true) // versjon som trengs
    l.setUint16(6, 0x0800, true) // filnavn i UTF-8
    l.setUint16(8, 0, true) // lagret, ikke komprimert
    l.setUint16(10, 0, true) // tid
    l.setUint16(12, 0x21, true) // dato: 1980-01-01
    l.setUint32(14, crc, true)
    l.setUint32(18, f.data.length, true)
    l.setUint32(22, f.data.length, true)
    l.setUint16(26, navn.length, true)
    lokal.set(navn, 30)

    const sentral = new Uint8Array(46 + navn.length)
    const s = new DataView(sentral.buffer)
    s.setUint32(0, 0x02014b50, true)
    s.setUint16(4, 20, true)
    s.setUint16(6, 20, true)
    s.setUint16(8, 0x0800, true)
    s.setUint16(10, 0, true)
    s.setUint16(12, 0, true)
    s.setUint16(14, 0x21, true)
    s.setUint32(16, crc, true)
    s.setUint32(20, f.data.length, true)
    s.setUint32(24, f.data.length, true)
    s.setUint16(28, navn.length, true)
    s.setUint32(42, pos, true)
    sentral.set(navn, 46)

    deler.push(lokal, f.data)
    katalog.push(sentral)
    pos += lokal.length + f.data.length
  }
  const katalogLengde = katalog.reduce((sum, k) => sum + k.length, 0)
  const slutt = new Uint8Array(22)
  const e = new DataView(slutt.buffer)
  e.setUint32(0, 0x06054b50, true)
  e.setUint16(8, filer.length, true)
  e.setUint16(10, filer.length, true)
  e.setUint32(12, katalogLengde, true)
  e.setUint32(16, pos, true)

  const ut = new Uint8Array(pos + katalogLengde + slutt.length)
  let i = 0
  for (const d of [...deler, ...katalog, slutt]) {
    ut.set(d, i)
    i += d.length
  }
  return ut
}
