import { describe, expect, it } from 'vitest'
import { erOcadSkrevetAvAppen, type Revision } from './revisions'

const kart = (fileName: string, ekstra: Partial<Revision> = {}) =>
  ({ id: 'k', eventId: 'e', n: 1, fileName, at: '', kind: 'kart', byteLength: 1, ...ekstra }) as Revision

describe('erOcadSkrevetAvAppen', () => {
  it('kjenner igjen en OCAD-fil appen har skrevet i', () => {
    expect(erOcadSkrevetAvAppen(kart('Kart.ocd', { source: 'app' }))).toBe(true)
    expect(erOcadSkrevetAvAppen(kart('Kart.OCD', { endringer: {} as never }))).toBe(true)
  })

  it('lar en opplastet fil og andre formater være', () => {
    expect(erOcadSkrevetAvAppen(kart('Kart.ocd'))).toBe(false)
    expect(erOcadSkrevetAvAppen(kart('Løyper.ppen', { source: 'app' }))).toBe(false)
    expect(erOcadSkrevetAvAppen(kart('Kart.omap', { source: 'app' }))).toBe(false)
  })
})
