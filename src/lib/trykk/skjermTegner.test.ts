import { describe, expect, it } from 'vitest'
import { FLYTT, LINJE, LUKK } from './bane'
import { bilderI, rgb, tegnPåSkjerm, type Tegneflate } from './skjermTegner'
import type { Farge } from './tegneliste'
import { ENDE_RUND, HJØRNE_RUNDT, Tegneliste } from './tegneliste'

const SVART: Farge = { nummer: 2, navn: 'Svart', cmyk: [0, 0, 0, 1], orden: 0 }
const GUL: Farge = { nummer: 32, navn: 'Gul', cmyk: [0, 0.27, 0.79, 0], orden: 5 }
const LILLA: Farge = { nummer: 9, navn: 'Lilla', cmyk: [0, 1, 0, 0], orden: 1, blandes: true }

/** En flate som skriver ned hva som blir gjort med den. */
function opptaker(navn: string, logg: string[]): Tegneflate {
  const canvas = { width: 200, height: 100 }
  const f: Record<string, unknown> = { canvas }
  const kall = (k: string) => (...a: unknown[]) => {
    logg.push(`${navn}.${k}(${a.map((v) => (typeof v === 'object' ? 'obj' : String(v))).join(',')})`)
  }
  for (const k of [
    'save', 'restore', 'setTransform', 'transform', 'fillRect', 'beginPath', 'moveTo', 'lineTo',
    'bezierCurveTo', 'closePath', 'stroke', 'fill', 'clip', 'drawImage', 'translate', 'rotate',
    'scale', 'fillText',
  ]) {
    f[k] = kall(k)
  }
  f.measureText = (t: string) => ({ width: t.length * 5 })
  return new Proxy(f, {
    set(mål, k, v) {
      if (typeof k === 'string' && !(k in mål && typeof mål[k] === 'function')) logg.push(`${navn}.${k}=${v}`)
      mål[k as string] = v
      return true
    },
  }) as unknown as Tegneflate
}

describe('rgb', () => {
  it('regner CMYK grovt om til skjermfarger', () => {
    expect(rgb([0, 0, 0, 1])).toBe('rgb(0, 0, 0)')
    expect(rgb([0, 0, 0, 0])).toBe('rgb(255, 255, 255)')
    expect(rgb([0, 1, 0, 0])).toBe('rgb(255, 0, 255)')
  })
})

describe('tegnPåSkjerm', () => {
  it('tegner lagene nederst først, med kartet snudd så y går oppover', () => {
    const liste = new Tegneliste()
    liste.strek(SVART.nummer, [FLYTT, 0, 0, LINJE, 10, 0], 0.5, ENDE_RUND, HJØRNE_RUNDT)
    liste.fyll(GUL.nummer, [FLYTT, 0, 0, LINJE, 1, 0, LINJE, 1, 1, LUKK], true)
    const logg: string[] = []
    tegnPåSkjerm(opptaker('f', logg), liste, [SVART, GUL], { område: { minX: 0, minY: 0, maxX: 20, maxY: 10 }, skala: 10 }, new Map(), () => null)

    expect(logg).toContain('f.setTransform(10,0,0,-10,0,100)')
    const gul = logg.indexOf('f.fill(evenodd)')
    const svart = logg.indexOf('f.stroke()')
    expect(gul).toBeGreaterThan(-1)
    expect(svart).toBeGreaterThan(gul)
    expect(logg).toContain('f.lineWidth=0.5')
    expect(logg).toContain('f.lineCap=round')
    expect(logg).toContain('f.lineJoin=round')
  })

  it('blander lilla med kartet gjennom en egen flate', () => {
    const liste = new Tegneliste()
    liste.strek(LILLA.nummer, [FLYTT, 0, 0, LINJE, 10, 0], 0.35, ENDE_RUND, HJØRNE_RUNDT)
    const logg: string[] = []
    tegnPåSkjerm(
      opptaker('f', logg),
      liste,
      [SVART, LILLA],
      { område: { minX: 0, minY: 0, maxX: 20, maxY: 10 }, skala: 10 },
      new Map(),
      () => opptaker('g', logg),
    )
    expect(logg).toContain('g.stroke()')
    expect(logg).not.toContain('f.stroke()')
    expect(logg).toContain('f.globalCompositeOperation=multiply')
    expect(logg.indexOf('f.drawImage(obj,0,0)')).toBeGreaterThan(logg.indexOf('g.stroke()'))
  })

  it('legger en farge som bare dekker delvis, på samlet med dekningen', () => {
    const liste = new Tegneliste()
    liste.strek(LILLA.nummer, [FLYTT, 0, 0, LINJE, 10, 0], 0.35, ENDE_RUND, HJØRNE_RUNDT)
    const logg: string[] = []
    tegnPåSkjerm(
      opptaker('f', logg),
      liste,
      [{ ...LILLA, blandes: false, dekning: 0.5 }],
      { område: { minX: 0, minY: 0, maxX: 20, maxY: 10 }, skala: 10 },
      new Map(),
      () => opptaker('g', logg),
    )
    expect(logg).toContain('g.stroke()')
    expect(logg).toContain('f.globalAlpha=0.5')
    expect(logg).not.toContain('f.globalCompositeOperation=multiply')
  })

  it('finner bildene i lista', () => {
    const liste = new Tegneliste()
    liste.bilde(1, {
      x: 0, y: 0, bredde: 1, høyde: 1,
      jpeg: new Uint8Array(),
      piksler: { bredde: 1, høyde: 1, kanaler: 3 },
    })
    expect(bilderI(liste)).toHaveLength(1)
  })
})

describe('tekst på skjermen', () => {
  it('setter bokstavene én og én når teksten har bokstav- eller ordrom', () => {
    const liste = new Tegneliste()
    liste.tekst(SVART.nummer, {
      x: 0, y: 0, vinkel: 0, størrelse: 1, linjeavstand: 1,
      linjer: ['i i'], fet: false, kursiv: false, juster: 'venstre', bokstavrom: 0.5, ordrom: 2,
    })
    const logg: string[] = []
    tegnPåSkjerm(opptaker('f', logg), liste, [SVART], { område: { minX: 0, minY: 0, maxX: 20, maxY: 10 }, skala: 10 }, new Map(), () => null)
    expect(logg.filter((l) => l.startsWith('f.fillText'))).toEqual(['f.fillText(i,0,0)', 'f.fillText(i,0,0)'])
    // i (0,222) + luft (0,5) + mellomrom (0,278) + luft (0,5) + ordrom (2) = 3,5 mm.
    const flytt = logg.filter((l) => l.startsWith('f.translate'))
    expect(flytt).toEqual(['f.translate(0,100)', 'f.translate(35,100)'])
  })
})
