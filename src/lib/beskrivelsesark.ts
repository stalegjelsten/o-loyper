import {
  effektivNummereringsstil,
  erPoengløype,
  poengForPost,
  poengsum,
  stilBrukerSekvens,
} from './etikett'
import { symbolSvg } from './iofSymbols'
import {
  alleVarianterVisning,
  GREINFARGER,
  harGafling,
  løypestruktur,
  variantLøype,
  type Strukturledd,
} from './gafling'
import { dragILøypa, dragtekst } from './drag'
import { delvisning, dragnavn, parIVisningen } from './loypedeler'
import { klypevisning } from './klypeo'
import { beskrivPost, merkeradEtter, postrad, type Spesialrad } from './merking'
import type { Beskrivelsesmodus, Control, Course, DescriptionBox, EventData, KartbyttePåPost, Delvalg } from './types'

/**
 * Postbeskrivelsen som ark: rutenettet løperen har på kartet, med én rad per
 * post og kolonnene A–H fra IOF-standarden — eventuelt med norsk tekst alene
 * eller ved siden av symbolene, undertittelrad og egne tekstlinjer.
 *
 * Tegnes som SVG i et rutenett der hver rute er 100 enheter, så arket kan
 * legges på kartet eller skrives ut som løse postbeskrivelser i nøyaktig den
 * rutestørrelsen (i millimeter) løypeleggeren velger.
 */
export interface Beskrivelsesark {
  /** Hele `<svg>`-elementet, uten bredde og høyde. */
  svg: string
  /**
   * Bredden i ruter. Åtte for symboler (A–H), tolv for ren tekst, sytten for
   * symboler + tekst; brytes arket i flere spalter, med 0,5 rute mellomrom.
   */
  kolonner: number
  /** Høyden i ruter: den høyeste spalta. */
  rader: number
}

const RUTE = 100
/** Kilometer med én desimal og desimalkomma, som i `$(CourseLength)`. */
const km = (m: number) => (m / 1000).toFixed(1).replace('.', ',')

/**
 * Oversikten over alle gaflingene: postene i den rekkefølgen løypestrukturen
 * har dem, greinene etter hverandre med en linje foran hver («Grein A»,
 * «Sløyfe B», og «Alle variantene» der de møtes), og numrene hver post har i variantene — de samme som står ved
 * ringen på kartet. Radene bygges som for en vanlig løype med postene på
 * rekke, så mål, merking og beskrivelser tegnes av den samme koden.
 */
function gaflingsoversikt(event: EventData, løype: Course) {
  const visning = alleVarianterVisning(event, løype)
  const ider: string[] = []
  const kartbytter: KartbyttePåPost[] = []
  const perLedd = new Map((løype.ledd ?? []).map((l) => [l.id, l]))
  const greinFør = new Map<number, { tekst: string; farge?: string }[]>()
  const sistIGrein = new Set<number>()
  const linje = (tekst: string, farge?: string) => {
    const ny = { tekst, ...(farge ? { farge } : {}) }
    const l = greinFør.get(ider.length)
    if (l) l.push(ny)
    else greinFør.set(ider.length, [ny])
  }
  const gå = (ledd: Strukturledd[]) => {
    ledd.forEach((l, plass) => {
      if (l.slag === 'post') {
        // Kartbyttene deler løypa ulikt i variantene, men et nytt drag er bare en rad.
        const drag = perLedd.get(l.leddId)?.drag
        if (drag) kartbytter.push({ plass: ider.length, drag })
        ider.push(l.postId)
        return
      }
      // Streken over den første greina skiller den fra posten gaflingen går fra.
      if (ider.length > 0) sistIGrein.add(ider.length - 1)
      for (const [gi, g] of l.greiner.entries()) {
        const navn = `${l.type === 'sløyfe' ? 'Sløyfe' : 'Grein'} ${g.bokstav}`
        // Fargen greina har på kartet, se `greinfarger`.
        const farge = GREINFARGER[gi % GREINFARGER.length]!.hex
        if (g.innhold.length === 0) {
          linje(`${navn}: ingen poster`, farge)
          continue
        }
        linje(navn, farge)
        gå(g.innhold)
        sistIGrein.add(ider.length - 1)
      }
      // Der greinene møtes, og løypa går videre for alle.
      if (plass < ledd.length - 1) linje('Alle variantene')
    })
  }
  gå(løypestruktur(løype))
  const flat: Course = {
    ...løype,
    controlIds: ider,
    førsteLedd: undefined,
    ledd: undefined,
    kartbytter,
  }
  return { løype: flat, numre: visning.sekvens, lengde: visning.lengdeSpenn, greinFør, sistIGrein }
}
const KOLONNER: DescriptionBox[] = ['C', 'D', 'E', 'F', 'G', 'H']
/** Mellomrommet mellom to spalter, i ruter. */
const SPALTEROM = 0.5

/** Bredden på én spalte i ruter, etter visningsmodus. */
const SPALTEBREDDE: Record<Beskrivelsesmodus, number> = {
  symboler: 8,
  tekst: 12,
  begge: 17,
}

/** Én rad i arket, tegnet med øvre kant i y = 0, og om streken under den er tykk. */
interface Rad {
  deler: string[]
  tykkUnder: boolean
}

/**
 * Arket for én løype, eller for alle postene når ingen løype er valgt.
 *
 * Med flere `spalter` deles radene jevnt på spalter ved siden av hverandre,
 * slik Purple Pen bryter en lang postbeskrivelse for å få den inn i et hjørne
 * av kartet eller på et A4-ark. Hodet står bare i den første.
 */
export function beskrivelsesark(
  event: EventData,
  løypeInn: Course | null,
  spalter = 1,
  valg?: { modus?: Beskrivelsesmodus; del?: Delvalg | null; variant?: string | null },
): Beskrivelsesark {
  // En gaflet løype uten valgt variant: oversikten over alle gaflingene.
  const oversikt = løypeInn && !valg?.variant && harGafling(løypeInn) ? gaflingsoversikt(event, løypeInn) : null
  const løype = oversikt
    ? oversikt.løype
    : løypeInn && valg?.variant && harGafling(løypeInn)
      ? variantLøype(event, løypeInn, valg.variant)
      : løypeInn
  const modus: Beskrivelsesmodus =
    valg?.modus ?? løype?.beskrivelsesmodus ?? event.beskrivelsesmodus ?? 'symboler'
  const spalteRuter = SPALTEBREDDE[modus]
  const bredde = spalteRuter * RUTE

  const visning = løype ? delvisning(event, løype, valg?.del) : null
  const delInfo = visning?.delInfo ?? null
  // Noen av dragene i en intervalløype, som på den ene siden av et tosidig ark.
  const dragvalg = visning?.dragvalg ?? null
  const poster: Control[] = visning
    ? visning.poster
    : [...event.controls]
        .filter((c) => c.kind === 'normal')
        .sort((a, b) =>
          (a.code ?? '').localeCompare(b.code ?? '', 'nb', { numeric: true }),
        )
  // Klype-O: ekstraposten står i raden under posten med klyper, uten nummer,
  // som på kartet.
  const klyper = visning
    ? klypevisning(
        løype,
        event.controls,
        oversikt
          ? alleVarianterVisning(event, løypeInn!).strekkPar
          : parIVisningen(poster, visning.hopp).map(([fra, til]) => ({ fromId: fra.id, toId: til.id })),
      )
    : null
  const kartbyttePerPlass = new Map((løype?.kartbytter ?? []).map((k) => [k.plass, k]))
  // Dragene er ikke like lange i alle greinene, så oversikten viser ingen lengde.
  const drag = løype && !oversikt ? dragILøypa(event, løype) : []
  const startnavnFor = (løypeIndeks: number) => {
    const drag = dragvalg?.find((d) => d.fraIndeks === løypeIndeks) ?? (delInfo?.drag ? delInfo : null)
    return drag ? `Start på drag ${drag.del + 1}` : `Kartbytte (start del ${(delInfo?.del ?? 0) + 1})`
  }

  const tekst = (
    x: number,
    t: string,
    størrelse = 52,
    fet = true,
    anker: 'middle' | 'start' = 'middle',
    kursiv = false,
    farge?: string,
  ) =>
    `<text x="${x}" y="${RUTE / 2}" text-anchor="${anker}" dominant-baseline="central" font-size="${størrelse}" font-weight="${fet ? 700 : 400}"${kursiv ? ' font-style="italic"' : ''}${farge ? ` fill="${farge}"` : ''} font-family="Arial, Helvetica, sans-serif">${xml(t)}</text>`
  const loddrett = (x: number, tykk = false) =>
    `<line x1="${x}" y1="0" x2="${x}" y2="${RUTE}" stroke="#000" stroke-width="${tykk ? 5 : 1.5}"/>`

  const maksTittel = Math.round(spalteRuter * 3.25)
  const rader: Rad[] = []

  // --- Hodet: arrangementet, eventuell undertittel/klasser, så løype + lengde + stigning ---
  const undertittel = løype?.undertittel?.trim() || løype?.klasser?.join(', ') || ''
  rader.push({
    deler: [tekst(bredde / 2, kort(event.title, maksTittel), 46)],
    tykkUnder: !undertittel,
  })
  if (undertittel) {
    rader.push({
      deler: [tekst(bredde / 2, kort(undertittel, maksTittel + 6), 38, false)],
      tykkUnder: true,
    })
  }
  const erPoeng = erPoengløype(løype)
  const stil = effektivNummereringsstil(løype)
  const visSekvens = stilBrukerSekvens(stil)
  const sumPoeng = erPoeng ? poengsum(løype, new Map(event.controls.map((c) => [c.id, c]))) : 0
  const poengKol = erPoeng ? (løype?.poengkolonne ?? (visSekvens ? 'H' : 'A')) : undefined
  // Navnet er løypas eget, uten variantkoden: på postbeskrivelsen skal ingen
  // kunne lese hvem som har samme gafling. Koden settes der man vil ha den,
  // med $(Variation) i en tekst på arket.
  const navn = løype ? (event.courses.find((c) => c.id === løype.id)?.name ?? løype.name) : ''
  const løypeTittel =
    løype && delInfo && visning && visning.antallDeler > 1
      ? `${navn} (${delInfo.del + 1}/${visning.antallDeler})`
      : dragvalg
        ? `${navn} (${dragnavn(dragvalg.map((d) => d.del)).replace('Drag ', '')}/${dragvalg[0]!.antall})`
        : navn
  const visLengdeM = dragvalg
    ? dragvalg.reduce((sum, d) => sum + d.lengdeM, 0)
    : delInfo && visning && visning.antallDeler > 1
      ? delInfo.lengdeM
      : (løype?.lengthM ?? 0)
  const midtMeta = erPoeng
    ? sumPoeng > 0
      ? `${sumPoeng} p`
      : `${poster.filter((c) => c.kind === 'normal').length} poster`
    : oversikt && oversikt.lengde.maksM - oversikt.lengde.minM >= 50
      ? `${km(oversikt.lengde.minM)}–${km(oversikt.lengde.maksM)} km`
      : `${km(visLengdeM)} km`
  rader.push({
    deler: løype
      ? [
          tekst((3 / 16) * bredde, kort(løypeTittel, Math.round(spalteRuter * 1.4)), 46),
          tekst((9 / 16) * bredde, midtMeta, midtMeta.length > 8 ? 34 : 46),
          tekst((7 / 8) * bredde, løype.climbM ? `${løype.climbM} m` : '', 46),
          loddrett((3 / 8) * bredde, true),
          loddrett((6 / 8) * bredde, true),
        ]
      : [tekst(bredde / 2, 'Alle poster', 46)],
    tykkUnder: true,
  })

  const tekstlinjer = løype?.tekstlinjer ?? []
  const leggTilTekstlinje = (t: string, tykkUnder = false, farge?: string) => {
    rader.push({
      deler: [tekst(bredde / 2, kort(t, Math.round(spalteRuter * 4)), 38, true, 'middle', true, farge)],
      tykkUnder,
    })
  }

  for (const l of tekstlinjer) {
    if (l.plass === 'topp') leggTilTekstlinje(l.tekst, true)
  }

  // --- Én rad per post ---
  const leggTilHelrad = (spesial: Spesialrad, tykkUnder: boolean) => {
    if (modus === 'tekst') {
      rader.push({
        deler: [tekst(bredde / 2, kort(spesialTekst(spesial), 42), 36, true)],
        tykkUnder,
      })
    } else if (modus === 'begge') {
      rader.push({
        deler: [
          helrad(spesial),
          loddrett(8 * RUTE, true),
          tekst(8 * RUTE + 24, kort(spesialTekst(spesial), 34), 34, false, 'start'),
        ],
        tykkUnder,
      })
    } else {
      rader.push({ deler: [helrad(spesial)], tykkUnder })
    }
  }

  const klyperad = (post: Control): string[] => {
    const deler: string[] = []
    deler.push(tekst((modus === 'tekst' ? 1.75 : 1.5) * RUTE, post.code ?? '', 46, false))
    if (modus !== 'tekst') {
      KOLONNER.forEach((box, k) => {
        const x = (k + 2) * RUTE
        const entry = post.descriptions.find((d) => d.box === box)
        const symbol = entry?.ref ? symbolSvg(box, entry.ref) : null
        if (symbol) deler.push(`<g transform="translate(${x} 0)" color="#000">${symbol}</g>`)
        else if (entry?.text) deler.push(tekst(x + RUTE / 2, kort(entry.text, 5), 30, false))
      })
      for (let k = 1; k < 8; k++) deler.push(loddrett(k * RUTE, k === 3 || k === 6))
    } else deler.push(loddrett(RUTE, false), loddrett(2.5 * RUTE, true))
    if (modus !== 'symboler') {
      const fra = modus === 'tekst' ? 2.5 : 8
      if (modus === 'begge') deler.push(loddrett(8 * RUTE, true))
      const beskrivelse = `Med klype: ${beskrivPost(event, post)}`.replace(/: $/, '')
      deler.push(tekst(fra * RUTE + 24, kort(beskrivelse, modus === 'tekst' ? 38 : 34), 34, false, 'start'))
    }
    return deler
  }

  poster.forEach((post, i) => {
    // Kartutdeling før start har ikke en egen rad i postbeskrivelsen.
    if (post.kind === 'map-issue') return

    const løypeIndeks = visning?.plasser[i] ?? i
    const nr = visning?.numre[i] ?? 0
    // Det siste før et drag som ikke er med på dette arket.
    const sistFørHopp = Boolean(visning?.hopp.has(i + 1))
    const slutter = i === poster.length - 1 || sistFørHopp
    for (const l of oversikt?.greinFør.get(i) ?? []) leggTilTekstlinje(l.tekst, false, l.farge)
    const erKartbytteStart = i === 0 ? Boolean(visning?.kartbytteStartId) : Boolean(visning?.hopp.has(i))
    const startnavn = erKartbytteStart ? startnavnFor(løypeIndeks) : ''
    const erSeparatBytteStart = i === 0 && post.kind === 'map-exchange'

    for (const l of tekstlinjer) {
      if (l.plass === 'før-post' && l.postId === post.id) leggTilTekstlinje(l.tekst)
    }

    const deler: string[] = []
    // Mål, kryssingspunkt og kartbytte (ved slutten av en del / i hel løype) har hel rad.
    const hel = løype && !erSeparatBytteStart ? postrad(event, løype, løypeIndeks) : null
    if (hel || post.kind === 'finish') {
      const spesial: Spesialrad = hel ?? { ref: '16.3' }
      if (modus === 'tekst') {
        deler.push(tekst(bredde / 2, kort(spesialTekst(spesial), 42), 36, true))
      } else if (modus === 'begge') {
        deler.push(helrad(spesial), loddrett(8 * RUTE, true))
        deler.push(tekst(8 * RUTE + 24, kort(spesialTekst(spesial), 34), 34, false, 'start'))
      } else {
        deler.push(helrad(spesial))
      }
    } else {
      if (post.kind === 'start' || erSeparatBytteStart) {
        deler.push(
          `<polygon points="${RUTE / 2},20 ${RUTE - 20},78 20,78" fill="none" stroke="#000" stroke-width="5"/>`,
        )
      } else if (erKartbytteStart) {
        // Kartbytte-start på post (Del 2+): trekant inni sirkel i kolonne A.
        deler.push(
          `<circle cx="${RUTE / 2}" cy="${RUTE / 2}" r="34" fill="none" stroke="#000" stroke-width="4.5"/>` +
            `<polygon points="${RUTE / 2},22 ${RUTE - 24},70 24,70" fill="none" stroke="#000" stroke-width="4"/>`,
        )
        if (post.code) {
          deler.push(tekst(modus === 'tekst' ? 1.75 * RUTE : 1.5 * RUTE, post.code, 46, false))
        }
      } else if (post.kind === 'normal') {
        const p = erPoeng ? poengForPost(løype, post.id) : undefined
        const kolA =
          poengKol === 'A'
            ? p !== undefined
              ? String(p)
              : ''
            : løype && visSekvens
              ? oversikt
                ? (oversikt.numre.get(post.id) ?? []).join('/')
                : String(nr)
              : ''
        const kolB = poengKol === 'B' && p !== undefined ? String(p) : (post.code ?? '')
        // «5/8/11» for en post variantene har på ulike nummer: som på kartet.
        if (kolA) deler.push(tekst(RUTE / 2, kolA, kolA.length > 2 ? Math.max(20, Math.round(150 / kolA.length)) : 52))
        if (modus === 'tekst') {
          deler.push(tekst(1.75 * RUTE, kolB, 46, false))
        } else {
          deler.push(tekst(1.5 * RUTE, kolB, 46, false))
        }
      }

      if (modus === 'symboler' || modus === 'begge') {
        const p = erPoeng && post.kind === 'normal' ? poengForPost(løype, post.id) : undefined
        KOLONNER.forEach((box, k) => {
          const x = (k + 2) * RUTE
          if (box === 'H' && poengKol === 'H' && p !== undefined) {
            deler.push(tekst(x + RUTE / 2, String(p), 42, true))
            return
          }
          const entry = post.descriptions.find((d) => d.box === box)
          if (!entry) return
          const symbol = entry.ref ? symbolSvg(box, entry.ref) : null
          if (symbol) {
            deler.push(`<g transform="translate(${x} 0)" color="#000">${symbol}</g>`)
          } else if (entry.text) {
            deler.push(tekst(x + RUTE / 2, kort(entry.text, 5), 30, false))
          }
        })
        for (let k = 1; k < 8; k++) deler.push(loddrett(k * RUTE, k === 3 || k === 6))
      }

      if (modus === 'tekst') {
        deler.push(loddrett(RUTE, false), loddrett(2.5 * RUTE, true))
        const p = erPoeng && post.kind === 'normal' ? poengForPost(løype, post.id) : undefined
        const grunnBeskrivelse =
          post.kind === 'start' || erSeparatBytteStart
            ? 'Start'
            : erKartbytteStart
              ? startnavn
              : beskrivPost(event, post)
        const beskrivelse =
          p !== undefined && poengKol === 'H'
            ? `${grunnBeskrivelse} (${p} p)`
            : grunnBeskrivelse
        if (beskrivelse) {
          deler.push(tekst(2.5 * RUTE + 24, kort(beskrivelse, 38), 34, false, 'start'))
        }
      } else if (modus === 'begge') {
        deler.push(loddrett(8 * RUTE, true))
        const p = erPoeng && post.kind === 'normal' ? poengForPost(løype, post.id) : undefined
        const grunnBeskrivelse =
          post.kind === 'start' || erSeparatBytteStart
            ? 'Start'
            : erKartbytteStart
              ? startnavn
              : beskrivPost(event, post)
        const beskrivelse =
          p !== undefined && poengKol === 'H'
            ? `${grunnBeskrivelse} (${p} p)`
            : grunnBeskrivelse
        if (beskrivelse) {
          deler.push(tekst(8 * RUTE + 24, kort(beskrivelse, 34), 34, false, 'start'))
        }
      }
    }

    // Hver tredje strek er tykk, så øyet finner raden igjen i fart.
    // I oversikten skiller de tykke strekene greinene fra hverandre.
    const tykkUnder = oversikt
      ? oversikt.sistIGrein.has(i) || i === poster.length - 1
      : (i + 1) % 3 === 0 || i === poster.length - 1
    // Kartbytte lagt på denne vanlige posten (i hel løype eller på siste post i Del 1).
    // Et nytt drag på samme kart kan stå uten rad, eller med lengden på draget.
    // Går løypa ikke videre på dette arket, er det ikke noe nytt drag her.
    const bytte = !erKartbytteStart && !(dragvalg && slutter) ? kartbyttePerPlass.get(løypeIndeks) : undefined
    const byttePåDenne = bytte?.drag === 'ingen' ? undefined : bytte
    // Er løypa merket videre fra posten (innenfor denne delen), står det i en rad under.
    const merket =
      løype && !slutter ? merkeradEtter(event, løype, løypeIndeks) : null
    // Ekstraposten gjelder bare der løypa går videre fra posten i denne visningen.
    const klype =
      klyper && !slutter ? løype?.klyper?.find((k) => k.post === post.id) : undefined
    const ekstra = klype && klyper!.poster.find((c) => c.id === klype.ekstra)
    rader.push({ deler, tykkUnder: tykkUnder && !merket && !byttePåDenne && !ekstra })
    if (byttePåDenne) {
      const tykk = tykkUnder && !merket && !ekstra
      if (byttePåDenne.drag === 'tekst') leggTilTekstlinje(dragtekst(drag, løypeIndeks), tykk)
      else {
        leggTilHelrad(
          { ref: '15.6', vending: Boolean(byttePåDenne.vending), ...(byttePåDenne.drag ? { drag: true } : {}) },
          tykk,
        )
      }
    }
    if (merket) {
      leggTilHelrad(merket, tykkUnder && !ekstra)
    }
    if (ekstra) {
      rader.push({ deler: klyperad(ekstra), tykkUnder })
    }

    for (const l of tekstlinjer) {
      if (l.plass === 'etter-post' && l.postId === post.id) leggTilTekstlinje(l.tekst)
    }
  })

  for (const l of tekstlinjer) {
    if (l.plass === 'bunn') leggTilTekstlinje(l.tekst)
  }

  // --- Radene fordelt på spalter ---
  const antall = Math.max(1, Math.floor(spalter))
  const perSpalte = Math.ceil(rader.length / antall)
  const ut: string[] = []
  let høyest = 0
  for (let k = 0; k * perSpalte < rader.length; k++) {
    const mine = rader.slice(k * perSpalte, (k + 1) * perSpalte)
    const høyde = mine.length * RUTE
    høyest = Math.max(høyest, høyde)
    ut.push(
      `<g transform="translate(${k * (spalteRuter + SPALTEROM) * RUTE} 0)">`,
      `<rect x="0" y="0" width="${bredde}" height="${høyde}" fill="#fff" stroke="#000" stroke-width="6"/>`,
    )
    mine.forEach((rad, i) => {
      ut.push(`<g transform="translate(0 ${i * RUTE})">`, ...rad.deler)
      if (i < mine.length - 1) {
        ut.push(
          `<line x1="0" y1="${RUTE}" x2="${bredde}" y2="${RUTE}" stroke="#000" stroke-width="${rad.tykkUnder ? 5 : 1.5}"/>`,
        )
      }
      ut.push('</g>')
    })
    ut.push('</g>')
  }

  const brukt = Math.ceil(rader.length / perSpalte)
  const kolonner = brukt * spalteRuter + (brukt - 1) * SPALTEROM
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${kolonner * RUTE + 8} ${høyest + 8}" preserveAspectRatio="none">` +
    ut.join('') +
    '</svg>'
  return { svg, kolonner, rader: høyest / RUTE }
}

/** Norsk klartekst for en spesialrad (merking, kryssingspunkt, kartbytte, mål). */
function spesialTekst(rad: Spesialrad): string {
  const m = rad.meter ? ` ${rad.meter} m` : ''
  switch (rad.ref) {
    case '15.1':
      return `Merket løype${m} ut fra posten`
    case '15.2':
      return `Merket løype${m} til neste post`
    case '15.3':
      return 'Obligatorisk kryssingspunkt'
    case '15.5':
      return `Merket løype${m} til kartbytte`
    case '15.6':
      return rad.drag ? 'Nytt drag (samme kart)' : rad.vending ? 'Snu kartet (kartvending)' : 'Kartbytte'
    case '16.1':
      return `Merket løype${m} til mål`
    case '16.2':
      return `${rad.meter ? `${rad.meter} m — ` : ''}merket fra innløpet til mål`
    case '16.3':
      return `${rad.meter ? `${rad.meter} m til mål (ikke merket)` : 'Mål (ikke merket)'}`
  }
}

/**
 * En rad over hele bredden: merket løype ut fra en post eller mellom to,
 * kryssingspunkt, kartbytte, kartvending (15.6 i IOF 2024), og veien fra siste
 * post til mål (16.1–16.3).
 *
 * Tegnet etter IOF Control Descriptions 2024 (felles for ISOM og ISSprOM).
 * Bruker bare SVG-elementer og banekommandoer (`M`, `L`, `C`, `Z`) som også
 * `svgTegner.ts` kan skrive direkte til vektor-PDF.
 */
function helrad(rad: Spesialrad): string {
  const m = RUTE / 2
  const stil = 'fill="none" stroke="#000" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"'
  const ring = (x: number) => `<circle cx="${x}" cy="${m}" r="32" ${stil}/>`
  const stiplet = (fra: number, til: number) =>
    til > fra
      ? `<line x1="${fra}" y1="${m}" x2="${til}" y2="${m}" stroke="#000" stroke-width="5" stroke-dasharray="26 14"/>`
      : ''
  const meter = (x: number) =>
    rad.meter
      ? `<text x="${x}" y="${m}" text-anchor="middle" dominant-baseline="central" font-size="46" font-weight="700" font-family="Arial, Helvetica, sans-serif">${rad.meter} m</text>`
      : ''
  /** Stiplet strek fra `fra` til `til`, med avstanden i en åpning på midten. */
  const medMeter = (fra: number, til: number) => {
    if (!rad.meter) return stiplet(fra, til)
    const midt = (fra + til) / 2
    const halv = 34 + 13 * String(rad.meter).length
    return stiplet(fra, midt - halv) + meter(midt) + stiplet(midt + halv, til)
  }
  /** Pilspiss `>` med spissen i `x` (peker mot høyre). */
  const pilHøyre = (x: number) =>
    `<path d="M${x - 28} ${m - 26} L${x} ${m} L${x - 28} ${m + 26}" ${stil}/>`
  /** Retningsvinkel `<` med spissen i `x` (åpner mot høyre, etter postringen). */
  const pilVenstre = (x: number) =>
    `<path d="M${x + 28} ${m - 26} L${x} ${m} L${x + 28} ${m + 26}" ${stil}/>`
  const mål =
    `<circle cx="680" cy="${m}" r="34" ${stil}/>` + `<circle cx="680" cy="${m}" r="22" ${stil}/>`
  const trekant = `<polygon points="682,${m - 32} 714,${m + 26} 650,${m + 26}" ${stil}/>`
  // Obligatorisk kryssingspunkt (15.3): to vannrette buer som danner en passasje.
  const kryssing = (x: number) =>
    `<path d="M${x - 62} ${m - 30} C${x - 22} ${m - 4} ${x + 22} ${m - 4} ${x + 62} ${m - 30} ` +
    `M${x - 62} ${m + 30} C${x - 22} ${m + 4} ${x + 22} ${m + 4} ${x + 62} ${m + 30}" ${stil}/>`

  switch (rad.ref) {
    case '15.1':
      return ring(120) + medMeter(156, 636) + pilHøyre(640)
    case '15.2':
      return ring(120) + medMeter(156, 642) + pilHøyre(644) + ring(680)
    case '15.3':
      return ring(120) + pilVenstre(156) + kryssing(400) + pilHøyre(644) + ring(680)
    case '15.5':
      return ring(120) + medMeter(156, 636) + pilHøyre(640) + trekant
    case '15.6':
      if (rad.vending) {
        // IOF 2024 symbol 15.6 (kartvending): liggende kartark med vendepil rundt høyre kant.
        return (
          `<rect x="330" y="16" width="140" height="68" ${stil}/>` +
          `<polygon points="462,21 462,53 422,37" fill="#000"/>` +
          `<path d="M460 29 L460 45 C470 45 495 49 495 60 C495 71 483 76 474 79 L492 79 C508 70 508 55 508 55 C508 38 473 29 460 29 Z" fill="#000"/>`
        )
      }
      // Kartbytte uten merket strekk: fra postring til ny starttrekant.
      return ring(120) + pilVenstre(156) + pilHøyre(640) + trekant
    case '16.1':
      return ring(120) + medMeter(156, 640) + pilHøyre(642) + mål
    case '16.2':
      // Orienter til innløpet (`>`), følg merket løype derfra til mål.
      return ring(120) + pilHøyre(214) + medMeter(216, 640) + pilHøyre(642) + mål
    case '16.3':
      return ring(120) + pilVenstre(156) + meter(400) + pilHøyre(642) + mål
  }
}

function kort(tekst: string, maks: number): string {
  return tekst.length > maks ? `${tekst.slice(0, Math.max(1, maks - 1))}…` : tekst
}

function xml(tekst: string): string {
  return tekst.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
