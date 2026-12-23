/**
 * Løypepåtrykket som ikke er poster: kryssingspunkter, forbudte områder og
 * ruter, grenser, farlige og stengte områder, førstehjelp og drikke.
 *
 * Her ligger tre ting som hører sammen: hvordan symbolene kjennes igjen i
 * Purple Pen og OCAD, og hvordan de tegnes. Tegningen gjøres som geometri i
 * kartfilas millimeter, ikke som piksler, slik at symbolene dreies og skaleres
 * med kartet nøyaktig som strekkene gjør.
 */
import { ISOM, type Normmål } from './kartnorm'
import type { Kartsymbol, KartsymbolArt, Punkt } from './types'

/** Purple Pens `kind` på `<special-object>`, oversatt. Resten er ikke påtrykk vi viser. */
export const PPEN_SYMBOL: Record<string, KartsymbolArt> = {
  'optional-crossing-point': 'kryssingspunkt',
  'crossing-section': 'kryssingsseksjon',
  'forbidden-route': 'forbudt-rute',
  boundary: 'forbudt-grense',
  'out-of-bounds': 'forbudt-område',
  'dangerous-area': 'farlig-område',
  'temporary-construction': 'stengt-område',
  'first-aid': 'førstehjelp',
  water: 'drikke',
  parking: 'parkering',
  info: 'informasjon',
  toilet: 'toalett',
}

/** Fargen et nytt kutt får: blått, i Purple Pens CMYK («c,m,y,k»), se lib/kutting.ts. */
export const KUTTFARGE = '1,0.5,0,0'

/** Fargene layout og kutting kan velge mellom, som Purple Pen-farger. */
export const LAYOUTFARGER: { farge: string; navn: string }[] = [
  { farge: 'purple', navn: 'Løypefarge' },
  { farge: 'black', navn: 'Svart' },
  { farge: '1,0.5,0,0', navn: 'Blå' },
  { farge: '0,1,1,0', navn: 'Rød' },
  { farge: '0.76,0,0.91,0', navn: 'Grønn' },
  { farge: '0,0.56,1,0.18', navn: 'Brun' },
  { farge: '0,0.5,1,0', navn: 'Oransje' },
  { farge: '0,0,0,0.5', navn: 'Grå' },
  { farge: '0,0,0,0', navn: 'Hvit' },
]

/** OCADs symboltyper. */
export type OcadGeometri = 'punkt' | 'linje' | 'flate'

/**
 * Regler for å kjenne igjen OCAD-symbolene, i den rekkefølgen de prøves.
 *
 * Symbolnummeret er ikke til å stole på: OCAD-symbolsettene nummererer ulikt
 * (708 er grensa for forbudt område i ett sett og kryssingspunkt i et annet).
 * Navnet og geometritypen sier mer, og løypeleggerne skriver dem på engelsk,
 * norsk eller svensk. Rekkefølgen betyr noe: «Uncrossable boundary» inneholder
 * «cross», og «forbudt rute» inneholder «forbudt».
 */
const OCAD_REGLER: [RegExp, Partial<Record<OcadGeometri, KartsymbolArt>>][] = [
  [/marked|merket|snitsl|course line|forbindelse|sammanbind|manus|number|nummer|title|tittel/i, {}],
  [
    /out-of-bounds route|forbidden route|forbudt (rute|trasé|vei)|förbjuden (väg|rutt)/i,
    { punkt: 'forbudt-rute', linje: 'forbudt-rute' },
  ],
  [
    /uncrossable|ikke.?kryss|okorsbar|boundary|grense|gräns|kantl|outlin/i,
    { linje: 'forbudt-grense' },
  ],
  [
    /crossing|kryss|passering|gjennomgang|passage|övergång/i,
    { punkt: 'kryssingspunkt', linje: 'kryssingsseksjon' },
  ],
  [/danger|farlig/i, { flate: 'farlig-område', linje: 'forbudt-grense' }],
  [/constr|closed|stengt|konstruk|byggeplass/i, { flate: 'stengt-område', linje: 'forbudt-grense' }],
  [
    /out-of-bounds|forbud|förbjud|temp/i,
    { flate: 'forbudt-område', linje: 'forbudt-grense' },
  ],
  [/first aid|førstehjelp|sjukvård|förstahjälp|sanitet/i, { punkt: 'førstehjelp' }],
  [/refreshment|drikke|væske|vatten|water|drink|langning/i, { punkt: 'drikke' }],
  [/parkering|parking/i, { punkt: 'parkering' }],
  [/toalett|toilet|\bwc\b/i, { punkt: 'toalett' }],
  [/\binfo(rmasjon|rmation)?\b/i, { punkt: 'informasjon' }],
  [/map issue|kartutdel|kartutlever/i, { punkt: 'kartutdeling' }],
]

/** Hva et OCAD-symbol er, ut fra navnet og geometrien. */
export function ocadSymbolArt(
  navn: string,
  geometri: OcadGeometri,
): KartsymbolArt | undefined {
  for (const [mønster, arter] of OCAD_REGLER) {
    if (!mønster.test(navn)) continue
    const art = arter[geometri]
    // Et navn som treffer, men med feil geometri, prøves videre: «Out-of-bounds
    // area, solid line» er både grense og område avhengig av typen.
    if (art) return art
    if (Object.keys(arter).length === 0) return undefined
  }
  return undefined
}

/** Et OCAD-koordinat: x og y i hundredels millimeter, med flagg. */
export type OcadKoordinat = number[] & { xFlags?: number; yFlags?: number }

/**
 * Leser en OCAD-polylinje til ringer i millimeter.
 *
 * Kurver er lagret som Bézier-kurver, med to kontrollpunkter flagget foran
 * hvert endepunkt; de flates ut til korte rette biter. Et hull i en flate
 * begynner med et eget flagg, og gir en ny ring.
 */
export function ocadRinger(coords: OcadKoordinat[], enhet = 100): Punkt[][] {
  const ringer: Punkt[][] = []
  let ring: Punkt[] = []
  const tilMm = (c: OcadKoordinat): Punkt => ({ x: c[0] / enhet, y: c[1] / enhet })

  for (let i = 0; i < coords.length; i++) {
    const c = coords[i]
    if ((c.yFlags ?? 0) & 0x02 && ring.length > 0) {
      ringer.push(ring)
      ring = []
    }
    const neste = coords[i + 1]
    const etter = coords[i + 2]
    if (
      ring.length > 0 &&
      (c.xFlags ?? 0) & 0x01 &&
      neste &&
      (neste.xFlags ?? 0) & 0x02 &&
      etter
    ) {
      // c og neste er kontrollpunkter; etter er endepunktet.
      ring.push(...bezier(ring[ring.length - 1], tilMm(c), tilMm(neste), tilMm(etter)))
      i += 2
      continue
    }
    ring.push(tilMm(c))
  }
  if (ring.length > 0) ringer.push(ring)
  return ringer
}

function bezier(p0: Punkt, p1: Punkt, p2: Punkt, p3: Punkt, steg = 8): Punkt[] {
  const ut: Punkt[] = []
  for (let k = 1; k <= steg; k++) {
    const t = k / steg
    const u = 1 - t
    ut.push({
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    })
  }
  return ut
}

// --- Tegning ---

/** Ferdig geometri, i kartfilas millimeter. Bredder er i normmillimeter. */
export interface Symbolgeometri {
  linjer: { punkter: Punkt[]; bredde: number }[]
  /** Fylte flater, som korset i førstehjelpssymbolet. */
  flater: Punkt[][][]
}

/** Påtrykkets linjebredde. */
const STREK = 0.35
/** Begeret til drikkepost (713) har litt tykkere strek enn resten av påtrykket. */
const BEGER_STREK = 0.4
/**
 * Skravuren i forbudte, farlige og stengte områder (709): 0,2 mm strek med
 * 1,2 mm mellom strekene, etter rettelsen fra 2022.
 */
const SKRAVUR = 0.2
const SKRAVUR_AVSTAND = 1.2
/**
 * Midlertidig stengt område / midlertidig byggverk (ISSprOM 714, f.eks. fortau,
 * kafé, telt): svært tett lilla krysskravur med heltrukket kantlinje.
 */
const STENGT_SKRAVUR = 0.2
const STENGT_AVSTAND = 0.45
const STENGT_KANT = 0.25
/**
 * Krysset i en forbudt rute (711): halv bredde fra midten til armenes
 * senterlinje, så krysset blir 3,0 mm bredt med strek, og avstanden mellom
 * kryssene.
 */
const KRYSS = (3.0 - STREK) / 2
const KRYSS_AVSTAND = 4

/**
 * Formene til punktsymbolene, i normmillimeter rundt punktet, med kartets x
 * mot øst og y mot nord. Målene er OCADs egne definisjoner i
 * ISOM 2017-symbolsettet, regnet tilbake fra den forstørrede 1:10 000-utgaven.
 */
const KRYSSINGSBUE: Punkt[] = [
  ...[
    [1.15, 1.52],
    [0.73, 0.97, 0.47, 0.66, 0.47, 0],
    [0.47, -0.65, 0.73, -0.98, 1.15, -1.52],
  ].flatMap(bezierFra),
]

function bezierFra(tall: number[], i: number, alle: number[][]): Punkt[] {
  if (i === 0) return [{ x: tall[0], y: tall[1] }]
  const forrige = alle[i - 1]
  const p0 = { x: forrige[forrige.length - 2], y: forrige[forrige.length - 1] }
  return bezier(
    p0,
    { x: tall[0], y: tall[1] },
    { x: tall[2], y: tall[3] },
    { x: tall[4], y: tall[5] },
  )
}

/** Førstehjelpskorset (712): 4,0 mm bredt, med armer 1,33 mm brede. */
const ARM = 1.33 / 2
const FØRSTEHJELP: Punkt[] = [
  [-2, ARM], [-ARM, ARM], [-ARM, 2], [ARM, 2], [ARM, ARM], [2, ARM],
  [2, -ARM], [ARM, -ARM], [ARM, -2], [-ARM, -2], [-ARM, -ARM], [-2, -ARM],
].map(([x, y]) => ({ x, y }))

/**
 * Begeret: en ellipse som åpning, og sidene ned mot en smalere bunn. Med
 * streken blir det 3,5 mm bredt og høyt, og 2,1 mm bredt i bunnen.
 */
const BEGER: Punkt[][] = (() => {
  const åpning: Punkt[] = []
  for (let k = 0; k <= 24; k++) {
    const a = (k / 24) * 2 * Math.PI
    åpning.push({ x: 1.55 * Math.cos(a), y: 1.2 + 0.4 * Math.sin(a) })
  }
  return [
    åpning,
    [
      { x: -1.55, y: 1.2 },
      { x: -0.85, y: -1.5 },
      { x: 0.85, y: -1.5 },
      { x: 1.55, y: 1.2 },
    ],
  ]
})()

/** Avrundet rektangel som lukket polylinje, i normmillimeter rundt (0, 0). */
function avrundetRamme(halvB: number, halvH: number, r: number): Punkt[] {
  const ut: Punkt[] = []
  const hjørner: [number, number, number, number][] = [
    [halvB - r, halvH - r, 0, Math.PI / 2],
    [-(halvB - r), halvH - r, Math.PI / 2, Math.PI],
    [-(halvB - r), -(halvH - r), Math.PI, (3 * Math.PI) / 2],
    [halvB - r, -(halvH - r), (3 * Math.PI) / 2, 2 * Math.PI],
  ]
  for (const [cx, cy, a0, a1] of hjørner) {
    for (let k = 0; k <= 4; k++) {
      const a = a0 + ((a1 - a0) * k) / 4
      ut.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) })
    }
  }
  ut.push(ut[0]!)
  return ut
}

/** Sirkel som lukket polylinje rundt (cx, cy). */
function sirkelLinje(cx: number, cy: number, r: number, steg = 24): Punkt[] {
  const ut: Punkt[] = []
  for (let k = 0; k <= steg; k++) {
    const a = (k / steg) * 2 * Math.PI
    ut.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) })
  }
  return ut
}

/** Parkering (P): 3,8 × 3,8 mm ramme med tydelig P inni. */
const PARKERING: Punkt[][] = (() => {
  const bue: Punkt[] = []
  for (let k = 0; k <= 10; k++) {
    const a = Math.PI / 2 - (k / 10) * Math.PI
    bue.push({ x: 0.15 + 0.65 * Math.cos(a), y: 0.45 + 0.65 * Math.sin(a) })
  }
  return [
    avrundetRamme(1.9, 1.9, 0.4),
    [
      { x: -0.6, y: -1.15 },
      { x: -0.6, y: 1.1 },
      ...bue,
      { x: -0.6, y: -0.2 },
    ],
  ]
})()

/** Informasjon (i): sirkel med diameter 3,8 mm og en tydelig i inni. */
const INFORMASJON_LINJER: Punkt[][] = [
  sirkelLinje(0, 0, 1.9, 28),
  [
    { x: 0, y: -1.05 },
    { x: 0, y: 0.25 },
  ],
  [
    { x: -0.4, y: -1.05 },
    { x: 0.4, y: -1.05 },
  ],
  [
    { x: -0.32, y: 0.25 },
    { x: 0, y: 0.25 },
  ],
]
const INFORMASJON_PRIKK: Punkt[] = sirkelLinje(0, 0.95, 0.28, 12).slice(0, -1)

/** Toalett (WC): 4,4 × 3,4 mm ramme med W og C inni. */
const TOALETT: Punkt[][] = (() => {
  const cBue: Punkt[] = []
  for (let k = 0; k <= 12; k++) {
    const a = 0.22 * Math.PI + (k / 12) * 1.56 * Math.PI
    cBue.push({ x: 1.05 + 0.62 * Math.cos(a), y: 0.8 * Math.sin(a) })
  }
  return [
    avrundetRamme(2.2, 1.7, 0.4),
    [
      { x: -1.65, y: 0.8 },
      { x: -1.35, y: -0.8 },
      { x: -0.95, y: 0.25 },
      { x: -0.55, y: -0.8 },
      { x: -0.25, y: 0.8 },
    ],
    cBue,
  ]
})()

/**
 * Bygger geometrien for ett symbol.
 *
 * `skala` gjør normmillimeter om til kartfilas millimeter, se `kartMm` i
 * kartnorm.ts: symbolene skal være like store som påtrykket ellers.
 *
 * `nord` er hvor nord står på arket, i grader mot klokka fra kartets nord:
 * når kartet dreies for misvisningen, står piktogrammene, kryssene og
 * skraveringen rett mot de nye nordlinjene og ikke på skrå med kartet.
 * Symboler som følger terrenget (kryssingspunktet, kartutdelingen), har sin
 * egen vinkel og dreies med kartet.
 */
export function symbolgeometri(
  symbol: Kartsymbol,
  skala: (normMm: number) => number,
  norm: Normmål = ISOM,
  nord = 0,
): Symbolgeometri {
  const ut: Symbolgeometri = { linjer: [], flater: [] }
  const [p] = symbol.punkter
  if (!p) return ut
  // Egne størrelser kan gjøre strekene tykkere eller tynnere enn normens.
  const f = norm.strek / STREK

  const følgerTerrenget = symbol.art === 'kryssingspunkt' || symbol.art === 'kartutdeling'
  const vinkel = (((symbol.vinkel ?? 0) + (følgerTerrenget ? 0 : nord)) * Math.PI) / 180
  const cos = Math.cos(vinkel)
  const sin = Math.sin(vinkel)
  const plasser = (form: Punkt[]): Punkt[] =>
    form.map(({ x, y }) => {
      const sx = skala(x)
      const sy = skala(y)
      return { x: p.x + sx * cos - sy * sin, y: p.y + sx * sin + sy * cos }
    })

  switch (symbol.art) {
    case 'kryssingspunkt': {
      const speil = KRYSSINGSBUE.map(({ x, y }) => ({ x: -x, y }))
      ut.linjer.push(
        { punkter: plasser(KRYSSINGSBUE), bredde: norm.strek },
        { punkter: plasser(speil), bredde: norm.strek },
      )
      break
    }
    case 'kartutdeling':
      ut.linjer.push({
        punkter: plasser([
          { x: -1.25, y: 0 },
          { x: 1.25, y: 0 },
        ]),
        bredde: 0.6 * f,
      })
      break
    case 'førstehjelp':
      ut.flater.push([plasser(FØRSTEHJELP)])
      break
    case 'drikke':
      for (const del of BEGER) ut.linjer.push({ punkter: plasser(del), bredde: BEGER_STREK * f })
      break
    case 'parkering':
      for (const del of PARKERING) ut.linjer.push({ punkter: plasser(del), bredde: norm.strek })
      break
    case 'informasjon':
      for (const del of INFORMASJON_LINJER) {
        ut.linjer.push({ punkter: plasser(del), bredde: norm.strek })
      }
      ut.flater.push([plasser(INFORMASJON_PRIKK)])
      break
    case 'toalett':
      for (const del of TOALETT) ut.linjer.push({ punkter: plasser(del), bredde: norm.strek })
      break
    case 'forbudt-rute':
      if (symbol.punkter.length === 1) {
        ut.linjer.push(...kryss(p, skala(KRYSS), norm.strek, cos, sin))
      } else {
        for (const q of langsLinja(symbol.punkter, skala(KRYSS_AVSTAND))) {
          ut.linjer.push(...kryss(q, skala(KRYSS), norm.strek, cos, sin))
        }
      }
      break
    case 'kryssingsseksjon':
    case 'kutt':
      // Kuttet har strekkenes bredde; enden kortes inn ved ringen av den
      // som tegner, som vet hvor postene står (`kuttlinje`).
      ut.linjer.push({ punkter: symbol.punkter, bredde: norm.strek })
      break
    case 'forbudt-grense':
      ut.linjer.push({ punkter: symbol.punkter, bredde: norm.grense })
      break
    case 'stengt-område': {
      const ringer = [symbol.punkter, ...(symbol.hull ?? [])]
      const avstand = skala(STENGT_AVSTAND)
      for (const v of [45, -45]) {
        for (const bit of skravur(ringer, v + nord, avstand)) {
          ut.linjer.push({ punkter: bit, bredde: STENGT_SKRAVUR * f })
        }
      }
      for (const ring of ringer) {
        if (ring.length >= 2) {
          ut.linjer.push({ punkter: [...ring, ring[0]!], bredde: STENGT_KANT * f })
        }
      }
      break
    }
    case 'forbudt-område':
    case 'farlig-område': {
      const ringer = [symbol.punkter, ...(symbol.hull ?? [])]
      const avstand = skala(SKRAVUR_AVSTAND)
      // Forbudt er krysskravert, farlig bare én vei — slik de skilles i påtrykket.
      const vinkler = symbol.art === 'farlig-område' ? [45] : [45, -45]
      for (const v of vinkler) {
        for (const bit of skravur(ringer, v + nord, avstand)) {
          ut.linjer.push({ punkter: bit, bredde: SKRAVUR * f })
        }
      }
      break
    }
  }
  return ut
}

function kryss(p: Punkt, r: number, bredde: number, cos = 1, sin = 0): { punkter: Punkt[]; bredde: number }[] {
  const q = (x: number, y: number): Punkt => ({ x: p.x + x * cos - y * sin, y: p.y + x * sin + y * cos })
  return [
    { punkter: [q(-r, -r), q(r, r)], bredde },
    { punkter: [q(-r, r), q(r, -r)], bredde },
  ]
}

/** Punkter med jevn avstand langs en linje, med det første et halvt steg inn. */
export function langsLinja(linje: Punkt[], avstand: number): Punkt[] {
  const ut: Punkt[] = []
  let igjen = avstand / 2
  for (let i = 1; i < linje.length; i++) {
    const a = linje[i - 1]
    const b = linje[i]
    const lengde = Math.hypot(b.x - a.x, b.y - a.y)
    let pos = igjen
    while (pos <= lengde) {
      const t = pos / lengde
      ut.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
      pos += avstand
    }
    igjen = pos - lengde
  }
  return ut
}

/**
 * Skraverer en flate: parallelle linjer i gitt vinkel, kuttet der de går inn
 * og ut av flaten. Hull håndteres av samme regel — en linje som krysser en
 * kant, bytter mellom innenfor og utenfor.
 */
export function skravur(
  ringer: Punkt[][],
  vinkelGrader: number,
  avstand: number,
): Punkt[][] {
  if (avstand <= 0) return []
  const v = (vinkelGrader * Math.PI) / 180
  // Retningen linjene går i, og normalen de forskyves langs.
  const d = { x: Math.cos(v), y: Math.sin(v) }
  const n = { x: -d.y, y: d.x }

  const kanter: [Punkt, Punkt][] = []
  let min = Infinity
  let max = -Infinity
  for (const ring of ringer) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]
      const b = ring[(i + 1) % ring.length]
      kanter.push([a, b])
      const s = a.x * n.x + a.y * n.y
      min = Math.min(min, s)
      max = Math.max(max, s)
    }
  }

  const ut: Punkt[][] = []
  // Linjene legges på faste avstander fra origo, slik at to naboflater får
  // skravur som henger sammen.
  for (let s = Math.ceil(min / avstand) * avstand; s <= max; s += avstand) {
    const treff: number[] = []
    for (const [a, b] of kanter) {
      const sa = a.x * n.x + a.y * n.y - s
      const sb = b.x * n.x + b.y * n.y - s
      if ((sa < 0) === (sb < 0)) continue
      const t = sa / (sa - sb)
      const x = a.x + (b.x - a.x) * t
      const y = a.y + (b.y - a.y) * t
      treff.push(x * d.x + y * d.y)
    }
    treff.sort((a, b) => a - b)
    for (let i = 0; i + 1 < treff.length; i += 2) {
      ut.push(
        [treff[i], treff[i + 1]].map((u) => ({
          x: u * d.x + s * n.x,
          y: u * d.y + s * n.y,
        })),
      )
    }
  }
  return ut
}
