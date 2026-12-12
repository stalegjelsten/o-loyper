/**
 * Prototype: et OCAD-kart som Garmin Custom Map (KMZ) til klokka.
 *
 * Ikke koblet inn i appen. Kjøres for hånd mot en ekte kartfil:
 *
 *   KART_OCD="kart.ocd" KMZ_UT=kart.kmz \
 *     npx vitest run --config verktoy/garmin-kart/vitest.config.ts verktoy/garmin-kart
 *
 * Valgfritt: KMZ_MPP (meter per piksel, standard 1,5), KMZ_MAKS_FLISER
 * (standard 40) og KMZ_DRAWORDER (standard 50).
 *
 * Veien er: kartet tegnes til PDF med appens egen trykkmotor (samme symboler
 * som på papir), Ghostscript gjør PDF-en om til piksler, og pikslene samples
 * om til et rutenett som følger lengde- og breddegrader. Det siste trengs fordi
 * en GroundOverlay i Garmin Custom Maps ikke kan dreies: kartet står i UTM med
 * grivasjon, flisene må stå rett nord. Hver flis blir en JPEG på høyst
 * 1024 × 1024 piksler, og alt pakkes som KMZ (zip med doc.kml og files/).
 *
 * Krever `gs`, `magick` og `zip` på maskina (Homebrew). Se
 * docs/garmin-kart-fra-ocad.md for hvordan fila prøves på klokka.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { mmToWgs84, wgs84ToMm } from '../../src/lib/geo'
import { georefFromMap, mapCrsFraOcad } from '../../src/lib/ocadGeoref'
import { lesOcadFil } from '../../src/lib/ocadLes'
import { kartPdf } from '../../src/lib/trykk/kartPdf'
import { tegnOcad, type OcadKart } from '../../src/lib/trykk/ocadTegner'

const KART = process.env.KART_OCD ?? ''
const UT = process.env.KMZ_UT ?? ''
const MPP = Number(process.env.KMZ_MPP ?? 1.5)
const MAKS_FLISER = Number(process.env.KMZ_MAKS_FLISER ?? 40)
const DRAWORDER = Number(process.env.KMZ_DRAWORDER ?? 50)
/** Garmin godtar fliser på høyst omtrent én megapiksel. */
const FLIS = 1024
const M_PER_GRAD_LAT = 110574

interface Bilde {
  b: number
  h: number
  rgb: Uint8Array
}

function lesPpm(data: Buffer): Bilde {
  // P6\n<b> <h>\n255\n<rgb>
  let pos = 0
  const felt: string[] = []
  while (felt.length < 4) {
    while (/\s/.test(String.fromCharCode(data[pos]!))) pos++
    if (data[pos] === 0x23) {
      while (data[pos] !== 0x0a) pos++
      continue
    }
    const start = pos
    while (!/\s/.test(String.fromCharCode(data[pos]!))) pos++
    felt.push(data.subarray(start, pos).toString('latin1'))
  }
  pos++
  if (felt[0] !== 'P6' || felt[3] !== '255') throw new Error('Uventet PPM fra Ghostscript')
  const b = Number(felt[1])
  const h = Number(felt[2])
  return { b, h, rgb: new Uint8Array(data.buffer, data.byteOffset + pos, b * h * 3) }
}

function skrivPpm(fil: string, b: number, h: number, rgb: Uint8Array) {
  writeFileSync(fil, Buffer.concat([Buffer.from(`P6\n${b} ${h}\n255\n`), rgb]))
}

describe.skipIf(!KART || !UT || !existsSync(KART))('OCAD-kart til Garmin Custom Map', () => {
  it('skriver en KMZ', async () => {
    const fil = readFileSync(KART)
    const buffer = fil.buffer.slice(fil.byteOffset, fil.byteOffset + fil.byteLength) as ArrayBuffer

    const ocad = await lesOcadFil(buffer)
    const georef = georefFromMap(mapCrsFraOcad(ocad.getCrs()))
    if (!georef) throw new Error('Kartet er ikke georeferert i et koordinatsystem vi kjenner.')
    const u = tegnOcad(ocad as unknown as OcadKart).utstrekning
    const kartmålestokk = Number(ocad.getCrs().scale) || 10000

    // Lengde- og breddegradsboksen kartet dekker, og hvor mange piksler den blir.
    const hjørner = [
      mmToWgs84(georef, u.minX, u.minY),
      mmToWgs84(georef, u.minX, u.maxY),
      mmToWgs84(georef, u.maxX, u.minY),
      mmToWgs84(georef, u.maxX, u.maxY),
    ]
    const sør = Math.min(...hjørner.map((p) => p.lat))
    const nord = Math.max(...hjørner.map((p) => p.lat))
    const vest = Math.min(...hjørner.map((p) => p.lon))
    const øst = Math.max(...hjørner.map((p) => p.lon))
    const midtLat = (sør + nord) / 2
    const mPerGradLon = 111320 * Math.cos((midtLat * Math.PI) / 180)

    // Øk meter per piksel til flisene holder seg under taket.
    let mpp = MPP
    let ut: { b: number; h: number; kol: number; rad: number }
    for (;;) {
      const b = Math.ceil(((øst - vest) * mPerGradLon) / mpp)
      const h = Math.ceil(((nord - sør) * M_PER_GRAD_LAT) / mpp)
      ut = { b, h, kol: Math.ceil(b / FLIS), rad: Math.ceil(h / FLIS) }
      if (ut.kol * ut.rad <= MAKS_FLISER) break
      mpp *= 1.1
    }
    const gradPerPx = { lat: (nord - sør) / ut.h, lon: (øst - vest) / ut.b }

    // Kartet til PDF i kartmålestokken, og PDF-en til piksler som er litt
    // finere enn det vi skal ende med, så omsamplingen ikke mister streker.
    const tmp = mkdtempSync(join(tmpdir(), 'garmin-kart-'))
    try {
      const pdf = await kartPdf(buffer, { utsnitt: u, tittel: basename(KART) })
      writeFileSync(join(tmp, 'kart.pdf'), pdf.pdf)
      const mmPerPxKilde = (mpp / 1.5 / kartmålestokk) * 1000
      const dpi = Math.min(600, Math.round(25.4 / mmPerPxKilde))
      execFileSync('gs', [
        '-q', '-dNOPAUSE', '-dBATCH', '-dSAFER',
        '-sDEVICE=ppmraw', `-r${dpi}`,
        '-dTextAlphaBits=4', '-dGraphicsAlphaBits=4',
        `-sOutputFile=${join(tmp, 'kart.ppm')}`, join(tmp, 'kart.pdf'),
      ])
      const kilde = lesPpm(readFileSync(join(tmp, 'kart.ppm')))
      const sxPerMm = kilde.b / (u.maxX - u.minX)
      const syPerMm = kilde.h / (u.maxY - u.minY)

      /** Kartmillimeter til kildepiksel. Arket har nord opp og minX til venstre. */
      const tilKilde = (lat: number, lon: number) => {
        const [x, y] = wgs84ToMm(georef, lat, lon)
        return [(x - u.minX) * sxPerMm, (u.maxY - y) * syPerMm] as const
      }

      mkdirSync(join(tmp, 'kmz', 'files'), { recursive: true })
      const overlegg: string[] = []
      for (let r = 0; r < ut.rad; r++) {
        for (let k = 0; k < ut.kol; k++) {
          const x0 = k * FLIS
          const y0 = r * FLIS
          const b = Math.min(FLIS, ut.b - x0)
          const h = Math.min(FLIS, ut.h - y0)
          const fN = nord - y0 * gradPerPx.lat
          const fS = fN - h * gradPerPx.lat
          const fV = vest + x0 * gradPerPx.lon
          const fØ = fV + b * gradPerPx.lon
          // Over én flis er projeksjonen så godt som lineær: regn ut hjørnene
          // eksakt og interpoler imellom.
          const nv = tilKilde(fN, fV)
          const nø = tilKilde(fN, fØ)
          const sv = tilKilde(fS, fV)
          const rgb = new Uint8Array(b * h * 3).fill(255)
          let innhold = false
          for (let j = 0; j < h; j++) {
            const t = (j + 0.5) / h
            const vx = nv[0] + (sv[0] - nv[0]) * t
            const vy = nv[1] + (sv[1] - nv[1]) * t
            const dx = (nø[0] - nv[0]) / b
            const dy = (nø[1] - nv[1]) / b
            for (let i = 0; i < b; i++) {
              const sx = Math.floor(vx + dx * (i + 0.5))
              const sy = Math.floor(vy + dy * (i + 0.5))
              if (sx < 0 || sy < 0 || sx >= kilde.b || sy >= kilde.h) continue
              const s = (sy * kilde.b + sx) * 3
              const m = (j * b + i) * 3
              rgb[m] = kilde.rgb[s]!
              rgb[m + 1] = kilde.rgb[s + 1]!
              rgb[m + 2] = kilde.rgb[s + 2]!
              if (rgb[m]! < 250 || rgb[m + 1]! < 250 || rgb[m + 2]! < 250) innhold = true
            }
          }
          // Helt hvite fliser utenfor kartet koster av taket uten å vise noe.
          if (!innhold) continue
          const navn = `f_${r}_${k}`
          skrivPpm(join(tmp, `${navn}.ppm`), b, h, rgb)
          execFileSync('magick', [
            join(tmp, `${navn}.ppm`), '-quality', '82', '-strip',
            join(tmp, 'kmz', 'files', `${navn}.jpg`),
          ])
          overlegg.push(`  <GroundOverlay>
    <name>${navn}</name>
    <drawOrder>${DRAWORDER}</drawOrder>
    <Icon><href>files/${navn}.jpg</href></Icon>
    <LatLonBox>
      <north>${fN.toFixed(7)}</north>
      <south>${fS.toFixed(7)}</south>
      <east>${fØ.toFixed(7)}</east>
      <west>${fV.toFixed(7)}</west>
    </LatLonBox>
  </GroundOverlay>`)
        }
      }

      const tittel = basename(KART).replace(/\.ocd$/i, '').replace(/[<&>]/g, '')
      writeFileSync(
        join(tmp, 'kmz', 'doc.kml'),
        `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
<Document>
  <name>${tittel}</name>
${overlegg.join('\n')}
</Document>
</kml>
`,
      )
      const mål = resolve(UT)
      rmSync(mål, { force: true })
      // doc.kml først i arkivet, som Garmin og Google Earth venter.
      execFileSync('zip', ['-X', '-q', '-r', mål, 'doc.kml', 'files'], { cwd: join(tmp, 'kmz') })

      writeFileSync(
        `${UT}.txt`,
        [
          `${overlegg.length} fliser (av ${ut.kol} × ${ut.rad}), ${ut.b} × ${ut.h} px, ` +
            `${mpp.toFixed(2)} m/px, kilde ${kilde.b} × ${kilde.h} px i ${dpi} dpi`,
          `boks: N ${nord.toFixed(5)} S ${sør.toFixed(5)} V ${vest.toFixed(5)} Ø ${øst.toFixed(5)}`,
          `${(readFileSync(mål).length / 1e6).toFixed(2)} MB`,
          ...pdf.advarsler.map((a) => `advarsel: ${a}`),
          '',
        ].join('\n'),
      )
      expect(overlegg.length).toBeGreaterThan(0)
      expect(overlegg.length).toBeLessThanOrEqual(MAKS_FLISER)
    } finally {
      rmSync(tmp, { recursive: true, force: true })
    }
  }, 600_000)
})
