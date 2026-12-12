import { describe, expect, it } from 'vitest'
import {
  STATE_COLORS,
  VALGT_FARGE,
  ringPiksler,
  ringSvg,
  ringVisningsskala,
  sannFraPost,
  vistFraPost,
} from './postsymbol'
import { STEG } from './status'
import { readFileSync } from 'node:fs'
import type { ControlState } from './types'

// Leses fra disk framfor å importeres: vitest kjører uten CSS-behandling, og
// en `?raw`-import av stilarket kommer tilbake tom.
const stilark = readFileSync(`${process.cwd()}/src/styles.css`, 'utf8')

/** Ringen slik den tegnes i kartet, med bare det som varierer oppgitt. */
function ring(opts: Partial<Parameters<typeof ringSvg>[0]> = {}) {
  return ringSvg({
    kind: 'normal',
    label: '7',
    labelVinkel: 45,
    color: STATE_COLORS.planlagt,
    selected: false,
    draggable: false,
    ferdig: false,
    px: 60,
    ...opts,
  })
}

/** Om ringen er fylt, altså har en flate og ikke bare en strek. */
function erFylt(svg: string): boolean {
  return /<circle[^>]*fill-opacity="0\.18"/.test(svg)
}

/** Der nummeret står i SVG-en, som tall — y peker nedover her. */
function nummerpunkt(svg: string): { x: number; y: number } {
  const m = svg.match(/<text x="([-\d.]+)" y="([-\d.]+)"/)
  if (!m) throw new Error('fant ikke nummeret i symbolet')
  return { x: Number(m[1]), y: Number(m[2]) }
}

describe('statusfargene', () => {
  it('skiller satt ut fra kontrollert, og holder grønt til de kontrollerte', () => {
    expect(STATE_COLORS.planlagt).not.toBe(STATE_COLORS.utsatt)
    expect(STATE_COLORS.utsatt).not.toBe(STATE_COLORS.kontrollert)
    expect(STATE_COLORS.kontrollert).toBe(STATE_COLORS.prøveløpt)
    expect(STATE_COLORS.problem).not.toBe(STATE_COLORS.kontrollert)
  })
})

describe('postsymbolet', () => {
  it('setter hake og fyll bare når det ikke er mer å gjøre', () => {
    // To trinn: prøveløpt, som er den siste sjekken, og hentet inn, som er
    // posten ute av skogen igjen. Fargen skiller dem — grønt mot grått. Lista
    // holdes her sammen med stigen, slik at et nytt trinn ikke arver haken i
    // stillhet.
    const FERDIGE: ControlState[] = ['prøveløpt', 'innhentet']
    expect(STEG.slice(-FERDIGE.length)).toEqual(FERDIGE)

    for (const state of FERDIGE) {
      const svg = ring({ ferdig: true, color: STATE_COLORS[state] })
      expect(svg, `${state} skal ha hake`).toContain('<path d="M')
      expect(erFylt(svg), `${state} skal være fylt`).toBe(true)
    }

    for (const state of STEG.filter((s) => !FERDIGE.includes(s))) {
      const svg = ring({ ferdig: false, color: STATE_COLORS[state] })
      expect(svg, `${state} skal ikke ha hake`).not.toContain('<path d="M')
      expect(erFylt(svg), `${state} skal ikke være fylt`).toBe(false)
    }
  })

  it('setter nummeret i den retningen plasseringen ba om', () => {
    const nordøst = nummerpunkt(ring({ labelVinkel: 45 }))
    expect(nordøst.x).toBeGreaterThan(50)
    expect(nordøst.y).toBeLessThan(50)

    const sørvest = nummerpunkt(ring({ labelVinkel: -135 }))
    expect(sørvest.x).toBeLessThan(50)
    expect(sørvest.y).toBeGreaterThan(50)

    // Like langt ut i alle retninger: nummeret skal ligge like tett inntil
    // ringen uansett hvilken vei det måtte vike.
    const avstand = (p: { x: number; y: number }) =>
      Math.hypot(p.x - 50, p.y - 50)
    expect(avstand(nordøst)).toBeCloseTo(avstand(sørvest), 5)
  })

  it('holder nummeret utenfor selve ringen', () => {
    // Ringen har radius 2,5 mm av en ytre bredde på 5,7 — altså 43,9 enheter i
    // rutenettet på 100. Nummeret skal ligge lenger ut enn det.
    const p = nummerpunkt(ring({ labelVinkel: 0 }))
    expect(Math.hypot(p.x - 50, p.y - 50)).toBeGreaterThan(43.9)
  })

  it('lar kanten rundt nummeret være delvis gjennomsiktig', () => {
    // Kanten er det bredeste påtrykket tegner, og full hvit ville skrapt bort
    // terrenget rundt hvert siffer.
    const m = ring().match(/stroke-opacity="([\d.]+)"/)
    expect(m, 'nummeret skal ha en kant med tetthet').toBeTruthy()
    const tetthet = Number(m![1])
    expect(tetthet).toBeGreaterThan(0)
    expect(tetthet).toBeLessThan(1)
  })

  it('utelater nummeret når det er skjult, men beholder ringen', () => {
    const uten = ring({ label: '' })
    expect(uten).not.toContain('<text')
    expect(uten).toContain('<circle')
  })

  it('merker en post som er huket av, uten å røre postringen', () => {
    // Utvalget er «disse åtte til Jens», og det går på tvers av hvor langt hver
    // av dem er kommet. Ringens egen farge og størrelse er det normen sier.
    const uten = ring()
    const med = ring({ valgt: true })

    expect(uten).not.toContain(VALGT_FARGE)
    expect(med).toContain(VALGT_FARGE)
    // Postringen selv er den samme: markeringen er lagt til, ikke byttet inn.
    const postring = /<circle cx="50" cy="50" r="[\d.]+" fill="none" stroke="#[0-9a-f]+" stroke-width="[\d.]+"\/>/
    expect(med.match(postring)?.[0]).toBe(uten.match(postring)?.[0])
  })

  it('holder utvalgsfargen utenfor fargene framdriften bruker', () => {
    // En markering i en av dem ville sagt noe om hvor posten står i arbeidet,
    // som er det siste den skal si.
    expect(Object.values(STATE_COLORS)).not.toContain(VALGT_FARGE)
  })

  it('bruker den samme utvalgsfargen som tabellen', () => {
    // Ett svar på «hva er valgt», enten man ser på tabellen eller på terrenget.
    expect(stilark).toContain(`--valgt: ${VALGT_FARGE};`)
  })

  it('tegner start som trekant og mål som doble ringer', () => {
    expect(ring({ kind: 'start' })).toContain('<polygon')
    expect(ring({ kind: 'finish' }).match(/<circle/g)?.length).toBe(3)
  })
})

describe('treffflaten i ringen', () => {
  // Symbolet tegnes med tynne streker, så ringen har en usynlig flate å treffe.
  // Den setter `pointer-events` på seg selv, og et barn med egen verdi fanger
  // trykket enda markøren over har `none` — så flata må slås av for seg når
  // trykket skal gjennom til kartet. Uten det er det umulig å sette en pil
  // inne i en postring, som er nettopp der man oftest vil ha den.
  it('tar imot trykk i hele ringen, ikke bare på streken', () => {
    expect(ring()).toContain('pointer-events="all"')
  })

  it('slås av sammen med resten av markøren når trykket skal gjennom', () => {
    // Regelen må favne etterkommerne — `.postring.gjennomtrykk` alene ville
    // ikke nådd flata over.
    const regler = stilark.match(/[^}]*\.gjennomtrykk[^{]*\{[^}]*\}/g) ?? []
    const dekker = regler.some(
      (regel) =>
        /\.postring\.gjennomtrykk\s+\*/.test(regel) &&
        /pointer-events:\s*none/.test(regel),
    )
    expect(dekker).toBe(true)
  })
})

describe('ringPiksler', () => {
  const p = {
    kartmålestokk: 10000,
    utskriftsmålestokk: 10000,
    modus: 'forstørret' as const,
  }

  it('holder ringen innenfor det man kan treffe og det som får plass', () => {
    expect(ringPiksler('normal', p, 1)).toBe(22)
    expect(ringPiksler('normal', p, 25)).toBe(400)
  })

  it('sier hvor mye mindre eller større ringen vises enn normen', () => {
    // Langt inne er ringen holdt igjen, og vises mindre enn på papir.
    expect(ringVisningsskala('normal', p, 25)).toBeLessThan(1)
    expect(ringVisningsskala('normal', p, 1)).toBeGreaterThan(1)
    expect(ringVisningsskala('normal', p, 16)).toBe(1)
  })

  it('gjør målsymbolet større enn en postring ved samme zoom', () => {
    expect(ringPiksler('finish', p, 16)).toBeGreaterThan(
      ringPiksler('normal', p, 16),
    )
  })
})

describe('etiketten i symbolet', () => {
  it('settes inn som tekst, ikke som markup', () => {
    // Symbolet havner i kartet som HTML, og koden kan være rettet i felt av
    // hvem som helst i laget.
    const el = document.createElement('div')
    el.innerHTML = ring({
      label: '</text></svg><img src=x onerror="window.pwn=1">',
    })
    expect(el.querySelector('img')).toBeNull()
    expect(el.querySelector('text')?.textContent).toBe(
      '</text></svg><img src=x onerror="window.pwn=1">',
    )
  })

  it('lar en vanlig kode stå som den er', () => {
    const el = document.createElement('div')
    el.innerHTML = ring({ label: '31' })
    expect(el.querySelector('text')?.textContent).toBe('31')
  })

  it('tegner postnummeret med geometrisk presisjon og uten optisk skalering', () => {
    expect(ring({ label: '12' })).toContain('text-rendering="geometricPrecision"')
    expect(stilark).toMatch(
      /\.postring\s*>\s*svg\s+text\s*\{[^}]*font-optical-sizing:\s*none/,
    )
  })
})

describe('poster med eget symbol', () => {
  it('tegner kryssingspunktet som to buer, ikke som en ring', () => {
    const svg = ring({ kind: 'crossing-point', label: '', retning: 90 })
    expect(svg).not.toMatch(/<circle[^>]*stroke="#/)
    expect(svg.match(/<polyline/g)).toHaveLength(2)
  })

  it('tegner kartutdelingen som en strek', () => {
    const svg = ring({ kind: 'map-issue', label: '' })
    expect(svg.match(/<polyline/g)).toHaveLength(1)
  })
})

describe('vistFraPost og sannFraPost', () => {
  const post = { x: 100, y: 200 }

  it('forstørrer avstanden fra posten like mye som ringen', () => {
    expect(vistFraPost(post, { x: 104, y: 197 }, 3)).toEqual({ x: 112, y: 191 })
  })

  it('regner et slipp på skjermen tilbake til kartets mål', () => {
    const vist = vistFraPost(post, { x: 104, y: 197 }, 2.5)
    const sann = sannFraPost(post, vist, 2.5)
    expect(sann.x).toBeCloseTo(104)
    expect(sann.y).toBeCloseTo(197)
  })

  it('lar punktet stå når ringen vises i riktig størrelse', () => {
    expect(vistFraPost(post, { x: 104, y: 197 }, 1)).toEqual({ x: 104, y: 197 })
    expect(sannFraPost(post, { x: 104, y: 197 }, 0)).toEqual({ x: 104, y: 197 })
  })
})
