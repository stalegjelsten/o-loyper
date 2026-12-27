/**
 * Løperne i en liste limt inn i løperlista: fra et regneark, en CSV-fil, en
 * påmeldingsliste eller skrevet for hånd. Hvilken kolonne som er hva, leses av
 * overskriften eller gjettes av innholdet, og brukeren kan rette det før
 * løperne legges inn (`Loperinnliming.tsx`).
 *
 * Uten kolonner er det én løper per linje («12 Kari Nordmann»), eller et lag på
 * linja med komma mellom («Heimby 1: Kari, Ola, Per»), der plassen er etappen.
 */
import { type Listeløper, MAKS_LISTELØPERE, vaskLøper } from './loperliste'

export type Kolonneslag = 'startnr' | 'navn' | 'fornavn' | 'etternavn' | 'lag' | 'etappe' | 'gafling' | 'hopp'

export const KOLONNESLAG: { slag: Kolonneslag; navn: string }[] = [
  { slag: 'navn', navn: 'Navn' },
  { slag: 'fornavn', navn: 'Fornavn' },
  { slag: 'etternavn', navn: 'Etternavn' },
  { slag: 'startnr', navn: 'Startnummer' },
  { slag: 'lag', navn: 'Lag eller klubb' },
  { slag: 'etappe', navn: 'Etappe' },
  { slag: 'gafling', navn: 'Gafling' },
  { slag: 'hopp', navn: 'Ikke med' },
]

export interface Innliming {
  /** Radene uten overskriften, alle med like mange celler. */
  rader: string[][]
  /** Overskriftene, når lista hadde en. */
  overskrift: string[] | null
  /** Hva hver kolonne er lest som. */
  kolonner: Kolonneslag[]
}

const OVERSKRIFTER: [RegExp, Kolonneslag][] = [
  [/^(start ?(nummer|nr|no)|nr|nummer|no|bib( ?number)?|bryst ?(nummer|nr)|#)$/, 'startnr'],
  [/^(fornavn|first ?name|given ?name)$/, 'fornavn'],
  [/^(etternavn|last ?name|family ?name|surname)$/, 'etternavn'],
  [/^(navn|name|løper(e|navn)?|utøver|deltaker(e|navn)?|fullt navn|full name|runner)$/, 'navn'],
  [/^(lag(navn)?|team( ?name)?)$/, 'lag'],
  [/^(etappe|leg|et)$/, 'etappe'],
  [/^(gafling|variant|variantkode|gaflingskode|forking|variation)$/, 'gafling'],
]
/** «Etappe 1», «1. etappe», «Løper 2»: løperne på laget i hver sin kolonne. */
const ETAPPEKOLONNE = /^((etappe|et|løper|leg|runner) ?\d+|\d+ ?(etappe|et|leg))$/
const KLUBBOVERSKRIFT = /^(klubb(navn)?|club|forening|organisasjon|organisation)$/
/** Overskrifter vi kjenner, men ikke bruker. De sier likevel at linja er en overskrift. */
const ANDRE_OVERSKRIFTER = /^(klasse|class|starttid|start ?time|tid|time|brikke( ?(nummer|nr))?|card|løype|course|eventor ?id|født|kjønn|status)$/
const KLUBBORD = /(^| )(il|ok|ol|ik|if|sk|bul|bil|o-lag|olag|o-klubb|orientering|orienteringslag|orienteringsklubb|idrettslag|skiklubb|turn|klubb|lag|team)( |$)/i

const overskriftsform = (t: string) => t.toLocaleLowerCase('nb').replace(/[.:_-]+/g, ' ').replace(/\s+/g, ' ').trim()
const rent = (t: string) => t.replace(/\s+/g, ' ').trim()
const erTall = (t: string) => /^\d{1,6}\.?$/.test(t)
const erNavnelik = (t: string) => /\p{L}/u.test(t) && !/\d/.test(t)

/** Cellene på en linje. Anførselstegn rundt en celle gjør at skilletegnet kan stå i den. */
function celler(linje: string, skille: string): string[] {
  const ut: string[] = []
  let celle = ''
  let iTegn = false
  for (let i = 0; i < linje.length; i++) {
    const c = linje[i]!
    if (iTegn) {
      if (c === '"' && linje[i + 1] === '"') {
        celle += '"'
        i++
      } else if (c === '"') iTegn = false
      else celle += c
    } else if (c === '"' && celle.trim() === '') {
      iTegn = true
      celle = ''
    } else if (c === skille) {
      ut.push(rent(celle))
      celle = ''
    } else celle += c
  }
  ut.push(rent(celle))
  return ut
}

/** «Nordmann, Kari» skrevet «Kari Nordmann», som i klokkeappen. */
function snuddNavn(navn: string): string {
  const deler = navn.split(',').map(rent)
  return deler.length === 2 && deler[0] && deler[1] ? `${deler[1]} ${deler[0]}` : rent(navn.replace(/,/g, ' '))
}

function slagAvOverskrift(t: string): Kolonneslag | null {
  const form = overskriftsform(t)
  if (ETAPPEKOLONNE.test(form)) return 'navn'
  return OVERSKRIFTER.find(([re]) => re.test(form))?.[1] ?? null
}

/** Hva kolonnene er, lest av det som står i dem. */
function gjettKolonner(rader: readonly string[][], koder: ReadonlySet<string>): Kolonneslag[] {
  const antall = rader[0]?.length ?? 0
  const ut: Kolonneslag[] = []
  const tekst: number[] = []
  for (let k = 0; k < antall; k++) {
    const verdier = rader.map((r) => r[k]!).filter(Boolean)
    const alle = (test: (v: string) => boolean) => verdier.length > 0 && verdier.every(test)
    ut.push('hopp')
    if (alle((v) => koder.has(v.toUpperCase()))) ut[k] = 'gafling'
    else if (alle(erTall)) {
      if (!ut.includes('startnr')) ut[k] = 'startnr'
      else if (!ut.includes('etappe') && alle((v) => Number.parseInt(v, 10) <= 25)) ut[k] = 'etappe'
    } else if (verdier.some((v) => /\p{L}/u.test(v))) tekst.push(k)
  }
  const verdierI = (k: number) => rader.map((r) => r[k]!).filter(Boolean)
  /** Et lag eller en klubb: klubbord i navnet, tall («Heimby 2»), eller det samme på flere rader. */
  const erLag = (k: number) => {
    const v = verdierI(k)
    const like = new Set(v.map((x) => x.toLocaleLowerCase('nb'))).size
    return (
      v.filter((x) => KLUBBORD.test(x) || /\d/.test(x)).length * 2 >= v.length || (v.length >= 4 && like * 3 <= v.length * 2)
    )
  }
  const navn = tekst.filter((k) => verdierI(k).every(erNavnelik) && !erLag(k))
  const andre = tekst.filter((k) => !navn.includes(k))
  if (navn.length === 0 && andre.length > 0) navn.push(andre.shift()!)
  const ettOrd = (k: number) => verdierI(k).filter((v) => !v.includes(' ')).length * 2 > verdierI(k).length
  // To kolonner der det mest er ett ord, er fornavn og etternavn. Er det flere,
  // eller hele navn, er det løperne på laget.
  if (navn.length === 2 && navn.some(ettOrd)) {
    ut[navn[0]!] = 'fornavn'
    ut[navn[1]!] = 'etternavn'
  } else for (const k of navn) ut[k] = 'navn'
  if (andre.length > 0) ut[andre[0]!] = 'lag'
  return ut
}

/** Deler en liste uten kolonner: én løper per linje, eller et lag med komma mellom. */
function fraLinjer(linjer: readonly string[]): { rader: string[][]; kolonner: Kolonneslag[] } {
  const delt = linjer.map((linje) => {
    // «Heimby 1: Kari, Ola»: laget står foran.
    const lag = /^([^:,]+):\s*(\S.*)$/.exec(linje)
    let resten = lag ? lag[2]! : linje
    let nr = ''
    const foran = /^#?(\d{1,6})(?:[.):]|\s+[-–])?\s+(?=\S)/.exec(resten)
    if (foran && !lag) {
      nr = foran[1]!
      resten = resten.slice(foran[0].length)
    }
    const lagnr = lag ? /^#?(\d{1,6})\s+(\S.*)$/.exec(lag[1]!) : null
    return {
      nr: lagnr ? lagnr[1]! : nr,
      lag: lag ? rent(lagnr ? lagnr[2]! : lag[1]!) : '',
      navn: resten.split(',').map(rent).filter(Boolean),
    }
  })
  const flest = Math.max(1, ...delt.map((d) => d.navn.length))
  const harNr = delt.some((d) => d.nr)
  const harLag = delt.some((d) => d.lag)
  return {
    kolonner: [...(harNr ? ['startnr' as const] : []), ...(harLag ? ['lag' as const] : []), ...Array<Kolonneslag>(flest).fill('navn')],
    rader: delt.map((d) => [
      ...(harNr ? [d.nr] : []),
      ...(harLag ? [d.lag] : []),
      ...Array.from({ length: flest }, (_, i) => d.navn[i] ?? ''),
    ]),
  }
}

/** Leser en liste limt inn. `koder` er gaflingene løypa har. `null` når den er tom. */
export function lesInnliming(tekst: string, koder: readonly string[] = []): Innliming | null {
  const linjer = tekst
    .replace(/^\uFEFF/, '')
    .split(/\r\n|\r|\n/)
    .filter((l) => l.trim() !== '')
    .slice(0, MAKS_LISTELØPERE + 1)
  if (linjer.length === 0) return null
  const kjente = new Set(koder.map((k) => k.toUpperCase()))

  const medSkille = (s: string) => linjer.filter((l) => l.includes(s)).length * 2 > linjer.length
  const kolonnedelt = (skille: string): Innliming => {
    const rå = linjer.map((l) => celler(l, skille))
    const bredde = Math.max(...rå.map((r) => r.length))
    let rader = rå.map((r) => [...r, ...Array<string>(bredde - r.length).fill('')])
    // Kolonner som er tomme hele veien, sier ingenting.
    const med = Array.from({ length: bredde }, (_, k) => k).filter((k) => rader.some((r) => r[k]))
    rader = rader.map((r) => med.map((k) => r[k]!))
    const første = rader[0]!
    const slag = første.map(slagAvOverskrift)
    const former = første.map(overskriftsform)
    const erOverskrift =
      slag.some(Boolean) || former.some((f) => KLUBBOVERSKRIFT.test(f)) || former.some((f) => ANDRE_OVERSKRIFTER.test(f))
    if (!erOverskrift) return { rader, overskrift: null, kolonner: gjettKolonner(rader, kjente) }
    const resten = rader.slice(1)
    const kolonner = slag.map((s, k): Kolonneslag => {
      // Klubben er laget bare når det ikke står noe annet lag der.
      if (KLUBBOVERSKRIFT.test(former[k]!)) return slag.includes('lag') ? 'hopp' : 'lag'
      return s ?? 'hopp'
    })
    // «Navn» som fornavn når etternavnet står for seg.
    if (kolonner.includes('etternavn') && !kolonner.includes('fornavn')) {
      const k = kolonner.indexOf('navn')
      if (k >= 0) kolonner[k] = 'fornavn'
    }
    if (!kolonner.some((k) => k !== 'hopp' && k !== 'etappe' && k !== 'gafling')) {
      return { rader: resten, overskrift: første, kolonner: gjettKolonner(resten, kjente) }
    }
    return { rader: resten, overskrift: første, kolonner }
  }

  if (medSkille('\t')) return kolonnedelt('\t')
  if (medSkille(';')) return kolonnedelt(';')
  if (medSkille(',')) {
    const rå = linjer.map((l) => celler(l, ','))
    const overskrift = rå[0]!.filter((c) => slagAvOverskrift(c)).length >= 2
    // En celle som bare er et nummer, sier at det er kolonner, ikke et lag.
    const medTall = rå.filter((r) => r.length > 1 && r.some((c) => erTall(c))).length * 2 > rå.length
    if (overskrift || medTall) return kolonnedelt(',')
    // «Nordmann, Kari» på hver linje er ett navn, ikke et lag på to.
    const snudd = rå.every((r) => r.length === 2 && r.every((c) => erNavnelik(c)) && !r[0]!.includes(' '))
    if (snudd && rå.some((r) => !r[1]!.includes(' '))) {
      return { rader: linjer.map((l) => [rent(l)]), overskrift: null, kolonner: ['navn'] }
    }
  }
  const { rader, kolonner } = fraLinjer(linjer.map((l) => rent(l)))
  return { rader, overskrift: null, kolonner }
}

/** Gaflingen i en celle: koden alene, eller sist i «Lang AB». */
function gaflingI(celle: string, koder: ReadonlyMap<string, string>): string | undefined {
  return koder.get(celle.toUpperCase()) ?? koder.get(celle.split(' ').at(-1)!.toUpperCase())
}

/**
 * Løperne i det som er limt inn, med kolonnene slik de er satt. Flere kolonner
 * med navn er etappene på laget; står ikke laget der, får det et navn, så de
 * på laget hører sammen.
 */
export function innlimteLøpere(
  inn: Pick<Innliming, 'rader' | 'kolonner'>,
  koder: readonly string[],
  nyId: () => string,
  opptatteLag: readonly string[] = [],
): Listeløper[] {
  const kjente = new Map(koder.map((k) => [k.toUpperCase(), k]))
  const plassen = (s: Kolonneslag) => inn.kolonner.indexOf(s)
  const navnekolonner = inn.kolonner.flatMap((s, i) => (s === 'navn' ? [i] : []))
  const opptatt = new Set(opptatteLag.map((l) => l.toLocaleLowerCase('nb')))
  let lagnr = 1
  const nyttLag = () => {
    while (opptatt.has(`lag ${lagnr}`)) lagnr++
    return `Lag ${lagnr++}`
  }
  const ut: Listeløper[] = []
  for (const rad of inn.rader) {
    const celle = (s: Kolonneslag) => (plassen(s) >= 0 ? (rad[plassen(s)] ?? '') : '')
    const startnr = celle('startnr').replace(/\.$/, '')
    const etappe = Number.parseInt(celle('etappe').replace(/\D+/g, ''), 10)
    const gafling = celle('gafling') ? gaflingI(celle('gafling'), kjente) : undefined
    const felles = { startnr, lag: celle('lag'), gafling }
    const lagt = (navn: string, e: number | undefined, lag = felles.lag) => {
      const l = vaskLøper({ id: nyId(), ...felles, lag, navn, etappe: e })
      if (l) ut.push(l)
    }
    if (navnekolonner.length > 1) {
      const navn = navnekolonner.map((k) => snuddNavn(rad[k] ?? ''))
      const antall = navn.filter(Boolean).length
      if (antall === 0) continue
      // Én løper på en linje blant lag er en løper alene.
      if (antall === 1 && !felles.lag) {
        lagt(navn.find(Boolean)!, undefined)
        continue
      }
      const lag = felles.lag || (startnr ? '' : nyttLag())
      navn.forEach((n, i) => {
        if (n) lagt(n, i + 1, lag)
      })
      continue
    }
    const navn =
      plassen('navn') >= 0 ? snuddNavn(celle('navn')) : rent(`${celle('fornavn')} ${celle('etternavn')}`)
    lagt(navn, Number.isInteger(etappe) ? etappe : undefined)
  }
  return ut
}

const navneform = (navn: string) => navn.toLocaleLowerCase('nb').replace(/[\s.,-]+/g, ' ').trim()

/**
 * Løperne lagt til i lista. Den som står der fra før — samme startnummer (og
 * etappe), ellers samme navn — får det nye utfylt og beholder gaflingen, så en
 * påmeldingsliste kan limes inn over startnummer som alt har fått kartene.
 */
export function flettLøpere(
  fraFør: readonly Listeløper[],
  nye: readonly Listeløper[],
): { løpere: Listeløper[]; lagtTil: number; oppdatert: number } {
  const løpere = [...fraFør]
  const påNr = new Map<string, number>()
  const påNavn = new Map<string, number>()
  const nummer = (l: Listeløper) => (l.startnr ? `${l.startnr}|${l.etappe ?? ''}` : null)
  løpere.forEach((l, i) => {
    const n = nummer(l)
    if (n && !påNr.has(n)) påNr.set(n, i)
    if (l.navn && !påNavn.has(navneform(l.navn))) påNavn.set(navneform(l.navn), i)
  })
  const tatt = new Set<number>()
  let oppdatert = 0
  let lagtTil = 0
  for (const ny of nye) {
    const n = nummer(ny)
    const i = (n ? påNr.get(n) : undefined) ?? (ny.navn ? påNavn.get(navneform(ny.navn)) : undefined)
    if (i === undefined || tatt.has(i)) {
      løpere.push(ny)
      lagtTil++
      continue
    }
    tatt.add(i)
    const før = løpere[i]!
    const etter: Listeløper = {
      ...før,
      ...(ny.navn ? { navn: ny.navn } : {}),
      ...(ny.startnr ? { startnr: ny.startnr } : {}),
      ...(ny.lag ? { lag: ny.lag } : {}),
      ...(ny.etappe ? { etappe: ny.etappe } : {}),
      ...(ny.gafling ? { gafling: ny.gafling } : {}),
    }
    løpere[i] = etter
    if (JSON.stringify(før) !== JSON.stringify(etter)) oppdatert++
  }
  return { løpere, lagtTil, oppdatert }
}
