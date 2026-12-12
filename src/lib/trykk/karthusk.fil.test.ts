import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readCourseFile } from '../courseFile'
import { karthusk, rensKarthusk } from './karthusk'
import { lesKart, løyperPdf } from './loypePdf'

/**
 * Lager et karthusk-ark av en ekte løypefil og kartfil, til å se på. Kjører
 * bare når den blir bedt om det:
 *
 *   KART_OCD=kart.ocd LOYPE_FIL=løyper.ocd LOYPE_NAVN=H21 KARTHUSK_PDF=ut.pdf \
 *     npx vitest run src/lib/trykk/karthusk.fil.test.ts
 *
 * KARTHUSK_VALG er valgene som JSON (`Karthuskvalg`), ellers standarden.
 */
const KART = process.env.KART_OCD ?? ''
const LØYPER = process.env.LOYPE_FIL ?? ''
const UT = process.env.KARTHUSK_PDF ?? ''

const buffer = (sti: string): ArrayBuffer => {
  const fil = readFileSync(sti)
  return fil.buffer.slice(fil.byteOffset, fil.byteOffset + fil.byteLength) as ArrayBuffer
}

describe.skipIf(!KART || !LØYPER || !UT || !existsSync(KART) || !existsSync(LØYPER))('karthusk mot ekte filer', () => {
  it('skriver karthusk-arket som PDF', async () => {
    const { event } = await readCourseFile(new File([buffer(LØYPER)], basename(LØYPER)))
    const navn = process.env.LOYPE_NAVN
    const løype = event.courses.find((c) => c.name === navn) ?? event.courses[0]
    if (!løype) throw new Error('Løypefila har ingen løyper.')
    const h = karthusk(
      {
        event,
        løypeId: løype.id,
        paatrykk: {
          kartmålestokk: event.mapScale,
          utskriftsmålestokk: løype.utskrift?.målestokk ?? event.printScale ?? event.mapScale,
          modus: event.symbolstørrelse ?? 'forstørret',
        },
        lilla: 'over',
      },
      rensKarthusk(JSON.parse(process.env.KARTHUSK_VALG ?? 'null')),
    )
    const r = await løyperPdf(await lesKart(buffer(KART)), h.sider, `Karthusk ${løype.name}`, h.ark)
    writeFileSync(UT, r.pdf)
    writeFileSync(
      `${UT}.txt`,
      [
        `løype ${løype.name}: ${h.strekk.length} strekk i 1:${h.målestokk}`,
        `for lange: ${h.forLange.join(', ') || 'ingen'}`,
        `løyper: ${event.courses.map((c) => c.name).join(', ')}`,
        '',
      ].join('\n'),
    )
    expect(r.pdf.length).toBeGreaterThan(1000)
  }, 180_000)
})
