/**
 * Oppslaget til samlingsplassen for et klokkeløp: ett A4-ark med løpskoden,
 * hvordan løperne kommer i gang, løypene og en QR-kode til resultatsida.
 *
 * Gaflingene som er fordelt på forhånd, kan stå på egne ark bak. Det er navn på
 * et sted alle kan se dem, så de er med bare når verten ber om det.
 *
 * Teksten er bokstavformer fra Noto Sans (`skrifter.ts`), så arket er likt i alle
 * PDF-lesere og bredden på linjene er nøyaktig.
 */
import { iBiblioteket } from '../bibliotek'
import { erOffentlig, grunnløyper, type Klokkeløp, minuttTekst } from '../klokkelop'
import { qrkode } from '../qrkode'
import { FLYTT, LINJE, LUKK, type Bane } from './bane'
import { skrivPdfSider, type Pdfside } from './pdfSkriver'
import { NOTO, skriftbane, skriftbredde } from './skrifter'
import { type Farge, Tegneliste } from './tegneliste'

export interface Oppslagsvalg {
  /** Adressen til tjenesten, uten skråstrek bak. */
  adresse: string
  /** Lista over hvem som skal løpe hvilken gafling, på egne ark. */
  gaflinger?: boolean
  /** Fargen (#rrggbb) på streken under navnet, fra klubbprofilen. Uten er den svart. */
  farge?: string
  nå?: number
}

const BREDDE = 210
const HØYDE = 297
const MARG = 15
const INNE = BREDDE - 2 * MARG
/** Nederste grunnlinje på arket. */
const BUNN = HØYDE - MARG

const SVART = 1
const GRÅ = 2
const STREK = 3
const HVIT = 4

function farger(strek: string | undefined): Farge[] {
  const rgb = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(strek ?? '')
  const [c, m, y] = rgb ? rgb.slice(1).map((h) => 1 - parseInt(h, 16) / 255) : [0, 0, 0]
  return [
    { nummer: HVIT, navn: 'Hvit', cmyk: [0, 0, 0, 0], orden: 1 },
    { nummer: SVART, navn: 'Svart', cmyk: [0, 0, 0, 1], orden: 2 },
    { nummer: GRÅ, navn: 'Grå', cmyk: [0, 0, 0, 0.65], orden: 3 },
    {
      nummer: STREK,
      navn: 'Strek',
      cmyk: rgb ? [c!, m!, y!, 0] : [0, 0, 0, 1],
      orden: 4,
      ...(rgb ? { skjermfarge: true } : {}),
    },
  ]
}

interface Skrift {
  størrelse: number
  fet?: boolean
  farge?: number
  juster?: 'venstre' | 'midt' | 'høyre'
}

/** Bokstaver skriften ikke har, og som ikke er en vanlig bokstav med aksent. */
const LIKNER: Record<string, string> = { đ: 'd', Đ: 'D', ŋ: 'n', Ŋ: 'N', ŧ: 't', Ŧ: 'T', ł: 'l', Ł: 'L' }
const medSkriftensTegn = (tekst: string) => tekst.replace(/[đĐŋŊŧŦłŁ]/g, (t) => LIKNER[t]!)

const bredde = (tekst: string, s: Skrift) => skriftbredde(tekst, { navn: NOTO, fet: s.fet }) * s.størrelse

/** Teksten delt i linjer som får plass i bredden. Et ord som er for langt, deles. */
function brekk(tekst: string, s: Skrift, maks: number): string[] {
  const linjer: string[] = []
  let linje = ''
  for (let ord of tekst.split(' ')) {
    const med = linje ? `${linje} ${ord}` : ord
    if (bredde(med, s) <= maks) {
      linje = med
      continue
    }
    if (linje) linjer.push(linje)
    while (bredde(ord, s) > maks && ord.length > 1) {
      let n = ord.length - 1
      while (n > 1 && bredde(ord.slice(0, n), s) > maks) n--
      linjer.push(ord.slice(0, n))
      ord = ord.slice(n)
    }
    linje = ord
  }
  return linje ? [...linjer, linje] : linjer
}

/** Kortet inn til bredden, med prikker bak. */
function kortet(tekst: string, s: Skrift, maks: number): string {
  if (bredde(tekst, s) <= maks) return tekst
  let n = tekst.length - 1
  while (n > 1 && bredde(`${tekst.slice(0, n).trimEnd()}…`, s) > maks) n--
  return `${tekst.slice(0, n).trimEnd()}…`
}

/** Et ark, med `y` i millimeter ovenfra. */
class Ark {
  readonly liste = new Tegneliste()

  /** Én linje med grunnlinja i `y`. */
  linje(tekst: string, x: number, y: number, s: Skrift): void {
    const venstre = x - (s.juster === 'høyre' ? 1 : s.juster === 'midt' ? 0.5 : 0) * bredde(tekst, s)
    const bane = skriftbane(tekst, { navn: NOTO, fet: s.fet }, { x: venstre, y: HØYDE - y, størrelse: s.størrelse })
    if (bane) this.liste.fyll(s.farge ?? SVART, bane)
  }

  /** Et avsnitt som begynner i `topp`. Gir hvor det slutter. */
  avsnitt(tekst: string, x: number, topp: number, maks: number, s: Skrift): number {
    const avstand = s.størrelse * 1.28
    const linjer = brekk(medSkriftensTegn(tekst), s, maks)
    linjer.forEach((l, i) => this.linje(l, x, topp + s.størrelse * 0.95 + i * avstand, s))
    return topp + linjer.length * avstand
  }

  flate(farge: number, ruter: readonly [x: number, y: number, b: number, h: number][]): void {
    const bane: Bane = []
    for (const [x, y, b, h] of ruter) {
      const [topp, bunn] = [HØYDE - y, HØYDE - y - h]
      bane.push(FLYTT, x, topp, LINJE, x + b, topp, LINJE, x + b, bunn, LINJE, x, bunn, LUKK)
    }
    this.liste.fyll(farge, bane)
  }
}

const dag = (ms: number) => {
  const d = new Date(ms)
  const navn = (valg: Intl.DateTimeFormatOptions) => d.toLocaleDateString('nb-NO', valg)
  return `${navn({ weekday: 'long' })} ${d.getDate()}. ${navn({ month: 'long' })}`
}
const klokkeslett = (ms: number) => {
  const d = new Date(ms)
  const to = (n: number) => String(n).padStart(2, '0')
  return `${dag(ms)} kl. ${to(d.getHours())}.${to(d.getMinutes())}`
}

function gyldighet(løp: Klokkeløp, nå: number): string {
  if (!iBiblioteket(løp.bibliotek, nå)) return `Koden virker til ${klokkeslett(løp.utløper)}.`
  return løp.bibliotek?.til ? `Koden virker til og med ${dag(løp.bibliotek.til)}.` : 'Koden virker når det passer for deg.'
}

const km = (meter: number) => (meter / 1000).toFixed(1).replace('.', ',')

/** Løypene på oppslaget: navnet og det løperen trenger for å velge. */
export function oppslagsløyper(løp: Pick<Klokkeløp, 'løyper'>): { navn: string; om: string }[] {
  return grunnløyper(løp.løyper).map(({ navn, varianter }) => {
    const lengder = varianter.map((v) => v.lengde).filter((m) => m > 0)
    const [kortest, lengst] = [km(Math.min(...lengder)), km(Math.max(...lengder))]
    const antall = varianter.map((v) => v.poster.filter((p) => p[3] === 'p').length)
    const [færrest, flest] = [Math.min(...antall), Math.max(...antall)]
    const regler = varianter[0]!.poeng
    const om = [
      // Lengden sier ikke noe om en poengløype: løperen velger postene.
      ...(regler
        ? [`poengløype, makstid ${minuttTekst(regler.makstid)}`]
        : lengder.length > 0
          ? [`${kortest === lengst ? kortest : `${kortest}–${lengst}`} km`]
          : []),
      `${færrest === flest ? flest : `${færrest}–${flest}`} ${flest === 1 ? 'post' : 'poster'}`,
      ...(varianter.length > 1 ? [`${varianter.length} gaflinger`] : []),
    ]
    const klasser = varianter[0]!.klasser ?? []
    return { navn: klasser.length > 0 ? `${navn} (${klasser.join(', ')})` : navn, om: om.join(' · ') }
  })
}

/** Stegene fram til løperen er i gang, med det som trengs for løypene i løpet. */
function stegene(løp: Klokkeløp): { hva: string; hvordan: string }[] {
  const poeng = løp.løyper.filter((l) => l.poeng).length
  const valg = [
    ...(løp.løyper.some((l) => l.gafling) ? ['Velg den gaflingen som står på kartet ditt.'] : []),
    ...(løp.løyper.some((l) => (l.klasser?.length ?? 0) > 1) ? ['Velg også klassen din når klokka spør.'] : []),
  ]
  return [
    {
      hva: 'Åpne O-løyper på klokka og trykk START',
      hvordan: 'Er klokka alt i bruk i et arrangement, velger du «Løp en løype» i menyen. På eldre klokker heter appen O-løyper løper.',
    },
    { hva: 'Tast løpskoden', hvordan: 'Skriv navnet ditt når klokka spør, så resultatet blir ditt.' },
    { hva: 'Velg løypa di', hvordan: valg.join(' ') || 'Klokka henter postene over telefonen, så ha den med til starten.' },
    {
      hva: 'Løp',
      hvordan: `Tida går fra du løper ut av starttrekanten til du er i mål, og klokka stempler postene selv${
        poeng === 0
          ? ', i rekkefølgen løypa har'
          : poeng === løp.løyper.length
            ? ', i den rekkefølgen du vil'
            : '. I en poengløype tar du dem i den rekkefølgen du vil'
      }. Etter nedjoggen: BACK og «Lagre og lukk appen».`,
    },
    {
      hva: 'Stemplet ikke klokka?',
      hvordan: 'Trykk LAP (BACK) ved posten, og så START.',
    },
  ]
}

/** Navnet på løpet og streken under. Gir hvor innholdet kan begynne. */
function topp(ark: Ark, tittel: string): number {
  const navn = medSkriftensTegn(tittel)
  // Så stort som får plass på én linje, ellers mindre på to.
  let størrelse = 14
  while (størrelse > 6 && brekk(navn, { størrelse, fet: true }, INNE).length > (størrelse > 10 ? 1 : 2)) størrelse -= 0.5
  const y = ark.avsnitt(navn, MARG, MARG, INNE, { størrelse, fet: true })
  ark.flate(STREK, [[MARG, y + 1.5, INNE, 1.4]])
  return y + 6
}

const LØYPERAD = 6.6
const SPALTEROM = 8

/** Løypene i én eller to spalter fra `fra`. Gir dem som ikke fikk plass på arket. */
function løypeliste(ark: Ark, løyper: { navn: string; om: string }[], fra: number): typeof løyper {
  const rader = Math.max(1, Math.floor((BUNN - fra) / LØYPERAD))
  const spalter = løyper.length > rader ? 2 : 1
  const b = (INNE - SPALTEROM * (spalter - 1)) / spalter
  const plass = rader * spalter
  const høyde = Math.min(rader, Math.ceil(løyper.length / spalter))
  løyper.slice(0, plass).forEach(({ navn, om }, i) => {
    const x = MARG + Math.floor(i / høyde) * (b + SPALTEROM)
    const y = fra + (i % høyde) * LØYPERAD + 4.4
    const lite: Skrift = { størrelse: spalter > 1 ? 3.4 : 4, farge: GRÅ, juster: 'høyre' }
    const fet: Skrift = { størrelse: spalter > 1 ? 4 : 4.6, fet: true }
    // Navnet får minst halve bredden, og det bak kortes inn før navnet gjør det.
    const omtekst = kortet(om, lite, Math.max(b / 2, b - bredde(medSkriftensTegn(navn), fet) - 4))
    ark.linje(omtekst, x + b, y, lite)
    ark.linje(kortet(medSkriftensTegn(navn), fet, b - bredde(omtekst, lite) - 4), x, y, fet)
    ark.flate(GRÅ, [[x, y + 1.7, b, 0.12]])
  })
  return løyper.slice(plass)
}

const overskrift: Skrift = { størrelse: 6.2, fet: true }
const brødtekst: Skrift = { størrelse: 4.4 }

function forside(løp: Klokkeløp, valg: Oppslagsvalg): Ark[] {
  const ark = new Ark()
  let y = topp(ark, løp.tittel)

  // Koden, delt i to så den er lett å taste.
  ark.linje('Løpskode', MARG, y + 5, { størrelse: 5.6, farge: GRÅ })
  const kode = `${løp.kode.slice(0, 3)} ${løp.kode.slice(3)}`
  // Så stor som bredden tillater. Sifrene er omtrent 0,71 av skriftstørrelsen høye.
  const størrelse = INNE / bredde(kode, { størrelse: 1, fet: true })
  y += 11 + størrelse * 0.71
  ark.linje(kode, MARG, y, { størrelse, fet: true })
  y = ark.avsnitt(gyldighet(løp, valg.nå ?? Date.now()), MARG, y + 5, INNE, { størrelse: 5 }) + 6

  // Stegene til venstre, QR-koden til høyre.
  const HØYRE = 54
  const VENSTRE = INNE - HØYRE - 10
  const start = y
  y = ark.avsnitt('Slik gjør du', MARG, y, VENSTRE, overskrift) + 1.5
  stegene(løp).forEach(({ hva, hvordan }, i, alle) => {
    const x = MARG + 10
    // Det siste er ikke et steg, men det de lurer på når noe ikke går.
    if (i < alle.length - 1) ark.linje(`${i + 1}.`, MARG, y + 4.95, { størrelse: 5.2, fet: true })
    y = ark.avsnitt(hva, x, y, VENSTRE - 10, { størrelse: 5.2, fet: true })
    y = ark.avsnitt(hvordan, x, y, VENSTRE - 10, brødtekst) + 2.2
  })

  const hx = BREDDE - MARG - HØYRE
  let hy = ark.avsnitt('Resultatene', hx, start, HØYRE, overskrift)
  const lenke = `${valg.adresse}/lop/${løp.kode}`
  const qr = qrkode(lenke)
  if (qr) {
    // Den lyse kanten rundt koden er arket selv: fire ruter på hver side. Et
    // avsnitt har alt et par millimeter luft over og under bokstavene.
    const rute = HØYRE / qr.length
    hy += 4 * rute - 2
    ark.flate(
      SVART,
      qr.flatMap((rad, r) => {
        const biter: [number, number, number, number][] = []
        for (let k = 0; k < rad.length; k++) {
          if (!rad[k]) continue
          let til = k
          while (rad[til + 1]) til++
          biter.push([hx + k * rute, hy + r * rute, (til - k + 1) * rute, rute])
          k = til
        }
        return biter
      }),
    )
    hy += HØYRE + 4 * rute - 2
  }
  hy = ark.avsnitt(lenke.replace(/^https?:\/\//, ''), hx, hy, HØYRE, { størrelse: 4, fet: true })
  hy = ark.avsnitt(
    erOffentlig(løp)
      ? 'Skann koden for å følge resultatene.'
      : 'Skann koden for å følge resultatene. Siden er for dem som er logget inn i klubben.',
    hx,
    hy + 0.6,
    HØYRE,
    { størrelse: 4 },
  )

  y = Math.max(y, hy) + 3
  y = ark.avsnitt('Første gang?', MARG, y, INNE, overskrift) + 0.8
  y = ark.avsnitt(
    `Appen O-løyper må ligge på klokka. Åpne Connect IQ på telefonen, finn innstillingene til O-løyper, og skriv ${valg.adresse} under «Serveradresse». Navnet ditt og løpskoden kan du også skrive der.`,
    MARG,
    y,
    INNE,
    brødtekst,
  )

  // Løypene får resten av arket, og egne ark når de er flere enn det.
  const alle = [ark]
  y = ark.avsnitt('Løypene', MARG, y + 5, INNE, overskrift) + 1
  let igjen = løypeliste(ark, oppslagsløyper(løp), y)
  while (igjen.length > 0) {
    const neste = new Ark()
    alle.push(neste)
    igjen = løypeliste(neste, igjen, neste.avsnitt('Flere løyper', MARG, topp(neste, løp.tittel), INNE, overskrift) + 1)
  }
  return alle
}

const NAVNERAD = 7.4

/** Hvem som skal løpe hvilken gafling, etter navnet, på så mange ark som trengs. */
function gaflingsark(løp: Klokkeløp): Ark[] {
  const alle: Ark[] = []
  for (const { navn, varianter } of grunnløyper(løp.løyper)) {
    let rader = (løp.tildeling ?? [])
      .flatMap((t) => {
        const kode = varianter.find((v) => v.id === t.løype)?.gafling?.kode
        return kode ? [{ navn: medSkriftensTegn(t.navn), kode }] : []
      })
      .sort((a, b) => a.navn.localeCompare(b.navn, 'nb'))
    while (rader.length > 0) {
      const ark = new Ark()
      alle.push(ark)
      let y = topp(ark, løp.tittel)
      y = ark.avsnitt(`Gaflingen din – ${navn}`, MARG, y, INNE, { størrelse: 7, fet: true }) + 1
      y =
        ark.avsnitt(
          `Løpskoden er ${løp.kode.slice(0, 3)} ${løp.kode.slice(3)}. Gaflingen står øverst på klokka, merket «Din», når navnet i klokkeappen er det samme som her.`,
          MARG,
          y,
          INNE,
          brødtekst,
        ) + 3
      const høyde = Math.max(1, Math.floor((BUNN - y) / NAVNERAD))
      const spalter = rader.length > høyde ? 2 : 1
      const b = (INNE - SPALTEROM * (spalter - 1)) / spalter
      rader.slice(0, høyde * spalter).forEach((r, i) => {
        const x = MARG + Math.floor(i / høyde) * (b + SPALTEROM)
        const linje = y + (i % høyde) * NAVNERAD + 5
        const fet: Skrift = { størrelse: 5, fet: true, juster: 'høyre' }
        const vanlig: Skrift = { størrelse: 4.8 }
        ark.linje(r.kode, x + b, linje, fet)
        ark.linje(kortet(r.navn, vanlig, b - bredde(r.kode, fet) - 4), x, linje, vanlig)
        ark.flate(GRÅ, [[x, linje + 1.9, b, 0.12]])
      })
      rader = rader.slice(høyde * spalter)
    }
  }
  return alle
}

/** Sidene i oppslaget: forsida først, så gaflingene når de er med. */
export function oppslagssider(løp: Klokkeløp, valg: Oppslagsvalg): Pdfside[] {
  const ark = [...forside(løp, valg), ...(valg.gaflinger ? gaflingsark(løp) : [])]
  return ark.map(({ liste }) => ({
    liste,
    farger: farger(valg.farge),
    side: {
      bredde: BREDDE,
      høyde: HØYDE,
      utsnitt: { minX: 0, minY: 0, maxX: BREDDE, maxY: HØYDE },
      x: 0,
      y: 0,
      forstørrelse: 1,
      tittel: løp.tittel,
    },
  }))
}

export const oppslagPdf = (løp: Klokkeløp, valg: Oppslagsvalg): Promise<Uint8Array> =>
  skrivPdfSider(oppslagssider(løp, valg), `${løp.tittel} – oppslag`)
