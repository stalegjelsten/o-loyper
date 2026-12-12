import { describe, expect, it } from 'vitest'
import { handtakHtml, kommentarSvg } from './kommentarsymbol'
import type { Annotation, Point } from './annotations'

const kommentar = (over: Partial<Annotation> = {}): Annotation => ({
  id: 'a1',
  eventId: 'ev1',
  geometry: { kind: 'lapp', at: { x: 10, y: 20 } },
  text: 'For tett her',
  at: '2026-07-01T10:00:00.000Z',
  status: 'åpen',
  replies: [],
  ...over,
})

const pil = (from: Point, to: Point) =>
  kommentar({ geometry: { kind: 'pil', from, to } })

/** Første punktet i en path — for pilhodet er det spissen. */
function førstePunkt(svg: string): Point {
  const m = svg.match(/d="M([-\d.]+) ([-\d.]+)/)
  if (!m) throw new Error('fant ingen path å lese')
  return { x: Number(m[1]), y: Number(m[2]) }
}

/**
 * Punktet slik det havner etter formens `transform`.
 *
 * SVG anvender transformasjonene høyre til venstre på punktet, så en
 * `rotate(…) translate(…)` flytter først og dreier etterpå.
 */
function etterTransform(svg: string, p: Point): Point {
  const t = svg.match(/transform="([^"]+)"/)
  if (!t) return p
  const flytt = t[1].match(/translate\(([-\d.]+) ([-\d.]+)\)/)
  const dreie = t[1].match(/rotate\(([-\d.]+) ([-\d.]+) ([-\d.]+)\)/)

  let { x, y } = p
  if (flytt) {
    x += Number(flytt[1])
    y += Number(flytt[2])
  }
  if (dreie) {
    const [grader, cx, cy] = dreie.slice(1).map(Number)
    const rad = (grader * Math.PI) / 180
    const dx = x - cx
    const dy = y - cy
    x = cx + dx * Math.cos(rad) - dy * Math.sin(rad)
    y = cy + dx * Math.sin(rad) + dy * Math.cos(rad)
  }
  return { x, y }
}

describe('pilhodet', () => {
  // Markøren sentrerer tegneruta på punktet, så midten av ruta er ankeret.
  const ANKER = { x: 12, y: 12 }

  it('setter spissen på ankerpunktet, ikke midten av hodet', () => {
    // Pila peker på det den handler om. Lå midten av hodet på punktet, ville
    // spissen stukket forbi og pekt på noe annet enn det som ble valgt.
    const svg = kommentarSvg(pil({ x: 0, y: 0 }, { x: 0, y: 10 }), false)
    const spiss = etterTransform(svg, førstePunkt(svg))
    expect(spiss.x).toBeCloseTo(ANKER.x)
    expect(spiss.y).toBeCloseTo(ANKER.y)
  })

  it('holder spissen på ankerpunktet uansett hvilken vei pila peker', () => {
    const retninger: Point[] = [
      { x: 0, y: 10 },
      { x: 10, y: 0 },
      { x: 0, y: -10 },
      { x: -7, y: -3 },
    ]
    for (const til of retninger) {
      const svg = kommentarSvg(pil({ x: 0, y: 0 }, til), false)
      const spiss = etterTransform(svg, førstePunkt(svg))
      expect(spiss.x).toBeCloseTo(ANKER.x)
      expect(spiss.y).toBeCloseTo(ANKER.y)
    }
  })

  it('lar hodet henge bakover fra spissen, langs skaftet', () => {
    // Peker pila rett nord i kartet, skal hodet ligge under spissen på
    // skjermen — der skaftet kommer fra.
    const svg = kommentarSvg(pil({ x: 0, y: 0 }, { x: 0, y: 10 }), false)
    const bakhjørne = etterTransform(svg, { x: 21, y: 21 })
    expect(bakhjørne.y).toBeGreaterThan(12)
  })
})

describe('kommentarsymbolet ellers', () => {
  it('tegner lappen med brettet hjørne', () => {
    expect(kommentarSvg(kommentar(), false)).toContain('M3 3 H21 V16 L16 21 H3 Z')
  })

  it('demper en løst kommentar framfor å fjerne den', () => {
    // At spørsmålet har vært stilt, er verdt å se også etterpå.
    const svg = kommentarSvg(kommentar({ status: 'løst' }), false)
    expect(svg).toContain('#9a9aa8')
    expect(svg).toContain('fill-opacity="0.5"')
  })

  it('setter en prikk på uløste kommentarer som har fått svar', () => {
    const medSvar = kommentar({
      replies: [{ text: 'Enig', at: '2026-07-02T10:00:00.000Z' }],
    })
    expect(kommentarSvg(medSvar, false)).toContain('#c62828')
    // En løst samtale trenger ingen prikk — den er ferdig.
    expect(
      kommentarSvg({ ...medSvar, status: 'løst' }, false),
    ).not.toContain('#c62828')
  })

  it('gjør den valgte kommentaren større, så man ser hvilken som er åpen', () => {
    expect(kommentarSvg(kommentar(), true)).toContain('width="34"')
    expect(kommentarSvg(kommentar(), false)).toContain('width="28"')
  })
})

describe('håndtaket', () => {
  it('har kryss, arm og knott', () => {
    const html = handtakHtml('fra')
    expect(html).toContain('handtak-kryss')
    expect(html).toContain('handtak-arm')
    expect(html).toContain('handtak-knott')
  })

  it('setter merkelappen i knotten', () => {
    expect(handtakHtml('til')).toContain('>til<')
    expect(handtakHtml()).toContain('><')
  })
})
