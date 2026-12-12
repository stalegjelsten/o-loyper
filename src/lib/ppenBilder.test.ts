import { describe, expect, it } from 'vitest'
import { ppenTilPurplePen } from './ppenBilder'

describe('ppenTilPurplePen', () => {
  it('gjør SVG-bildene om til PNG og lar de andre stå', async () => {
    const inn = [
      '<special-object kind="image"><image-data format="svg">PHN2Zz48L3N2Zz4=</image-data></special-object>',
      '<special-object kind="image"><image-data format="jpeg">/9j/AAA=</image-data></special-object>',
    ].join('\n')
    const sett: string[] = []
    const ut = await ppenTilPurplePen(inn, async (svg) => {
      sett.push(svg)
      return 'iVBORw0K'
    })
    expect(sett).toEqual(['PHN2Zz48L3N2Zz4='])
    expect(ut).toContain('<image-data format="png">iVBORw0K</image-data>')
    expect(ut).toContain('<image-data format="jpeg">/9j/AAA=</image-data>')
  })

  it('lar en fil uten SVG være som den er', async () => {
    const inn = '<course-scribe-event></course-scribe-event>'
    expect(await ppenTilPurplePen(inn, async () => 'x')).toBe(inn)
  })
})
