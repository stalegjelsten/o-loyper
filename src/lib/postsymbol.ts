/**
 * Postsymbolet slik det tegnes i kartet: mål, farger og SVG.
 *
 * Målene kommer fra kartnormen, og fargene fra hvor langt posten er kommet.
 * Begge hører sammen her framfor i kartkomponenten: symbolet er det eneste
 * appen tegner selv, og det er verdt å kunne regne på og teste uten å starte et
 * kart først.
 */
import {
  ISOM,
  KRYSSKUTT_MM,
  kartMm,
  normMmTilPiksler,
  strekluft,
  normmål,
  type Normmål,
  type Paatrykk,
} from './kartnorm'
import { nummerAvstand, nummerBoks, nummerLuft, nummerSkrift } from './postnummer'
import { symbolgeometri } from './kartsymboler'
import type { Control, ControlState, KartsymbolArt, Punkt, Ringklipp } from './types'

/**
 * Postene som ikke er ringer, men tegnes med sitt eget symbol: kryssingspunktet
 * som to buer, kartutdelingen som en strek. De står likevel i løypa og kan
 * krysses av som en post — de må settes ut og merkes som alt annet.
 */
const EGET_SYMBOL: Partial<Record<Control['kind'], KartsymbolArt>> = {
  'crossing-point': 'kryssingspunkt',
  'map-issue': 'kartutdeling',
}

/** Halve bredden av kryssingspunktet og kartutdelingen, i normmillimeter. */
const EGET_SYMBOL_RADIUS: Partial<Record<Control['kind'], number>> = {
  'crossing-point': Math.hypot(1.15, 1.52),
  'map-issue': 1.25,
}

/**
 * Fargen sier hvor langt posten er kommet.
 *
 * Lilla er løypepåtrykkets egen farge, og betyr at ingen har vært der ennå.
 * Blått er satt ut: enheten henger i skogen, men ingen andre har sett den. Grønt
 * kommer først når en annen enn den som satte ut har kontrollert posten — grønt
 * skal bety at noe er godkjent, ikke bare gjort. Prøveløpt er også grønt, men er
 * det eneste trinnet som får hake og fyll: da er posten funnet fra løypa, og det
 * er den siste sjekken som finnes.
 *
 * Trinnene mellom planlagt og utsatt — postplassen sjekket, merkinga satt opp
 * og kontrollert — ligger på en rampe fra lilla mot blått. Det er ikke pynt:
 * det man leser av kartet på avstand er hvor langt fram i rekka en post er
 * kommet, og en rampe gir det svaret uten at man må huske fire farger. Selve
 * skillet som betyr noe i skogen står likevel skarpt, for det er der fargen
 * bytter familie: blått betyr at enheten henger.
 *
 * Hentet inn er grått, og faller med vilje utenfor hele rampen. Fargene ellers
 * sier hvor langt fram arbeidet er kommet; grått sier at posten ikke er der
 * lenger. Under innhentingen er det nettopp det skillet man leser av kartet —
 * grønt står igjen i skogen, grått er i sekken — og et grønt-mot-grønnere skille
 * ville vært umulig å se i sollys.
 *
 * Verdiene skal være de samme som `--lilla`, `--steg-*`, `--bla`, `--gronn`,
 * `--grabb` og `--raud` i styles.css, som prikkene i postlista bruker. Kartet tegnes på hvit
 * bunn uansett tema, så fargene står her framfor å hentes fra temaet.
 */
export const STATE_COLORS: Record<ControlState, string> = {
  planlagt: '#b0009e',
  sjekket: '#8f2bc9',
  merket: '#6f3ad6',
  'merke-kontrollert': '#4a49d4',
  utsatt: '#0b57d0',
  kontrollert: '#1b8a3f',
  prøveløpt: '#1b8a3f',
  innhentet: '#6b6b6b',
  problem: '#c62828',
}

/**
 * Fargen på en post som er huket av til en felles handling.
 *
 * Ravgul, som er den ene fargen stigen ikke bruker: magenta, fiolett, blått,
 * grønt, grått og rødt er alle opptatt av framdriften, se `STATE_COLORS`. En
 * markering i en av dem ville sagt noe om hvor posten står i arbeidet, som er
 * det siste den skal si — utvalget er «disse åtte skal Jens ha», og det går på
 * tvers av hvor langt hver av dem er kommet.
 *
 * At det ikke er den samme blåfargen som i tabellen er med vilje. I tabellen
 * står avkryssingsboksen ved siden av raden og sier hva som er valgt; fargen er
 * bare et ekko. I kartet er markeringen det eneste som sier det, og den ligger
 * rundt en ring som selv er blå når posten er satt ut — den vanligste
 * tilstanden av alle.
 */
export const VALGT_FARGE = '#e8710a'

/**
 * Hvor tett den hvite kanten rundt postnummeret er.
 *
 * Kanten er der for at tallet skal være til å lese også mot mørk skog og gule
 * flater, men den er bred — bredere enn tallets egne streker — og full hvit ville
 * skrapt bort et felt av kartet rundt hvert siffer. Halvveis gjennomsiktig
 * beholder lesbarheten mens kurven eller stien under fortsatt kan følges.
 *
 * Ringene og tallet selv tones i CSS, se `--paatrykk-tetthet` i styles.css.
 * Kanten kan ikke tones der: den ligger i samme element som tallet.
 */
const NUMMER_KANT_TETTHET = 0.55

/** Symbolets radius i normmillimeter, altså slik normen oppgir målet. */
export function radiusNormMm(kind: Control['kind'], norm: Normmål = ISOM): number {
  if (kind === 'start' || kind === 'map-exchange') {
    // Trekantens omskrevne sirkel: siden delt på roten av tre.
    return norm.start / Math.sqrt(3)
  }
  if (kind === 'finish') return norm.målYtre / 2
  const eget = EGET_SYMBOL_RADIUS[kind]
  return eget !== undefined ? eget * norm.symbolskala : norm.postring / 2
}

/** Samme radius i kartfilas millimeter, som er rommet postene ligger i. */
export function radiusKartMm(kind: Control['kind'], p: Paatrykk): number {
  return kartMm(radiusNormMm(kind, normmål(p)), p)
}

/**
 * Hvor langt fra postens midte forbindelseslinja slutter, i kartfilas
 * millimeter: utenfor ringens strek, med luft imellom, se `LUFT_VED_RING_MM`.
 * Kartutdelinga (`map-issue`) er en tverrstrek som merkinga går helt inn til.
 */
export function strekkuttKartMm(kind: Control['kind'], p: Paatrykk): number {
  if (kind === 'map-issue') return 0
  const norm = normmål(p)
  return kartMm(radiusNormMm(kind, norm) + norm.strek / 2 + strekluft(p), p)
}

/**
 * Hvor langt kuttet går på hver side av en krysning, i kartfilas
 * millimeter, se `KRYSSKUTT_MM` og `kuttKryssinger` i legs.ts.
 */
export function kryssluftKartMm(p: Paatrykk): number {
  return kartMm(KRYSSKUTT_MM, p)
}

/** Hele symbolets bredde i piksler, med litt luft rundt til strek og tall. */
export function ringPiksler(
  kind: Control['kind'],
  p: Paatrykk,
  zoom: number,
): number {
  const px = ringPikslerUtenGrense(kind, p, zoom)
  // Under en viss størrelse blir ringen umulig å treffe med fingeren, og
  // over en viss størrelse fyller den hele skjermen uten å hjelpe.
  return Math.min(Math.max(px, 22), 400)
}

function ringPikslerUtenGrense(kind: Control['kind'], p: Paatrykk, zoom: number): number {
  const norm = normmål(p)
  return normMmTilPiksler(radiusNormMm(kind, norm) * 2 + norm.strek * 2, p, zoom)
}

/**
 * Hvor mye større eller mindre ringen vises enn kartnormen sier, fordi
 * `ringPiksler` holder den mellom en minste og en største størrelse. 1 når
 * den står i riktig størrelse. Det som skal ligge på selve ringen — ankrene
 * i endene av et klipp, treffet for saksa — må ganges med dette, ellers blir
 * det liggende utenfor ringen når man zoomer langt inn eller ut.
 */
export function ringVisningsskala(kind: Control['kind'], p: Paatrykk, zoom: number): number {
  const px = ringPikslerUtenGrense(kind, p, zoom)
  return px > 0 ? ringPiksler(kind, p, zoom) / px : 1
}

/**
 * Der noe som står et stykke fra posten — postnummeret — faktisk tegnes på
 * skjermen: avstanden fra posten forstørres like mye som ringen
 * (`ringVisningsskala`). Uten dette sto knotten til nummeret et godt stykke
 * fra tallet når kartet var zoomet ut.
 */
export function vistFraPost(post: Punkt, punkt: Punkt, skala: number): Punkt {
  return { x: post.x + (punkt.x - post.x) * skala, y: post.y + (punkt.y - post.y) * skala }
}

/** Det motsatte av `vistFraPost`: fra der det står på skjermen, til kartets mål. */
export function sannFraPost(post: Punkt, vist: Punkt, skala: number): Punkt {
  const s = skala > 0 ? skala : 1
  return { x: post.x + (vist.x - post.x) / s, y: post.y + (vist.y - post.y) / s }
}

/**
 * Tegner postsymbolet i kartnormens mål.
 *
 * Formen tegnes i et normalisert rutenett ut fra normens egne millimetermål;
 * hvor stor den blir på skjermen bestemmes av `px`, som kommer fra påtrykket.
 * Det er ikke pynt: ringens størrelse forteller løperen hvor stort området
 * rundt posten er, og en ring i feil størrelse gir feil inntrykk av hvor
 * nøyaktig posten er plassert.
 */
export function ringSvg(opts: {
  kind: Control['kind']
  label: string
  /** Retningen nummeret står i, se postnummer.ts. */
  labelVinkel: number
  /**
   * Nummeret flyttet for hånd: midten av det, fra postens senter, i normens
   * millimeter med y oppover. Går foran `labelVinkel`.
   */
  labelPlass?: { x: number; y: number }
  /**
   * Hvilken vei symbolet står på skjermen, i grader mot klokka fra høyre.
   * Brukes bare av kryssingspunkt og kartutdeling, se `Control.orientation`.
   */
  retning?: number
  /** Trekanter til på en start løypa går ut fra flere ganger, se `starttrekanter`. */
  flereRetninger?: number[]
  color: string
  selected: boolean
  draggable: boolean
  /**
   * Ingenting mer å gjøre med denne posten: ringen fylles og får hake.
   *
   * To trinn er der — prøveløpt, som er den siste sjekken, og hentet inn, som
   * er posten ute av skogen igjen. Fargen skiller dem: grønt mot grått.
   */
  ferdig: boolean
  /**
   * Posten er tildelt deg på et trinn som gjenstår, se lib/tildeling.ts.
   *
   * Markeres med en stiplet ring utenpå symbolet, i samme farge som resten.
   * Fargene er alt i bruk til å vise framdriften, og en egen farge for «din»
   * ville tatt fra dem betydning — mens en stiplet ring er en egen kanal som
   * ikke kolliderer med noe.
   */
  min?: boolean
  /**
   * Posten er huket av til en felles handling — fordeling eller statussetting.
   *
   * Markeres med en fylt skive bak symbolet og en ring rundt, i en farge stigen
   * ikke bruker, se `VALGT_FARGE`. Skiva ligger bak: postringens egen farge og
   * størrelse er det normen sier, og de skal stå urørt.
   */
  valgt?: boolean
  /** Klipp i postringen, se `Control.ringklipp`. */
  ringklipp?: { fra: number; til: number }[]
  /**
   * Posten starter en ny kartdel ved et kartbytte på post: tegnes med en
   * innskrevet starttrekant inni postringen (ISOM 2017 / ISSprOM 713).
   */
  kartbytteStart?: boolean
  /**
   * Start- og stopp-post i en intervalløype: retningene trekanten i ringen
   * har på skjermen, én for hvert drag som begynner her.
   */
  dragretninger?: number[]
  /**
   * Skjuler selve symbolet (brukes for `map-issue` når kartutdelinga ligger
   * midt på strekket eller ved starttrekanten), men beholder klikkflaten.
   */
  skjulSymbol?: boolean
  /**
   * Målet har starten oppå seg (se `startPåMål`): trekanten innskrevet i den
   * ytre ringen, som peker i `retning`, og ingen indre ring.
   */
  startInni?: boolean
  /**
   * Klippene i målets to ringer når starten står ved siden av og går inn i
   * dem, se `målringklipp`.
   */
  målklipp?: { ytre: Ringklipp[]; indre: Ringklipp[] }
  /** Kartnormen symbolets form og mål hentes fra. Uten den brukes ISOM. */
  norm?: Normmål
  /** Nummerets størrelse i forhold til normens, se `KODEANDEL`. 1 når utelatt. */
  nummerskala?: number
  /**
   * Nummeret til den valgte posten kan gripes og dras rett i kartet. Da
   * fanger tallet trykk, se `nummerhåndtak` i MapView.
   */
  nummerGrep?: boolean
  /**
   * Hvitt omriss rundt nummeret, i normens millimeter, slik det skrives ut
   * (`Paatrykk.nummeromriss`). Uten det får tallet en svak hvit kant, bare så
   * det er å lese på skjermen.
   */
  nummeromriss?: number
  px: number
}): string {
  const {
    kind,
    label,
    labelVinkel,
    labelPlass,
    retning,
    flereRetninger = [],
    color,
    selected,
    draggable,
    ferdig,
    min,
    valgt,
    ringklipp,
    kartbytteStart,
    dragretninger = [],
    skjulSymbol,
    startInni,
    målklipp,
    norm = ISOM,
    nummerskala = 1,
    nummerGrep = false,
    nummeromriss = 0,
    px,
  } = opts

  // Tegnes i et rutenett på 100 enheter, og skaleres til px av SVG-en selv.
  const c = 50
  const ytre = radiusNormMm(kind, norm) * 2 + norm.strek * 2
  const enhet = 100 / ytre // enheter per millimeter
  const valgtFaktor = selected ? 1.8 : 1
  const strek = norm.strek * enhet * valgtFaktor

  const trekant = (r: number, vinkelGrader: number) => {
    const punkter = [0, 120, 240]
      .map((a) => {
        const rad = ((a - vinkelGrader) * Math.PI) / 180
        return `${(c + r * Math.cos(rad)).toFixed(2)},${(c + r * Math.sin(rad)).toFixed(2)}`
      })
      .join(' ')
    return `<polygon points="${punkter}" fill="none" stroke="${color}" stroke-width="${strek}" stroke-linejoin="round"/>`
  }

  let form: string
  const eget = EGET_SYMBOL[kind]
  if (skjulSymbol) {
    form =
      selected || draggable
        ? `<circle cx="${c}" cy="${c}" r="14" fill="${color}" fill-opacity="0.25" stroke="${color}" stroke-width="${strek * 0.8}" stroke-dasharray="${strek * 1.5} ${strek * 1.2}"/>`
        : ''
  } else if (eget) {
    // Samme form som spesialsymbolene i kartlaget, i rutenettets enheter: y
    // nedover i SVG, men oppover i formen.
    const geo = symbolgeometri(
      { art: eget, punkter: [{ x: 0, y: 0 }], vinkel: retning ?? 0 },
      (mm) => mm * enhet * norm.symbolskala,
      norm,
    )
    form = geo.linjer
      .map(
        (l) =>
          `<polyline points="${l.punkter.map((p) => `${(c + p.x).toFixed(2)},${(c - p.y).toFixed(2)}`).join(' ')}" fill="none" stroke="${color}" stroke-width="${l.bredde * enhet * valgtFaktor}" stroke-linecap="round" stroke-linejoin="round"/>`,
      )
      .join('')
  } else if (kind === 'start' || kind === 'map-exchange') {
    const r = (norm.start / Math.sqrt(3)) * enhet
    form = [retning ?? 90, ...flereRetninger].map((v) => trekant(r, v)).join('')
  } else if (kind === 'finish') {
    const ring = (rMm: number, klipp: Ringklipp[] | undefined) => {
      const r = rMm * enhet
      const buer = ringbuer(klipp ?? [])
      if (!buer) {
        return `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${color}" stroke-width="${strek}"/>`
      }
      return buer
        .map(([a, b]) => {
          const p = (v: number) =>
            `${(c + r * Math.cos((v * Math.PI) / 180)).toFixed(2)} ${(c - r * Math.sin((v * Math.PI) / 180)).toFixed(2)}`
          return `<path d="M${p(a)} A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 0 ${p(b)}" fill="none" stroke="${color}" stroke-width="${strek}"/>`
        })
        .join('')
    }
    // Med starten oppå: trekanten innskrevet i den ytre ringen, uten den
    // indre. Står starten ved siden av, klippes ringene rundt den
    // (startmaal.ts).
    form = startInni
      ? ring(norm.målYtre / 2, undefined) + trekant((norm.målYtre / 2) * enhet, retning ?? 90)
      : ring(norm.målYtre / 2, målklipp?.ytre) + ring(norm.målIndre / 2, målklipp?.indre)
  } else {
    const r = (norm.postring / 2) * enhet
    const buer = ringbuer(ringklipp ?? [])
    form = buer
      ? (ferdig
          ? `<circle cx="${c}" cy="${c}" r="${r}" fill="${color}" fill-opacity="0.18" stroke="none"/>`
          : '') +
        buer
          .map(([a, b]) => {
            const p = (v: number) =>
              `${(c + r * Math.cos((v * Math.PI) / 180)).toFixed(2)} ${(c - r * Math.sin((v * Math.PI) / 180)).toFixed(2)}`
            // Mot klokka på skjermen, som i kartet: y peker nedover i SVG.
            return `<path d="M${p(a)} A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 0 ${p(b)}" fill="none" stroke="${color}" stroke-width="${strek}"/>`
          })
          .join('')
      : `<circle cx="${c}" cy="${c}" r="${r}" fill="${ferdig ? color : 'none'}" fill-opacity="${ferdig ? 0.18 : 0}" stroke="${color}" stroke-width="${strek}"/>`
    if (kartbytteStart) {
      form += trekant(Math.max(4, r - strek * 0.6), retning ?? 90)
    }
    form += dragretninger.map((v) => trekant(Math.max(4, r - strek * 0.6), v)).join('')
  }

  // Postnummeret settes utenfor ringen, som på et løypekart — i den retningen
  // som er ledig, se postnummer.ts. Vinkelen er regnet i kartets koordinater,
  // der y peker oppover; SVG regner den nedover.
  // Normen oppgir sifrenes høyde, ikke skriftstørrelsen, se postnummer.ts.
  const skrift = nummerSkrift(norm.nummer) * nummerskala
  const tallStr = skrift * enhet
  const vinkel = (labelVinkel * Math.PI) / 180
  const avstand =
    nummerAvstand(
      radiusNormMm(kind, norm),
      nummerBoks(label, skrift),
      labelVinkel,
      nummerLuft(skrift) + norm.strek / 2,
    ) * enhet
  const tallX = labelPlass ? c + labelPlass.x * enhet : c + avstand * Math.cos(vinkel)
  const tallY = labelPlass ? c - labelPlass.y * enhet : c - avstand * Math.sin(vinkel)
  // Tallet skal ikke fange trykk: det står utenfor ringen og ville ellers
  // gjort posten vanskelig å treffe fra den siden tallet ligger. Unntaket er
  // når det kan dras rett fra kartet: da er det tallet man tar tak i.
  const tekst = label
    ? `<text${nummerGrep ? ' class="postnummer-grep"' : ''} x="${tallX.toFixed(2)}" y="${tallY.toFixed(2)}"
         text-anchor="middle" dominant-baseline="central" font-size="${tallStr}" font-weight="400"
         text-rendering="geometricPrecision"
         fill="${color}" stroke="#fff" stroke-width="${nummeromriss > 0 ? 2 * nummeromriss * enhet : tallStr * 0.28}"
         stroke-opacity="${nummeromriss > 0 ? 1 : NUMMER_KANT_TETTHET}" stroke-linejoin="round" paint-order="stroke"
         pointer-events="${nummerGrep ? 'all' : 'none'}" font-family="system-ui, sans-serif">${escapeXml(label)}</text>`
    : ''

  const hake = ferdig
    ? `<path d="M${c - 13} ${c} l9 9 L${c + 15} ${c - 12}" fill="none" stroke="${color}"
         stroke-width="${strek * 1.6}" stroke-linecap="round" stroke-linejoin="round"/>`
    : ''

  // Flyttes posten, fylles ringen svakt. Med finger skjer flyttingen i
  // håndtaket ved siden av — fingeren skal ikke ligge oppå det punktet den er
  // i ferd med å plassere. Med mus dras ringen selv, og da vises et trådkors
  // på midten (`.postring.drar-post` i stilarket), mens ringen tones ned så
  // terrenget under synes. Korset har et hull på midten, så det ikke dekker
  // punktet man sikter på, og armene når ut over ringen, så de kan legges
  // langs en sti eller et gjerde. Målene er i skjermpiksler, regnet om til
  // rutenettet.
  const grep = draggable
    ? `<circle class="post-grep" cx="${c}" cy="${c}" r="48" fill="${color}" opacity="0.14"/>`
    : ''
  const perPx = 100 / Math.max(px, 1)
  const hull = 5 * perPx
  const arm = Math.max(80, hull + 24 * perPx)
  const korsbiter = [
    [c - arm, c, c - hull, c],
    [c + hull, c, c + arm, c],
    [c, c - arm, c, c - hull],
    [c, c + hull, c, c + arm],
  ]
    .map(([x1, y1, x2, y2]) => `M${x1!.toFixed(2)} ${y1!.toFixed(2)}L${x2!.toFixed(2)} ${y2!.toFixed(2)}`)
    .join('')
  const sikte = draggable
    ? `<g class="post-sikte" fill="none" pointer-events="none">` +
      `<path d="${korsbiter}" stroke="#fff" stroke-width="3.5" vector-effect="non-scaling-stroke" stroke-linecap="round"/>` +
      `<path d="${korsbiter}" stroke="${color}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>` +
      `</g>`
    : ''

  // Treffområdet er ringen selv, med litt margin. Symbolet tegnes med tynne
  // streker, og uten en egen flate her måtte man treffe selve streken.
  const treff = `<circle cx="${c}" cy="${c}" r="48" fill="transparent" pointer-events="all"/>`

  // Din post: en stiplet ring utenpå symbolet. Den ligger utenfor postringen,
  // ikke oppå den, slik at ringens egen størrelse fortsatt er den normen
  // oppgir — det er den som forteller løperen hvor stort området rundt posten
  // er, og en ring som ser større ut sier noe usant om nøyaktigheten.
  const minRing = min
    ? `<circle cx="${c}" cy="${c}" r="46" fill="none" stroke="${color}"
         stroke-width="${strek * 0.9}" stroke-dasharray="${strek * 2.4} ${strek * 2}"
         stroke-linecap="round" opacity="0.85"/>`
    : ''

  // Huket av: en fylt skive bak symbolet, med en ring rundt. Skiva alene ville
  // forsvunnet mot de gule flatene et orienteringskart er fullt av, og ringen
  // alene ville vært nok en ring blant ringene.
  const valgtMerke = valgt
    ? `<circle cx="${c}" cy="${c}" r="46" fill="${VALGT_FARGE}" opacity="0.3"/>` +
      `<circle cx="${c}" cy="${c}" r="46" fill="none" stroke="${VALGT_FARGE}"
         stroke-width="${strek * 1.3}" opacity="0.95"/>`
    : ''

  return `<svg width="${px}" height="${px}" viewBox="0 0 100 100"
    style="overflow:visible;display:block;pointer-events:none;cursor:pointer">
    ${valgtMerke}${grep}${treff}${minRing}${form}${hake}${tekst}${sikte}</svg>`
}

/**
 * Buene av ringen som står igjen når klippene er tatt ut, som par av grader.
 * `null` når det ikke er noe klipt, og ringen kan tegnes hel.
 */
export function ringbuer(
  klipp: { fra: number; til: number }[],
): [number, number][] | null {
  const gyldige = klipp
    .filter((k) => k.til > k.fra)
    .map((k) => {
      const fra = ((k.fra % 360) + 360) % 360
      return { fra, til: fra + Math.min(360, k.til - k.fra) }
    })
    .sort((a, b) => a.fra - b.fra)
  if (gyldige.length === 0) return null

  const ut: [number, number][] = []
  // Fra slutten av hvert klipp til starten av det neste, rundt hele ringen.
  gyldige.forEach((k, i) => {
    const neste = gyldige[(i + 1) % gyldige.length]!
    const til = i + 1 < gyldige.length ? neste.fra : neste.fra + 360
    if (til - k.til > 0.5) ut.push([k.til, til])
  })
  return ut
}

/**
 * Teksten gjort trygg å sette inn i SVG-en.
 *
 * Etiketten er postkoden, og den kan være rettet i felt av hvem som helst i
 * laget — eller stå i en løypefil noen har sendt. Symbolet settes inn som HTML,
 * så en kode med `<` i seg ville ellers blitt lest som markup.
 */
function escapeXml(tekst: string): string {
  return tekst
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
