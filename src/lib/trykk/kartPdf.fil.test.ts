import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { kartPdf } from './kartPdf'

/**
 * Lager en PDF av en ekte kartfil, til å se på.
 *
 * Symbolene i et orienteringskart kan ikke bedømmes av en test: om en skrent
 * ser ut som en skrent, må noen se. Denne kjører derfor bare når den blir bedt
 * om det, og legger resultatet der den blir bedt om:
 *
 *   KART_OCD=kart.ocd KART_PDF=ut.pdf npx vitest run src/lib/trykk/kartPdf.fil.test.ts
 *
 * KART_UTSNITT er «minX,minY,maxX,maxY» i kart-millimeter, KART_MALESTOKK
 * utskriftsmålestokken og KART_PAPIR «bredde,høyde» i millimeter.
 */
const KART = process.env.KART_OCD ?? ''
const UT = process.env.KART_PDF ?? ''

describe.skipIf(!KART || !UT || !existsSync(KART))('kartPdf mot en ekte kartfil', () => {
  it('skriver kartet som PDF', async () => {
    const fil = readFileSync(KART)
    const buffer = fil.buffer.slice(fil.byteOffset, fil.byteOffset + fil.byteLength) as ArrayBuffer
    const tall = (navn: string) => process.env[navn]?.split(',').map(Number)
    const u = tall('KART_UTSNITT')
    const papir = tall('KART_PAPIR')
    const start = performance.now()
    const resultat = await kartPdf(buffer, {
      utsnitt: u ? { minX: u[0]!, minY: u[1]!, maxX: u[2]!, maxY: u[3]! } : undefined,
      papir: papir ? { bredde: papir[0]!, høyde: papir[1]! } : undefined,
      utskriftsmålestokk: tall('KART_MALESTOKK')?.[0],
    })
    writeFileSync(UT, resultat.pdf)
    // Vitest viser ikke utskrift fra en test som går bra, så oppsummeringen
    // legges ved siden av PDF-en.
    writeFileSync(
      `${UT}.txt`,
      [
        `${(resultat.pdf.length / 1e6).toFixed(2)} MB på ${Math.round(performance.now() - start)} ms, ` +
          `ark ${resultat.papir.bredde.toFixed(1)} × ${resultat.papir.høyde.toFixed(1)} mm, ` +
          `1:${resultat.utskriftsmålestokk}`,
        ...resultat.advarsler.map((a) => `advarsel: ${a}`),
        '',
      ].join('\n'),
    )
    expect(resultat.pdf.length).toBeGreaterThan(1000)
  }, 120_000)
})
