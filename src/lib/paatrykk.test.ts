import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseOcadCourses, type OcadFileLike } from './ocadCourse'
import {
  ISOM,
  kartMm,
  normMmTilPiksler,
  type Paatrykk,
} from './kartnorm'

/**
 * Fasit for postringens størrelse, hentet fra løypeleggerens egen fil.
 *
 * En løypefil fra OCAD inneholder symboldefinisjonene den er tegnet med, og de
 * er satt av OCAD selv etter normen. Dermed kan vi sjekke appens regnestykke
 * mot noe som er uavhengig av det: hvis `kartMm` sier noe annet enn symbolet i
 * fila, tegner appen ringen i feil størrelse.
 *
 * Fila ligger i prosjektroten som arbeidsmateriale, så testene hopper over seg
 * selv om den er ryddet bort framfor å ryke.
 */
const EKTE_FIL = resolve(
  process.cwd(),
  'Løypefil Sørlandsgaloppen mellomdistanse.ocd',
)
const harEkteFil = existsSync(EKTE_FIL)

/** OCAD-symbolnumrene for løypepåtrykket. */
const SYM_CONTROL = 703000
const SYM_FINISH = 706000

interface OcadSymbol {
  symNum: number
  elements?: { diameter?: number; lineWidth?: number }[]
}

async function lesFila(): Promise<{
  event: ReturnType<typeof parseOcadCourses>
  symbols: OcadSymbol[]
}> {
  const { readOcad } = await import('ocad2geojson')
  const ocad = (await readOcad(readFileSync(EKTE_FIL), {
    quietWarnings: true,
  })) as unknown as OcadFileLike & { symbols: OcadSymbol[] }
  return { event: parseOcadCourses(ocad), symbols: ocad.symbols }
}

/** OCAD lagrer symbolmål i hundredels millimeter, ved kartets målestokk. */
const tilMm = (ocadEnheter: number) => ocadEnheter / 100

describe.skipIf(!harEkteFil)('postringens størrelse mot en ekte løypefil', () => {
  it('gir samme ringstørrelse som OCAD har tegnet i fila', async () => {
    const { event, symbols } = await lesFila()

    const paatrykk: Paatrykk = {
      kartmålestokk: event.mapScale,
      utskriftsmålestokk: event.printScale ?? event.mapScale,
      modus: 'forstørret',
    }

    // Fila vi måler mot: 1:10 000-kart som trykkes i 1:7 500.
    expect(event.mapScale).toBe(10000)
    expect(event.printScale).toBe(7500)

    const ring = symbols.find((s) => s.symNum === SYM_CONTROL)
    const sirkel = ring?.elements?.[0]
    expect(sirkel?.diameter, 'fila har ingen postringdiameter').toBeGreaterThan(0)

    // Dette er selve poenget: OCAD har tegnet ringen 7,50 mm på et
    // 1:10 000-kart, altså normens 5 mm forstørret fra 1:15 000. Fulgte appen
    // kartmålestokken i stedet, ville den fått 5,0 mm — halvparten for liten
    // i areal, og feil budskap om hvor nøyaktig posten står.
    expect(kartMm(ISOM.postring, paatrykk)).toBeCloseTo(
      tilMm(sirkel!.diameter!),
      6,
    )
    expect(kartMm(ISOM.postring, paatrykk)).toBeCloseTo(7.5, 6)

    // Streken: normens 0,35 mm forstørret 1,5 ganger blir 0,525 mm. OCAD
    // lagrer hele hundredels millimeter og har rundet til 0,52 — avrunding i
    // fila, ikke uenighet om målet.
    expect(sirkel!.lineWidth).toBe(
      Math.floor(kartMm(ISOM.strek, paatrykk) * 100),
    )
    expect(kartMm(ISOM.strek, paatrykk)).toBeCloseTo(tilMm(sirkel!.lineWidth!), 1)
  })

  it('gir samme målsirkler som fila', async () => {
    const { event, symbols } = await lesFila()
    const paatrykk: Paatrykk = {
      kartmålestokk: event.mapScale,
      utskriftsmålestokk: event.printScale ?? event.mapScale,
      modus: 'forstørret',
    }

    const mål = symbols.find((s) => s.symNum === SYM_FINISH)
    const diametre = (mål?.elements ?? [])
      .map((e) => tilMm(e.diameter ?? 0))
      .sort((a, b) => a - b)
    expect(diametre.length).toBe(2)

    expect(kartMm(ISOM.målIndre, paatrykk)).toBeCloseTo(diametre[0], 6)
    expect(kartMm(ISOM.målYtre, paatrykk)).toBeCloseTo(diametre[1], 6)
  })
})

describe('ringen på skjermen', () => {
  const paatrykk: Paatrykk = {
    kartmålestokk: 10000,
    utskriftsmålestokk: 7500,
    modus: 'forstørret',
  }

  it('er dobbelt så stor som med den gamle 256-pikselregningen', () => {
    // Feilen som gjorde ringene små: MapLibres verden er 512 piksler bred ved
    // zoom 0, ikke 256. Her festes forholdet, så den ikke kan snike seg inn på
    // nytt uten at en test sier fra.
    const px = normMmTilPiksler(ISOM.postring, paatrykk, 16)
    const gammelt = (75 / ((40075016.686 / 256) * Math.cos((58.15 * Math.PI) / 180))) * 2 ** 16
    expect(px / gammelt).toBeCloseTo(2, 6)
  })

  it('gir en ring man ser, på det zoomnivået man setter ut i', () => {
    // Ved zoom 17 er det rundt 300 m over en telefonskjerm, og da skal en
    // 75-metersring dekke en god del av den — ikke være en prikk.
    const px = normMmTilPiksler(ISOM.postring, paatrykk, 17)
    expect(px).toBeGreaterThan(150)
    expect(px).toBeLessThan(400)
  })
})
