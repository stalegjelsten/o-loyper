import { describe, expect, it } from 'vitest'
import { FLYTT, KURVE, LINJE, LUKK } from './trykk/bane'
import { lesFarge, lesSti, lesSvg, lesTransform, svgData, svgTekst, vektorbilde } from './svgVektor'

const nær = (a: number[], b: number[]) => {
  expect(a.length).toBe(b.length)
  a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 6))
}

describe('lesSti', () => {
  it('gjør relative kommandoer, H og V om til absolutte linjer', () => {
    expect(lesSti('m1,2 h3 v4 l-1-1 z')).toEqual([FLYTT, 1, 2, LINJE, 4, 2, LINJE, 4, 6, LINJE, 3, 5, LUKK])
    // Flere tallpar etter M er linjer, og en ny delbane begynner der den forrige startet.
    expect(lesSti('M0 0 10 0 10 10Z m5 5 1 0')).toEqual([
      FLYTT, 0, 0, LINJE, 10, 0, LINJE, 10, 10, LUKK, FLYTT, 5, 5, LINJE, 6, 5,
    ])
  })

  it('gjør Q og T om til kubiske kurver, og speiler kontrollpunktet i S', () => {
    nær(lesSti('M0,0Q3,3 6,0'), [FLYTT, 0, 0, KURVE, 2, 2, 4, 2, 6, 0])
    nær(lesSti('M0,0Q3,3 6,0T12,0'), [FLYTT, 0, 0, KURVE, 2, 2, 4, 2, 6, 0, KURVE, 8, -2, 10, -2, 12, 0])
    nær(lesSti('M0,0C0,1 1,2 2,2S4,3 4,4'), [FLYTT, 0, 0, KURVE, 0, 1, 1, 2, 2, 2, KURVE, 3, 2, 4, 3, 4, 4])
  })

  it('gjør en bue om til kurver som ender der buen ender', () => {
    const bane = lesSti('M0,0A5,5 0 0 1 10,0')
    expect(bane.filter((v) => v === KURVE).length).toBeGreaterThanOrEqual(2)
    nær(bane.slice(-2), [10, 0])
    // Halvsirkelen med sveip 1 går gjennom (5, -5): y nedover, så over linja.
    const endeY: number[] = []
    for (let i = 3; i < bane.length; i += 7) endeY.push(bane[i + 6]!)
    expect(Math.min(...endeY)).toBeCloseTo(-5, 6)
  })

  it('legger stien gjennom en matrise', () => {
    nær(lesSti('M1,1L2,1', lesTransform('translate(10 20) scale(2)')), [FLYTT, 12, 22, LINJE, 14, 22])
    nær(lesSti('M1,0', lesTransform('rotate(90)')), [FLYTT, 0, 1])
    nær(lesSti('M1,0', lesTransform('rotate(90, 1, 1)')), [FLYTT, 2, 1])
  })
})

describe('lesFarge', () => {
  it('leser heks, rgb() og navn', () => {
    expect(lesFarge('#C52845')).toBe('#c52845')
    expect(lesFarge('#0f0')).toBe('#00ff00')
    expect(lesFarge('rgb(1, 148, 68)')).toBe('#019444')
    expect(lesFarge('rgb(100%,0%,0%)')).toBe('#ff0000')
    expect(lesFarge('white')).toBe('#ffffff')
    expect(lesFarge('none')).toBeNull()
    expect(lesFarge('currentColor', '#123456')).toBe('#123456')
  })
})

describe('lesSvg', () => {
  it('leser viewBox, arver stil fra grupper og leser style-attributtet', () => {
    const v = lesSvg(`<?xml version="1.0"?>
      <!DOCTYPE svg>
      <svg xmlns="http://www.w3.org/2000/svg" width="100mm" viewBox="10 20 30 40">
        <!-- en kommentar med <rect/> i -->
        <defs><linearGradient id="g"/></defs>
        <g fill="#c52845" transform="translate(1,2)">
          <rect x="0" y="0" width="4" height="3"/>
          <path style="fill:none;stroke:#019444;stroke-width:2;stroke-linejoin:round" d="M0 0L1 1"/>
          <circle cx="5" cy="5" r="1" fill-rule="evenodd"/>
        </g>
        <g display="none"><rect width="1" height="1"/></g>
        <rect width="0" height="5"/>
      </svg>`)
    expect([v.x, v.y, v.bredde, v.høyde]).toEqual([10, 20, 30, 40])
    expect(v.former).toHaveLength(3)
    const [rekt, linje, sirkel] = v.former
    expect(rekt).toMatchObject({ fyll: '#c52845', jevnOdde: false })
    expect(rekt!.bane).toEqual([FLYTT, 1, 2, LINJE, 5, 2, LINJE, 5, 5, LINJE, 1, 5, LUKK])
    expect(linje!.fyll).toBeUndefined()
    expect(linje!.strek).toEqual({ farge: '#019444', bredde: 2, ende: 'butt', hjørne: 'rundt' })
    expect(sirkel).toMatchObject({ fyll: '#c52845', jevnOdde: true })
    expect(v.utelatt).toEqual([])
  })

  it('skalerer strekbredden med transformasjonen, og sier fra om det den ikke tegner', () => {
    const v = lesSvg(
      '<svg viewBox="0 0 10 10"><g transform="scale(3)"><line x1="0" y1="0" x2="1" y2="0" stroke="black"/></g>' +
        '<text x="1" y="1">HOK</text><image href="x.png"/><rect width="1" height="1" fill="url(#g)"/></svg>',
    )
    expect(v.former).toHaveLength(1)
    expect(v.former[0]!.strek!.bredde).toBeCloseTo(3)
    expect(v.utelatt).toEqual(['text', 'image', 'gradient eller mønster'])
  })

  it('bruker width og height når viewBox mangler, og avviser det som ikke er SVG', () => {
    const v = lesSvg('<svg width="50" height="20"><rect width="5" height="5"/></svg>')
    expect([v.bredde, v.høyde]).toEqual([50, 20])
    expect(v.former[0]!.fyll).toBe('#000000')
    expect(() => lesSvg('<html><body/></html>')).toThrow('ikke en SVG')
  })
})

describe('svgData', () => {
  it('lagrer SVG-teksten som base64 av UTF-8, og leser den tilbake', () => {
    const tekst = '<svg><title>Heimby OK – æøå</title></svg>'
    expect(svgTekst(svgData(tekst))).toBe(tekst)
    expect(vektorbilde(btoa('ikke svg'))).toBeNull()
  })
})

