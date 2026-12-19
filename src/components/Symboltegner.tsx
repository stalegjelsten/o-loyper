/**
 * Symboltegneren: elementene i et OCAD-symbol tegnet på nytt, som i
 * symboleditoren i OCAD. Den åpnes fra «Symboler» i Utskrift
 * (`Kartsymboler`), og det som tegnes, blir `Symbolendring.tegning` — bare i
 * utskriften, uten å røre kartfila. Se lib/trykk/symboltegning.ts.
 *
 * Tegneflaten er symbolets eget rom i millimeter, med y oppover som i fila.
 * Langs en linje går linja mot høyre, så det som tegnes under den, havner på
 * høyre side av linja i kartet.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactElement } from 'react'
import type { Kartfarge } from '../lib/fargejustering'
import { rgb } from '../lib/trykk/skjermTegner'
import type { Kartsymbol } from '../lib/trykk/symboljustering'
import {
  ELEMENTNAVN,
  HULL,
  KONTROLL1,
  KONTROLL2,
  SYMBOLDELER,
  delnavn,
  flyttet,
  speilet,
  svgBane,
  tegningsradius,
  treffer,
  type Elementslag,
  type Strekender,
  type Symboldel,
  type Symbolelement,
  type Symboltegning,
  type Tegnepunkt,
} from '../lib/trykk/symboltegning'
import { Dialog } from './Dialog'

export interface SymboltegnerProps {
  symbol: Kartsymbol
  /** Tegningen symbolet har fra før i justeringen. */
  tegning: Symboltegning | undefined
  /** Kartets farger, eller `null` mens de hentes. */
  farger: Kartfarge[] | null
  /** Den nye tegningen, eller `undefined` når den er lik kartfila. */
  onBruk: (t: Symboltegning | undefined) => void
  onLukk: () => void
}

type Verktøy = 'velg' | Elementslag

const VERKTØY: { id: Verktøy; navn: string; tast: string; tips: string }[] = [
  { id: 'velg', navn: 'Velg', tast: 'V', tips: 'Trykk på et element for å velge det, dra det for å flytte det, og dra i punktene.' },
  { id: 'strek', navn: 'Strek', tast: 'L', tips: 'Trykk for hvert punkt; dobbeltklikk eller Enter avslutter.' },
  { id: 'flate', navn: 'Flate', tast: 'F', tips: 'Trykk for hvert hjørne; dobbeltklikk eller Enter lukker flaten.' },
  { id: 'ring', navn: 'Ring', tast: 'R', tips: 'Trykk i midten og dra ut til ytterkanten.' },
  { id: 'prikk', navn: 'Prikk', tast: 'P', tips: 'Trykk i midten og dra ut til kanten.' },
]

const tall = (v: number, des = 3) => v.toLocaleString('nb-NO', { maximumFractionDigits: des })
const rund = (v: number) => Math.round(v * 1000) / 1000
const lik = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** Avstanden mellom de tynne linjene i rutenettet, etter hvor mye som vises. */
function rutesteg(utsnitt: number): number {
  if (utsnitt <= 0.8) return 0.05
  if (utsnitt <= 2) return 0.1
  if (utsnitt <= 5) return 0.25
  return 0.5
}

interface Valgt {
  element: number
  /** Punktet i elementet, når et punkt er valgt. */
  punkt?: number
}

type Drag =
  | { t: 'punkt'; element: number; punkt: number }
  | { t: 'flytt'; element: number; fra: [number, number]; original: Symbolelement }
  | { t: 'sirkel'; slag: 'ring' | 'prikk'; midt: [number, number]; til: [number, number] }

export function Symboltegner({ symbol, tegning, farger, onBruk, onLukk }: SymboltegnerProps) {
  const fila = symbol.deler ?? {}
  const deler = SYMBOLDELER.filter((d) => fila[d] !== undefined)
  const [arbeid, setArbeid] = useState<Symboltegning>(() => ({ ...fila, ...tegning }))
  const [angre, setAngre] = useState<Symboltegning[]>([])
  const [gjørOm, setGjørOm] = useState<Symboltegning[]>([])
  const [del, setDel] = useState<Symboldel>(deler[0] ?? 'symbol')
  const [verktøy, setVerktøy] = useState<Verktøy>('velg')
  const [valgt, setValgt] = useState<Valgt | null>(null)
  const [tegner, setTegner] = useState<Tegnepunkt[]>([])
  const [peker, setPeker] = useState<[number, number] | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [fest, setFest] = useState(true)
  const elementer = useMemo(() => arbeid[del] ?? [], [arbeid, del])

  // Hvor mye av symbolets rom som vises, som en halv bredde i millimeter.
  const startUtsnitt = useMemo(() => {
    const r = Math.max(
      ...SYMBOLDELER.map((d) => tegningsradius(fila[d] ?? [])),
      symbol.mønster ? Math.max(symbol.mønster.bredde, symbol.mønster.høyde) / 2 : 0,
    )
    return Math.max(0.6, Math.ceil(r * 1.4 * 10) / 10)
  }, [fila, symbol.mønster])
  const [utsnitt, setUtsnitt] = useState(startUtsnitt)
  const steg = rutesteg(utsnitt)

  const fargeliste = useMemo(() => (farger ?? []).slice().sort((a, b) => a.orden - b.orden), [farger])
  const fargeFor = useCallback(
    (nr: number) => {
      const f = farger?.find((x) => x.nummer === nr)
      return f ? rgb(f.cmyk.map((v) => v / 100) as [number, number, number, number]) : '#888'
    },
    [farger],
  )
  const ordenFor = useCallback((nr: number) => farger?.find((x) => x.nummer === nr)?.orden ?? 0, [farger])

  // Det nye elementet får fargen og streken til det som sist ble valgt eller tegnet.
  const [mal, setMal] = useState(() => {
    const første = SYMBOLDELER.flatMap((d) => fila[d] ?? [])[0]
    return {
      farge: første?.farge ?? fargeliste[0]?.nummer ?? 0,
      strek: første?.strek && første.strek > 0 ? første.strek : 0.1,
      diameter: første?.diameter && første.diameter > 0 ? første.diameter : 0.3,
    }
  })

  // --- Endringer med angre -----------------------------------------------------

  const endre = useCallback(
    (f: (l: Symbolelement[]) => Symbolelement[], historikk = true) => {
      setArbeid((a) => {
        if (historikk) {
          setAngre((h) => [...h.slice(-99), a])
          setGjørOm([])
        }
        return { ...a, [del]: f(a[del] ?? []) }
      })
    },
    [del],
  )
  const angreSiste = () => {
    const forrige = angre[angre.length - 1]
    if (!forrige) return
    setGjørOm((g) => [...g, arbeid])
    setAngre((h) => h.slice(0, -1))
    setArbeid(forrige)
    setValgt(null)
  }
  const gjørOmSiste = () => {
    const neste = gjørOm[gjørOm.length - 1]
    if (!neste) return
    setAngre((h) => [...h, arbeid])
    setGjørOm((g) => g.slice(0, -1))
    setArbeid(neste)
    setValgt(null)
  }

  const valgtElement = valgt ? elementer[valgt.element] : undefined
  const endreValgt = (f: (e: Symbolelement) => Symbolelement) => {
    if (!valgt) return
    endre((l) => l.map((e, i) => (i === valgt.element ? f(e) : e)))
  }
  const slettValgt = () => {
    if (!valgt || !valgtElement) return
    const min = valgtElement.slag === 'strek' ? 2 : valgtElement.slag === 'flate' ? 3 : 1
    if (valgt.punkt !== undefined && valgtElement.punkter.length > min && valgtElement.slag !== 'ring' && valgtElement.slag !== 'prikk') {
      // Et punkt i en kurve tas med kontrollpunktene sine.
      const p = valgt.punkt
      endreValgt((e) => ({ ...e, punkter: utenPunkt(e.punkter, p) }))
      setValgt({ element: valgt.element })
      return
    }
    endre((l) => l.filter((_, i) => i !== valgt.element))
    setValgt(null)
  }

  // --- Tegning -----------------------------------------------------------------

  const avslutt = useCallback(() => {
    if (verktøy !== 'strek' && verktøy !== 'flate') return
    const min = verktøy === 'strek' ? 2 : 3
    // Et dobbeltklikk setter to punkter på samme sted før det avslutter.
    const punkter = tegner.filter((p, i) => i === 0 || p[0] !== tegner[i - 1]![0] || p[1] !== tegner[i - 1]![1])
    if (punkter.length >= min) {
      const el: Symbolelement =
        verktøy === 'strek'
          ? { slag: 'strek', farge: mal.farge, strek: mal.strek, ender: 'butte', punkter }
          : { slag: 'flate', farge: mal.farge, punkter }
      endre((l) => [...l, el])
      setValgt({ element: elementer.length })
    }
    setTegner([])
  }, [verktøy, tegner, mal, endre, elementer.length])

  const flateRef = useRef<SVGGElement>(null)
  /** Pekeren i symbolets millimeter, festet til rutenettet når det er slått på. */
  const tilMm = (ev: PointerEvent, festes = fest): [number, number] => {
    const g = flateRef.current
    const ctm = g?.getScreenCTM()
    if (!g || !ctm) return [0, 0]
    const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(ctm.inverse())
    if (!festes || ev.altKey) return [rund(p.x), rund(p.y)]
    const f = steg
    return [rund(Math.round(p.x / f) * f), rund(Math.round(p.y / f) * f)]
  }
  // Slingringsmonn for et trykk: rundt sju piksler.
  const slingring = utsnitt / 40

  const ned = (ev: PointerEvent<SVGSVGElement>) => {
    if (ev.button !== 0) return
    ;(ev.currentTarget as Element).setPointerCapture?.(ev.pointerId)
    const p = tilMm(ev)
    const rå = tilMm(ev, false)
    if (verktøy === 'velg') {
      // Et punkt i det valgte elementet går foran alt annet.
      if (valgt && valgtElement) {
        const i = valgtElement.punkter.findIndex((q) => Math.hypot(q[0] - rå[0], q[1] - rå[1]) <= slingring * 1.2)
        if (i >= 0) {
          setAngre((h) => [...h.slice(-99), arbeid])
          setGjørOm([])
          setValgt({ element: valgt.element, punkt: i })
          setDrag({ t: 'punkt', element: valgt.element, punkt: i })
          return
        }
      }
      const tegneorden = elementer.map((e, i) => ({ e, i })).sort((a, b) => ordenFor(a.e.farge) - ordenFor(b.e.farge))
      const truffet = tegneorden.find(({ e }) => treffer(e, rå[0], rå[1], slingring))
      if (!truffet) {
        setValgt(null)
        return
      }
      setValgt({ element: truffet.i })
      setMal((m) => ({ ...m, farge: truffet.e.farge }))
      setAngre((h) => [...h.slice(-99), arbeid])
      setGjørOm([])
      setDrag({ t: 'flytt', element: truffet.i, fra: p, original: truffet.e })
      return
    }
    if (verktøy === 'ring' || verktøy === 'prikk') {
      setDrag({ t: 'sirkel', slag: verktøy, midt: p, til: p })
      return
    }
    // Strek og flate: et punkt per trykk; dobbeltklikk avslutter (`onDoubleClick`).
    setTegner((t) => [...t, p])
  }

  const flytt = (ev: PointerEvent<SVGSVGElement>) => {
    const p = tilMm(ev)
    setPeker(p)
    if (!drag) return
    if (drag.t === 'punkt') {
      endre(
        (l) =>
          l.map((e, i) => {
            if (i !== drag.element) return e
            const gammel = e.punkter[drag.punkt]!
            const [dx, dy] = [p[0] - gammel[0], p[1] - gammel[1]]
            return { ...e, punkter: medFlyttetPunkt(e.punkter, drag.punkt, dx, dy) }
          }),
        false,
      )
    } else if (drag.t === 'flytt') {
      const [dx, dy] = [p[0] - drag.fra[0], p[1] - drag.fra[1]]
      endre((l) => l.map((e, i) => (i === drag.element ? flyttet(drag.original, dx, dy) : e)), false)
    } else {
      setDrag({ ...drag, til: p })
    }
  }

  const opp = () => {
    if (drag?.t === 'sirkel') {
      const r = Math.hypot(drag.til[0] - drag.midt[0], drag.til[1] - drag.midt[1])
      const diameter = r > slingring / 2 ? rund(2 * r) : mal.diameter
      const el: Symbolelement =
        drag.slag === 'ring'
          ? { slag: 'ring', farge: mal.farge, strek: mal.strek, diameter, punkter: [drag.midt] }
          : { slag: 'prikk', farge: mal.farge, diameter, punkter: [drag.midt] }
      endre((l) => [...l, el])
      setMal((m) => ({ ...m, diameter }))
      setValgt({ element: elementer.length })
    }
    setDrag(null)
  }

  const velgVerktøy = (v: Verktøy) => {
    setTegner([])
    setVerktøy(v)
    if (v !== 'velg') setValgt(null)
  }

  const tast = (ev: KeyboardEvent) => {
    const mål = ev.target as HTMLElement
    if (mål.closest('input, select, textarea')) return
    const mod = ev.metaKey || ev.ctrlKey
    if (mod && ev.key.toLowerCase() === 'z') {
      ev.preventDefault()
      if (ev.shiftKey) gjørOmSiste()
      else angreSiste()
      return
    }
    if (mod && ev.key.toLowerCase() === 'y') {
      ev.preventDefault()
      gjørOmSiste()
      return
    }
    if (mod) return
    if (ev.key === 'Enter') {
      ev.preventDefault()
      avslutt()
      return
    }
    if (ev.key === 'Delete' || ev.key === 'Backspace') {
      ev.preventDefault()
      if (tegner.length > 0) setTegner((t) => t.slice(0, -1))
      else slettValgt()
      return
    }
    const v = VERKTØY.find((x) => x.tast === ev.key.toUpperCase())
    if (v) {
      ev.preventDefault()
      velgVerktøy(v.id)
    }
  }

  // Escape går ett steg tilbake: avbryt det som tegnes, så valget, så verktøyet.
  const escape = () => {
    if (tegner.length > 0) setTegner([])
    else if (valgt) setValgt(null)
    else if (verktøy !== 'velg') setVerktøy('velg')
    else onLukk()
  }

  useEffect(() => setValgt(null), [del])

  const endret = deler.some((d) => !lik(arbeid[d], fila[d]))
  const bruk = () => {
    const ut: Symboltegning = {}
    for (const d of deler) if (!lik(arbeid[d], fila[d])) ut[d] = arbeid[d] ?? []
    onBruk(Object.keys(ut).length > 0 ? ut : undefined)
  }

  // --- Tegneflaten ---------------------------------------------------------------

  const u = utsnitt
  const linjer: ReactElement[] = []
  const fra = Math.ceil(-u / steg)
  const til = Math.floor(u / steg)
  for (let i = fra; i <= til; i++) {
    const v = rund(i * steg)
    const klasse = i === 0 ? 'akse' : i % 5 === 0 ? 'grov' : 'fin'
    linjer.push(<line key={`x${i}`} className={klasse} x1={v} y1={-u} x2={v} y2={u} />)
    linjer.push(<line key={`y${i}`} className={klasse} x1={-u} y1={v} x2={u} y2={v} />)
  }

  const erLinje = symbol.type === 2
  const avstandLangs = symbol.stipling ? symbol.stipling.hoved + symbol.stipling.mellomrom : 0
  const spøkelser = erLinje && del === 'hoved' && avstandLangs > 0 ? [-avstandLangs, avstandLangs] : []

  const tegnet = elementer
    .map((e, i) => ({ e, i }))
    .sort((a, b) => ordenFor(b.e.farge) - ordenFor(a.e.farge))

  return (
    <Dialog
      label={`Tegn ${symbol.nummer} ${symbol.navn} på nytt`}
      className="symboltegner"
      onClose={onLukk}
      onEscape={escape}
      lukkPåBakgrunn={false}
    >
      <div className="symboltegner-ramme" onKeyDown={tast}>
        <div className="symboltegner-hode">
          <h2>
            Tegn symbolet på nytt: {symbol.nummer} {symbol.navn}
          </h2>
          {deler.length > 1 && (
            <div className="veksler" role="tablist" aria-label="Del av symbolet">
              {deler.map((d) => (
                <button
                  key={d}
                  role="tab"
                  aria-selected={d === del}
                  className={d === del ? 'valgt' : undefined}
                  onClick={() => setDel(d)}
                >
                  {delnavn(d, symbol.type)}
                  {!lik(arbeid[d], fila[d]) ? ' •' : ''}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="symboltegner-flate">
          <div className="symboltegner-verktøy" role="toolbar" aria-label="Verktøy">
            {VERKTØY.map((v) => (
              <button
                key={v.id}
                className={verktøy === v.id ? 'valgt' : undefined}
                aria-pressed={verktøy === v.id}
                title={`${v.navn} (${v.tast}): ${v.tips}`}
                onClick={() => velgVerktøy(v.id)}
              >
                {v.navn}
              </button>
            ))}
          </div>
          <svg
            className={`symboltegner-lerret verktøy-${verktøy}`}
            viewBox={`${-u} ${-u} ${2 * u} ${2 * u}`}
            role="img"
            aria-label="Tegneflaten for symbolet"
            tabIndex={0}
            onPointerDown={ned}
            onPointerMove={flytt}
            onPointerUp={opp}
            onPointerLeave={() => setPeker(null)}
            onDoubleClick={avslutt}
            onContextMenu={(ev) => {
              ev.preventDefault()
              avslutt()
            }}
          >
            <g ref={flateRef} transform="scale(1 -1)">
              <g className="symboltegner-rutenett">{linjer}</g>
              {erLinje && symbol.strek !== undefined && symbol.strek > 0 && (
                <rect className="symboltegner-linja" x={-u} y={-symbol.strek / 2} width={2 * u} height={symbol.strek} />
              )}
              {symbol.type === 3 && symbol.mønster && del === 'symbol' && (
                <rect
                  className="symboltegner-celle"
                  x={-symbol.mønster.bredde / 2}
                  y={-symbol.mønster.høyde / 2}
                  width={symbol.mønster.bredde}
                  height={symbol.mønster.høyde}
                />
              )}
              {spøkelser.map((dx) => (
                <g key={dx} className="symboltegner-spøkelse" transform={`translate(${dx} 0)`}>
                  {tegnet.map(({ e, i }) => (
                    <Element key={i} e={e} farge={fargeFor(e.farge)} />
                  ))}
                </g>
              ))}
              {tegnet.map(({ e, i }) => (
                <Element key={i} e={e} farge={fargeFor(e.farge)} />
              ))}
              {valgtElement && (
                <Håndtak e={valgtElement} punkt={valgt?.punkt} r={slingring * 0.6} />
              )}
              {tegner.length > 0 && (
                <path
                  className="symboltegner-ny"
                  d={svgBane([...tegner, ...(peker ? [peker] : [])], verktøy === 'flate')}
                  fill={verktøy === 'flate' ? fargeFor(mal.farge) : 'none'}
                  fillOpacity={0.5}
                  stroke={fargeFor(mal.farge)}
                  strokeWidth={verktøy === 'strek' ? mal.strek : 0}
                />
              )}
              {drag?.t === 'sirkel' && (
                <circle
                  className="symboltegner-ny"
                  cx={drag.midt[0]}
                  cy={drag.midt[1]}
                  r={Math.max(Math.hypot(drag.til[0] - drag.midt[0], drag.til[1] - drag.midt[1]), 0.001)}
                  fill={drag.slag === 'prikk' ? fargeFor(mal.farge) : 'none'}
                  fillOpacity={0.5}
                  stroke={fargeFor(mal.farge)}
                  strokeWidth={drag.slag === 'ring' ? mal.strek : 0}
                />
              )}
            </g>
          </svg>
          <div className="symboltegner-status">
            <span>{peker ? `x ${tall(peker[0], 2)}  y ${tall(peker[1], 2)} mm` : ' '}</span>
            {erLinje && <span>Linja går mot høyre; det som står under, havner på høyre side.</span>}
            <span className="symboltegner-zoom">
              <button className="liten" onClick={() => setUtsnitt((v) => rund(Math.min(50, v * 1.5)))} aria-label="Zoom ut">
                −
              </button>
              <button className="liten" onClick={() => setUtsnitt(startUtsnitt)}>
                Hele
              </button>
              <button className="liten" onClick={() => setUtsnitt((v) => rund(Math.max(0.2, v / 1.5)))} aria-label="Zoom inn">
                +
              </button>
            </span>
          </div>
        </div>

        <div className="symboltegner-panel">
          <label className="avkryss">
            <input type="checkbox" checked={fest} onChange={(ev) => setFest(ev.target.checked)} />
            <span>Fest til rutenettet ({tall(steg)} mm, Alt slipper)</span>
          </label>

          <h3>Elementer</h3>
          {elementer.length === 0 ? (
            <p className="hjelp">Ingen elementer. Velg et verktøy og tegn.</p>
          ) : (
            <ul className="symboltegner-liste">
              {elementer.map((e, i) => (
                <li key={i}>
                  <button
                    className={valgt?.element === i ? 'valgt' : undefined}
                    onClick={() => {
                      setVerktøy('velg')
                      setValgt({ element: i })
                    }}
                  >
                    <span className="symboltegner-fargeprikk" style={{ background: fargeFor(e.farge) }} />
                    {ELEMENTNAVN[e.slag]}
                    {e.slag === 'strek' || e.slag === 'ring' ? `, ${tall(e.strek ?? 0)} mm` : ''}
                    {e.slag === 'ring' || e.slag === 'prikk' ? `, ⌀ ${tall(e.diameter ?? 0)} mm` : ''}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {valgtElement && valgt && (
            <fieldset className="symboltegner-valgt">
              <legend>{ELEMENTNAVN[valgtElement.slag]}</legend>
              <label>
                <span>Farge</span>
                <select
                  value={valgtElement.farge}
                  onChange={(ev) => {
                    const farge = Number(ev.target.value)
                    setMal((m) => ({ ...m, farge }))
                    endreValgt((e) => ({ ...e, farge }))
                  }}
                >
                  {!fargeliste.some((f) => f.nummer === valgtElement.farge) && (
                    <option value={valgtElement.farge}>Farge {valgtElement.farge}</option>
                  )}
                  {fargeliste.map((f) => (
                    <option key={f.nummer} value={f.nummer}>
                      {f.navn || `Farge ${f.nummer}`}
                    </option>
                  ))}
                </select>
              </label>
              {(valgtElement.slag === 'strek' || valgtElement.slag === 'ring') && (
                <Mål
                  navn="Strek"
                  verdi={valgtElement.strek ?? 0}
                  onEndre={(strek) => {
                    setMal((m) => ({ ...m, strek }))
                    endreValgt((e) => ({ ...e, strek }))
                  }}
                />
              )}
              {(valgtElement.slag === 'ring' || valgtElement.slag === 'prikk') && (
                <Mål
                  navn="Diameter"
                  verdi={valgtElement.diameter ?? 0}
                  onEndre={(diameter) => endreValgt((e) => ({ ...e, diameter }))}
                />
              )}
              {valgtElement.slag === 'strek' && (
                <label>
                  <span>Ender</span>
                  <select
                    value={valgtElement.ender ?? 'butte'}
                    onChange={(ev) => endreValgt((e) => ({ ...e, ender: ev.target.value as Strekender }))}
                  >
                    <option value="butte">Butte</option>
                    <option value="runde">Runde</option>
                    <option value="gjærede">Butte, gjærede hjørner</option>
                  </select>
                </label>
              )}
              {valgt.punkt !== undefined && valgtElement.punkter[valgt.punkt] && (
                <div className="symboltegner-punkt">
                  <span>Punkt {valgt.punkt + 1}</span>
                  {(['x', 'y'] as const).map((akse, ai) => (
                    <Mål
                      key={akse}
                      navn={akse}
                      negativ
                      verdi={valgtElement.punkter[valgt.punkt!]![ai]!}
                      onEndre={(v) => {
                        const p = valgtElement.punkter[valgt.punkt!]!
                        const dx = ai === 0 ? v - p[0] : 0
                        const dy = ai === 1 ? v - p[1] : 0
                        endreValgt((e) => ({ ...e, punkter: medFlyttetPunkt(e.punkter, valgt.punkt!, dx, dy) }))
                      }}
                    />
                  ))}
                </div>
              )}
              <div className="knapperad">
                <button
                  className="liten"
                  onClick={() => {
                    endre((l) => [...l, flyttet(valgtElement, steg, -steg)])
                    setValgt({ element: elementer.length })
                  }}
                >
                  Dupliser
                </button>
                <button className="liten" onClick={() => endreValgt((e) => speilet(e, 'x'))} title="Speil venstre–høyre om midten">
                  Speil ↔
                </button>
                <button className="liten" onClick={() => endreValgt((e) => speilet(e, 'y'))} title="Speil opp–ned om midten">
                  Speil ↕
                </button>
                <button className="liten" onClick={slettValgt}>
                  {valgt.punkt !== undefined && valgtElement.punkter.length > 1 ? 'Slett punktet' : 'Slett'}
                </button>
              </div>
            </fieldset>
          )}

          <h3>Slik blir det</h3>
          <Forhåndsvisning symbol={symbol} tegning={arbeid} fargeFor={fargeFor} ordenFor={ordenFor} />
          <p className="hjelp">
            Målene er kartfilas millimeter. Tegningen gjelder bare utskriften; kartfila endres ikke.
          </p>
        </div>

        <div className="symboltegner-fot">
          <button onClick={angreSiste} disabled={angre.length === 0} title="Angre (Ctrl+Z)">
            Angre
          </button>
          <button onClick={gjørOmSiste} disabled={gjørOm.length === 0} title="Gjør om (Ctrl+Shift+Z)">
            Gjør om
          </button>
          <button
            disabled={lik(arbeid[del], fila[del])}
            onClick={() => {
              endre(() => fila[del] ?? [])
              setValgt(null)
            }}
          >
            Som i kartfila
          </button>
          <span className="mellomrom" />
          <button onClick={onLukk}>Avbryt</button>
          <button className="primar" onClick={bruk} disabled={!endret && !tegning}>
            Bruk
          </button>
        </div>
      </div>
    </Dialog>
  )
}

/** Punktet flyttet, med kontrollpunktene rundt et ankerpunkt i en kurve. */
function medFlyttetPunkt(punkter: readonly Tegnepunkt[], i: number, dx: number, dy: number): Tegnepunkt[] {
  const flytt = (p: Tegnepunkt): Tegnepunkt =>
    (p.length > 2 ? [rund(p[0] + dx), rund(p[1] + dy), p[2]!] : [rund(p[0] + dx), rund(p[1] + dy)]) as Tegnepunkt
  const erKontroll = (p: Tegnepunkt | undefined) => Boolean(p && (p[2] ?? 0) & (KONTROLL1 | KONTROLL2))
  return punkter.map((p, j) => {
    if (j === i) return flytt(p)
    // Kontrollpunktene på hver side av et ankerpunkt følger med, som i OCAD.
    if (!erKontroll(punkter[i]) && Math.abs(j - i) === 1 && erKontroll(p)) {
      const hull = j > i && ((punkter[j]![2] ?? 0) & HULL) !== 0
      return hull ? p : flytt(p)
    }
    return p
  })
}

/** Punktene uten punkt `i`; et ankerpunkt i en kurve tar kontrollpunktene foran seg med. */
function utenPunkt(punkter: readonly Tegnepunkt[], i: number): Tegnepunkt[] {
  const erKontroll = (p: Tegnepunkt | undefined) => Boolean(p && (p[2] ?? 0) & (KONTROLL1 | KONTROLL2))
  const borte = new Set([i])
  if (!erKontroll(punkter[i])) {
    if (erKontroll(punkter[i - 1])) borte.add(i - 1).add(i - 2)
  } else {
    // Et kontrollpunkt alene gjør kurven om til et rett stykke.
    const første = ((punkter[i]![2] ?? 0) & KONTROLL1) !== 0 ? i : i - 1
    borte.add(første).add(første + 1)
  }
  return punkter
    .filter((_, j) => !borte.has(j))
    .map((p) => p) as Tegnepunkt[]
}

function Element({ e, farge }: { e: Symbolelement; farge: string }) {
  const [cx, cy] = e.punkter[0] ?? [0, 0]
  switch (e.slag) {
    case 'prikk':
      return <circle cx={cx} cy={cy} r={(e.diameter ?? 0) / 2} fill={farge} />
    case 'ring': {
      const strek = e.strek ?? 0
      return <circle cx={cx} cy={cy} r={Math.max(0, (e.diameter ?? 0) / 2 - strek / 2)} fill="none" stroke={farge} strokeWidth={strek} />
    }
    case 'flate':
      return <path d={svgBane(e.punkter, true)} fill={farge} fillRule="evenodd" />
    case 'strek':
      return (
        <path
          d={svgBane(e.punkter, false)}
          fill="none"
          stroke={farge}
          strokeWidth={e.strek ?? 0}
          strokeLinecap={e.ender === 'runde' ? 'round' : 'butt'}
          strokeLinejoin={e.ender === 'runde' ? 'round' : e.ender === 'gjærede' ? 'miter' : 'bevel'}
        />
      )
  }
}

/** Punktene i det valgte elementet, med kontrollpunktene som firkanter. */
function Håndtak({ e, punkt, r }: { e: Symbolelement; punkt: number | undefined; r: number }) {
  const kontroll = (p: Tegnepunkt) => ((p[2] ?? 0) & (KONTROLL1 | KONTROLL2)) !== 0
  return (
    <g className="symboltegner-håndtak">
      {e.slag !== 'ring' && e.slag !== 'prikk' &&
        e.punkter.map((p, i) => {
          if (!kontroll(p)) return null
          const anker = (p[2] ?? 0) & KONTROLL1 ? e.punkter[i - 1] : e.punkter[i + 1]
          return anker ? <line key={`l${i}`} x1={anker[0]} y1={anker[1]} x2={p[0]} y2={p[1]} /> : null
        })}
      {e.punkter.map((p, i) =>
        kontroll(p) ? (
          <rect key={i} className={i === punkt ? 'valgt' : undefined} x={p[0] - r * 0.8} y={p[1] - r * 0.8} width={r * 1.6} height={r * 1.6} />
        ) : (
          <circle key={i} className={i === punkt ? 'valgt' : undefined} cx={p[0]} cy={p[1]} r={r} />
        ),
      )}
    </g>
  )
}

function Mål({ navn, verdi, onEndre, negativ }: { navn: string; verdi: number; onEndre: (v: number) => void; negativ?: boolean }) {
  const [tekst, setTekst] = useState(String(rund(verdi)))
  useEffect(() => setTekst(String(rund(verdi))), [verdi])
  return (
    <label>
      <span>{navn}</span>
      <input
        type="number"
        step={0.01}
        min={negativ ? undefined : 0}
        value={tekst}
        aria-label={`${navn}, millimeter`}
        onChange={(ev) => {
          setTekst(ev.target.value)
          const v = Number(ev.target.value.replace(',', '.'))
          if (ev.target.value.trim() !== '' && Number.isFinite(v) && (negativ || v >= 0)) onEndre(rund(v))
        }}
      />
      <span>mm</span>
    </label>
  )
}

/**
 * Symbolet i omtrent ekte størrelse, forstørret fire ganger: et punkt for seg,
 * en rett linje med symbolene langs seg, eller en flate med mønsteret.
 */
function Forhåndsvisning({
  symbol,
  tegning,
  fargeFor,
  ordenFor,
}: {
  symbol: Kartsymbol
  tegning: Symboltegning
  fargeFor: (n: number) => string
  ordenFor: (n: number) => number
}) {
  const ordnet = (l: Symbolelement[] | undefined) => (l ?? []).slice().sort((a, b) => ordenFor(b.farge) - ordenFor(a.farge))
  const alle = (l: Symbolelement[] | undefined, dx: number, dy: number, key: string, snu = false) => (
    <g key={key} transform={`translate(${dx} ${dy})${snu ? ' rotate(180)' : ''}`}>
      {ordnet(l).map((e, i) => (
        <Element key={i} e={e} farge={fargeFor(e.farge)} />
      ))}
    </g>
  )
  let innhold: ReactElement[] = []
  let [b, h] = [8, 4]
  if (symbol.type === 1) {
    const r = Math.max(0.5, tegningsradius(tegning.symbol ?? []) * 1.3)
    ;[b, h] = [2 * r, 2 * r]
    innhold = [alle(tegning.symbol, 0, 0, 's')]
  } else if (symbol.type === 3 && symbol.mønster) {
    const { bredde, høyde } = symbol.mønster
    ;[b, h] = [10, 5]
    for (let x = -b / 2 + bredde / 2; x < b / 2; x += Math.max(bredde, 0.05))
      for (let y = -h / 2 + høyde / 2; y < h / 2; y += Math.max(høyde, 0.05)) innhold.push(alle(tegning.symbol, x, y, `${x}-${y}`))
  } else if (symbol.type === 2) {
    ;[b, h] = [12, 3]
    const strek = symbol.strek ?? 0
    innhold.push(<line key="l" x1={-b / 2 + 0.5} y1={0} x2={b / 2 - 0.5} y2={0} stroke="#999" strokeWidth={strek} />)
    const steg = symbol.stipling ? symbol.stipling.hoved + symbol.stipling.mellomrom : 0
    if (steg > 0.05 && tegning.hoved)
      for (let x = -b / 2 + 0.5 + steg; x < b / 2 - 0.5; x += steg) innhold.push(alle(tegning.hoved, x, 0, `h${x}`))
    if (tegning.start) innhold.push(alle(tegning.start, -b / 2 + 0.5, 0, 'start'))
    if (tegning.slutt) innhold.push(alle(tegning.slutt, b / 2 - 0.5, 0, 'slutt'))
  }
  const forstørrelse = 4
  return (
    <svg
      className="symboltegner-forhånd"
      viewBox={`${-b / 2} ${-h / 2} ${b} ${h}`}
      style={{ width: `${b * forstørrelse}mm`, height: `${h * forstørrelse}mm` }}
      role="img"
      aria-label="Symbolet forstørret fire ganger"
    >
      <g transform="scale(1 -1)">{innhold}</g>
    </svg>
  )
}
