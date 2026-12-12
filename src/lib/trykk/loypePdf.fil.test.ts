import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readCourseFile } from '../courseFile'
import { løypePdf } from './loypePdf'
import { STANDARDGRUPPER } from './strektynning'
import { rensMaske } from './teknikkmaske'

/**
 * Lager en løype-PDF av en ekte løypefil og kartfil, til å se på. Kjører bare
 * når den blir bedt om det:
 *
 *   KART_OCD=kart.ocd LOYPE_FIL=løyper.ppen LOYPE_PDF=ut.pdf \
 *     npx vitest run src/lib/trykk/loypePdf.fil.test.ts
 *
 * LOYPE_NAVN velger løypa (ellers trykkes alle postene), LOYPE_MALESTOKK
 * utskriftsmålestokken, LOYPE_LILLA hvordan lilla legges på («under», «blandet»
 * eller «over»), og KART_UTSNITT og KART_PAPIR overstyrer utsnitt og ark
 * som i `kartPdf.fil.test.ts`. LOYPE_STREK=1.5 tynner strekene i
 * standardgruppene (se `strektynning.ts`) til 150 % av kartets egne.
 * LOYPE_MASKE er en maske til teknikktrening som JSON (`Teknikkmaske`).
 */
const KART = process.env.KART_OCD ?? ''
const LØYPER = process.env.LOYPE_FIL ?? ''
const UT = process.env.LOYPE_PDF ?? ''

const buffer = (sti: string): ArrayBuffer => {
  const fil = readFileSync(sti)
  return fil.buffer.slice(fil.byteOffset, fil.byteOffset + fil.byteLength) as ArrayBuffer
}

describe.skipIf(!KART || !LØYPER || !UT || !existsSync(KART) || !existsSync(LØYPER))(
  'løypePdf mot ekte filer',
  () => {
    it('skriver løypa på kartet som PDF', async () => {
      const { event } = await readCourseFile(new File([buffer(LØYPER)], basename(LØYPER)))
      const navn = process.env.LOYPE_NAVN
      const løype = navn ? event.courses.find((c) => c.name === navn) : undefined
      if (navn && !løype) {
        throw new Error(`Fant ikke løypa «${navn}». Fila har: ${event.courses.map((c) => c.name).join(', ')}`)
      }
      const tall = (n: string) => process.env[n]?.split(',').map(Number)
      const u = tall('KART_UTSNITT')
      const papir = tall('KART_PAPIR')
      const utskriftsmålestokk =
        tall('LOYPE_MALESTOKK')?.[0] ?? løype?.utskrift?.målestokk ?? event.printScale ?? event.mapScale

      const start = performance.now()
      const resultat = await løypePdf({
        kart: buffer(KART),
        event,
        løypeId: løype?.id ?? null,
        paatrykk: {
          kartmålestokk: event.mapScale,
          utskriftsmålestokk,
          modus: event.symbolstørrelse ?? 'forstørret',
        },
        utsnitt: u ? { minX: u[0]!, minY: u[1]!, maxX: u[2]!, maxY: u[3]! } : undefined,
        papir: papir ? { bredde: papir[0]!, høyde: papir[1]! } : undefined,
        lilla: process.env.LOYPE_LILLA as 'under' | 'blandet' | 'over' | undefined,
        maske: rensMaske(JSON.parse(process.env.LOYPE_MASKE ?? 'null')),
        tynning: tall('LOYPE_STREK')
          ? { strekforstørrelse: tall('LOYPE_STREK')![0]!, grupper: STANDARDGRUPPER }
          : undefined,
      })
      writeFileSync(UT, resultat.pdf)
      writeFileSync(
        `${UT}.txt`,
        [
          `${(resultat.pdf.length / 1e6).toFixed(2)} MB på ${Math.round(performance.now() - start)} ms, ` +
            `ark ${resultat.papir.bredde.toFixed(1)} × ${resultat.papir.høyde.toFixed(1)} mm, 1:${utskriftsmålestokk}`,
          `løyper: ${event.courses.map((c) => c.name).join(', ')}`,
          ...resultat.advarsler.map((a) => `advarsel: ${a}`),
          '',
        ].join('\n'),
      )
      expect(resultat.pdf.length).toBeGreaterThan(1000)
    }, 120_000)
  },
)
