/**
 * Skriver en tegneliste som én PDF-side med vektorgrafikk.
 *
 * Tabell-PDF-en i `lib/pdf.ts` er bevisst snever, og denne er det også, bare i
 * en annen retning: baner, streker, fyll, klipping og litt tekst, i CMYK. Det
 * er alt et kart består av. Et PDF-bibliotek ville gitt det samme med noen
 * hundre kilobyte ekstra, og uten at vi fikk bestemme hvordan fargene skrives —
 * og det er nettopp fargene som skiller en utskrift fra et skjermbilde.
 *
 * Fargene skrives som de står i kartets fargetabell, i CMYK, uten omregning.
 * Slik gjør OCAD det selv i sine PDF-er, og det er de verdiene kartnormen og
 * skrivertestene er laget rundt. Regnet om til RGB ville skriveren måtte gjette
 * seg tilbake, og gult og brunt er de første som blir feil.
 */
import type { Bane } from './bane'
import { FLYTT, GJÆRINGSGRENSE, KURVE, LINJE } from './bane'
import type { Bilde, Farge, Primitiv, Tegneliste, Tekst } from './tegneliste'
import { linjebredde, tekstbredde } from './tekstbredde'

export { tekstbredde }

export interface Sideoppsett {
  /** Papiret, i millimeter. */
  bredde: number
  høyde: number
  /** Den delen av kartet som skal med, i kart-millimeter. */
  utsnitt: { minX: number; minY: number; maxX: number; maxY: number }
  /** Hvor på arket nedre venstre hjørne av utsnittet står, i millimeter fra arkets nedre venstre hjørne. */
  x: number
  y: number
  /**
   * Millimeter på arket per millimeter i kartet. Et kart tegnet i 1:10 000 og
   * skrevet ut i 1:7 500 har 10 000 / 7 500.
   */
  forstørrelse: number
  tittel: string
  /**
   * Sida er til å legges oppå en annen, som løypetrykket uten kart: den får
   * ingen egen gjennomsiktighetsgruppe. Quartz (macOS) holder innholdet i en
   * slik gruppe for seg, så det som skal blandes, ble heldekkende når sida ble
   * lagt inn oppå et kart.
   */
  overlegg?: boolean
}

/** Punkt per millimeter. Punktet, 1/72 tomme, er PDF-ens egen enhet. */
const PT = 72 / 25.4

/** Skriftene, som alle sider og grupper viser til. */
const SKRIFTER = '/Font << /F1 6 0 R /F2 7 0 R /F3 8 0 R /F4 9 0 R >>'

/** Bygger PDF-en som bytes. */
export async function skrivPdf(
  liste: Tegneliste,
  farger: Farge[],
  side: Sideoppsett,
): Promise<Uint8Array> {
  return skrivPdfSider([{ liste, farger, side }], side.tittel)
}

/** Én side i en PDF med flere: tegnelista, fargene og oppsettet. */
export interface Pdfside {
  liste: Tegneliste
  farger: Farge[]
  side: Sideoppsett
}

/** Ett ark med flere felt: hver tegneliste står der `side.x` og `side.y` sier. */
export interface Pdfark {
  /** Arket, i millimeter. Feltenes egne `bredde` og `høyde` brukes ikke. */
  bredde: number
  høyde: number
  felt: Pdfside[]
}

/**
 * Bygger en PDF med én side per tegneliste — flere løyper i samme fil, hver på
 * sitt ark. Sidene kan ha hver sin arkstørrelse.
 */
export async function skrivPdfSider(sider: Pdfside[], tittel: string): Promise<Uint8Array> {
  return skrivPdfArk(
    sider.map((s) => ({ bredde: s.side.bredde, høyde: s.side.høyde, felt: [s] })),
    tittel,
  )
}

/**
 * Bygger en PDF med én side per ark, der et ark kan ha flere tegnelister ved
 * siden av hverandre — to løyper på et A4, eller begge delene ved et kartbytte.
 * Hver tegneliste klippes til sitt eget utsnitt, så feltene går ikke inn i
 * hverandre.
 *
 * Det som er likt på flere sider, står i fila én gang: hvert fargelag er en
 * innholdsstrøm for seg, og sidene viser til den. Ett kart til hver løper ble
 * ellers like mange kopier av kartet som det er løpere.
 */
export async function skrivPdfArk(sider: Pdfark[], tittel: string): Promise<Uint8Array> {
  if (sider.length === 0 || sider.some((a) => a.felt.length === 0)) {
    throw new Error('Det er ingen sider å skrive.')
  }

  // Objekt 1–9 har faste nummer: katalog, sidetre, første side, første
  // sideinnhold, info og de fire skriftene. Gruppene og bildene til første
  // side kommer etter, og så de andre sidene, hver med sine.
  const objekter: Uint8Array[] = []
  const sett = (nr: number, objekt: Uint8Array) => {
    objekter[nr - 1] = objekt
  }
  let neste = 10
  const sidenumre: number[] = []
  const bildeObjektNr = new Map<Uint8Array, number>()
  const pakkJobber: Promise<void>[] = []
  const flereSider = sider.length > 1
  const lagminne: Lagminne = new Map()
  /** Strømmene som alt står i fila, på innholdet. Bare med flere sider. */
  const skrevet = new Map<string, number>()
  const skrevetBiter = new Map<readonly string[], number>()
  /** Nummeret til en strøm: den som finnes, eller en ny. */
  const strømnummer = (biter: readonly string[], ordbok: string, nytt: () => number): number => {
    const legg = (nr: number) => {
      const bytes = tekstbytes(biter)
      pakkJobber.push(pakk(bytes).then((pakket) => sett(nr, strøm(ordbok, pakket))))
      return nr
    }
    if (!flereSider) return legg(nytt())
    let nr = skrevetBiter.get(biter)
    if (nr === undefined) {
      const nøkkel = `${ordbok}|${biter.join('')}`
      nr = skrevet.get(nøkkel)
      if (nr === undefined) {
        nr = legg(nytt())
        skrevet.set(nøkkel, nr)
      }
      skrevetBiter.set(biter, nr)
    }
    return nr
  }

  for (const [i, side] of sider.entries()) {
    // Feltene deler arkets navnerom for grupper og bilder.
    const deler: {
      segmenter: (readonly string[])[]
      grupper: { innhold: string[]; u: Sideoppsett['utsnitt'] }[]
      bilder: Bilde[]
    } = { segmenter: [], grupper: [], bilder: [] }
    // Dekningene arket trenger, hver med sin grafikktilstand.
    const dekninger = [
      ...new Set(side.felt.flatMap((f) => f.farger.flatMap((c) => (delvis(c) ? [dekningsnavn(c.dekning!)] : [])))),
    ]
    for (const f of side.felt) {
      const d = sidesegmenter(
        f.liste,
        f.farger,
        f.side,
        { gruppe: deler.grupper.length, bilder: deler.bilder },
        flereSider ? lagminne : undefined,
      )
      deler.segmenter.push(...d.segmenter)
      for (const innhold of d.grupper) deler.grupper.push({ innhold, u: f.side.utsnitt })
    }
    const sideNr = i === 0 ? 3 : neste++
    sidenumre.push(sideNr)
    // Den første strømmen i fila har nummer 4; resten følger etter tur.
    let første = i === 0
    const innholdsnumre = strømmer(deler.segmenter, flereSider).map((biter) =>
      strømnummer(biter, '', () => {
        if (!første) return neste++
        første = false
        return 4
      }),
    )
    const gruppenumre = deler.grupper.map(({ innhold, u }) =>
      strømnummer(
        innhold,
        `/Type /XObject /Subtype /Form /BBox [${tall(u.minX)} ${tall(u.minY)} ${tall(u.maxX)} ${tall(u.maxY)}]` +
          ` /Group << /S /Transparency /CS /DeviceCMYK /I true >> /Resources << ${SKRIFTER} >> `,
        () => neste++,
      ),
    )

    const bildeNumre: number[] = []
    for (const b of deler.bilder) {
      const nøkkel = b.png ? b.png.farger : b.jpeg
      const finnes = nøkkel ? bildeObjektNr.get(nøkkel) : undefined
      if (finnes !== undefined) {
        bildeNumre.push(finnes)
        continue
      }
      const bildeNr = neste++
      bildeNumre.push(bildeNr)
      if (nøkkel) bildeObjektNr.set(nøkkel, bildeNr)

      const rom = b.piksler.kanaler === 1 ? '/DeviceGray' : b.piksler.kanaler === 4 ? '/DeviceCMYK' : '/DeviceRGB'
      const mål = `/Type /XObject /Subtype /Image /Width ${b.piksler.bredde} /Height ${b.piksler.høyde}`
      if (b.png) {
        let maske = ''
        if (b.png.alfa) {
          const maskeNr = neste++
          const alfa = b.png.alfa
          pakkJobber.push(
            pakk(alfa).then((pakket) =>
              sett(maskeNr, strøm(`${mål} /ColorSpace /DeviceGray /BitsPerComponent 8 `, pakket)),
            ),
          )
          maske = ` /SMask ${maskeNr} 0 R`
        }
        const farger = b.png.farger
        pakkJobber.push(
          pakk(farger).then((pakket) =>
            sett(bildeNr, strøm(`${mål} /ColorSpace ${rom} /BitsPerComponent 8${maske} `, pakket)),
          ),
        )
        continue
      }
      const jpeg = b.jpeg ?? new Uint8Array()
      sett(
        bildeNr,
        slåSammen([
          ascii(
            `<< ${mål}` +
              ` /ColorSpace ${rom} /BitsPerComponent 8` +
              // CMYK-JPEG fra Photoshop og slektninger er lagret med fargene snudd.
              (b.piksler.kanaler === 4 ? ' /Decode [1 0 1 0 1 0 1 0]' : '') +
              ` /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
          ),
          jpeg,
          ascii('\nendstream'),
        ]),
      )
    }

    const grupper = [
      ...gruppenumre.map((nr, j) => `/G${j} ${nr} 0 R`),
      ...bildeNumre.map((nr, j) => `/B${j} ${nr} 0 R`),
    ].join(' ')

    sett(
      sideNr,
      ascii(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${tall(side.bredde * PT)} ${tall(side.høyde * PT)}]` +
          // Gruppa sier at sida blandes i CMYK. Uten den regner noen lesere
          // blandingen i RGB, og lilla over gult blir en annen farge enn på trykk.
          (side.felt.some((f) => f.side.overlegg) ? '' : ` /Group << /S /Transparency /CS /DeviceCMYK >>`) +
          ` /Resources << ${SKRIFTER}` +
          ` /ExtGState << /Bland << /Type /ExtGState /BM /Multiply >>` +
          dekninger.map((n) => ` /${n} << /Type /ExtGState /ca ${Number(n.slice(1)) / 100} /CA ${Number(n.slice(1)) / 100} >>`).join('') +
          ' >>' +
          ` /XObject << ${grupper} >> >> /Contents ${
            innholdsnumre.length === 1 ? `${innholdsnumre[0]} 0 R` : `[${innholdsnumre.map((nr) => `${nr} 0 R`).join(' ')}]`
          } >>`,
      ),
    )
  }

  await Promise.all(pakkJobber)

  sett(1, ascii('<< /Type /Catalog /Pages 2 0 R >>'))
  sett(
    2,
    ascii(`<< /Type /Pages /Kids [${sidenumre.map((n) => `${n} 0 R`).join(' ')}] /Count ${sider.length} >>`),
  )
  sett(5, ascii(`<< /Title ${utf16Heks(tittel)} /Producer (Loypelegging) >>`))
  sett(6, font('Helvetica'))
  sett(7, font('Helvetica-Bold'))
  sett(8, font('Helvetica-Oblique'))
  sett(9, font('Helvetica-BoldOblique'))
  return settSammen(objekter)
}

function strøm(ordbok: string, innhold: { data: Uint8Array; pakket: boolean }): Uint8Array {
  return slåSammen([
    ascii(
      `<< ${ordbok}/Length ${innhold.data.length}${innhold.pakket ? ' /Filter /FlateDecode' : ''} >>\nstream\n`,
    ),
    innhold.data,
    ascii('\nendstream'),
  ])
}

/** Om fargen bare dekker delvis, se `Farge.dekning`. */
const delvis = (f: Farge): boolean => f.dekning !== undefined && f.dekning < 1

/** Navnet på grafikktilstanden med en dekning, i hele prosent: `D45`. */
const dekningsnavn = (dekning: number): string => `D${Math.round(Math.max(0, dekning) * 100)}`

/** Tegneoperasjonene for sida, som tekst. Se `sidedeler`. */
export function sideinnhold(liste: Tegneliste, farger: Farge[], side: Sideoppsett): string[] {
  return sidedeler(liste, farger, side).side
}

/** Minste lag som får sin egen strøm når sidene skal dele det, i tegn. */
const MINSTE_STRØM = 4000

/**
 * Segmentene til en side som strømmer: alle i én når det bare er én side,
 * ellers hvert store lag for seg, så andre sider kan vise til det samme. De
 * små slås sammen med dem ved siden av.
 */
function strømmer(segmenter: readonly (readonly string[])[], delt: boolean): (readonly string[])[] {
  if (!delt) return [segmenter.flat()]
  const ut: (readonly string[])[] = []
  let små: string[] = []
  const avslutt = () => {
    if (små.length > 0) ut.push(små)
    små = []
  }
  for (const s of segmenter) {
    let lengde = 0
    for (const b of s) if ((lengde += b.length) >= MINSTE_STRØM) break
    if (lengde < MINSTE_STRØM) {
      for (const b of s) små.push(b)
      continue
    }
    avslutt()
    ut.push(s)
  }
  avslutt()
  return ut
}

/**
 * Lagene som alt er skrevet ut, på den første formen i dem. Kartet under hver
 * løype kopieres fra det samme mellomlageret, så formene er de samme.
 */
type Lagminne = Map<Primitiv, { lag: readonly Primitiv[]; farge: string; biter: string[] }[]>

/**
 * Tegneoperasjonene for sida, og for hver gruppe av farger som blandes.
 *
 * Returnerer biter framfor én streng: et helt kart blir titalls megabyte før
 * pakking, og en så lang streng bygget ved å lime sammen er både treg og, i
 * noen nettlesere, for lang til å finnes.
 *
 * En farge som blandes, tegnes i en egen gruppe som så blandes med kartet som
 * ett bilde. Uten gruppa ville lilla også blandes med seg selv: der et strekk
 * krysser en ring, ville krysset blitt mørkere enn resten.
 */
export function sidedeler(
  liste: Tegneliste,
  farger: Farge[],
  side: Sideoppsett,
  /**
   * Når flere tegnelister deler ett ark: første ledige gruppenummer, og
   * bildene arket har fra før — nye legges til der.
   */
  fra?: { gruppe: number; bilder: Bilde[] },
): { side: string[]; grupper: string[][]; bilder: Bilde[] } {
  const { segmenter, grupper, bilder } = sidesegmenter(liste, farger, side, fra)
  return { side: segmenter.flat(), grupper, bilder }
}

/**
 * Som `sidedeler`, med tegneoperasjonene delt der en ny farge begynner. Et lag
 * som er likt et i `minne`, er den samme rekka med biter.
 */
function sidesegmenter(
  liste: Tegneliste,
  farger: Farge[],
  side: Sideoppsett,
  fra?: { gruppe: number; bilder: Bilde[] },
  minne?: Lagminne,
): { segmenter: string[][]; grupper: string[][]; bilder: Bilde[] } {
  let ut: string[] = []
  const segmenter: string[][] = [ut]
  const grupper: string[][] = []
  const bilder: Bilde[] = fra?.bilder ?? []
  const k = side.forstørrelse * PT
  const u = side.utsnitt

  // Alt etter dette er i kart-millimeter, med y oppover som i kartet. PDF har
  // også y oppover, så ingenting skal speiles.
  ut.push(
    'q\n',
    `${GJÆRINGSGRENSE} M\n`,
    `${tall(k)} 0 0 ${tall(k)} ${tall(side.x * PT - u.minX * k)} ${tall(side.y * PT - u.minY * k)} cm\n`,
    `${tall(u.minX)} ${tall(u.minY)} ${tall(u.maxX - u.minX)} ${tall(u.maxY - u.minY)} re W n\n`,
  )

  // Nederst i fargetabellen først: det som tegnes sist, ligger øverst.
  const rekkefølge = [...farger].sort((a, b) => b.orden - a.orden)
  for (const farge of rekkefølge) {
    const lag = liste.lag.get(farge.nummer)
    if (!lag || lag.length === 0) continue
    const [c, m, y, s] = farge.cmyk
    const cmyk = `${tall(c)} ${tall(m)} ${tall(y)} ${tall(s)}`
    // Gråtoner, hvitt og svart er trykkfarger uansett.
    const somRgb = farge.skjermfarge && (c > 0 || m > 0 || y > 0)
    const rgb = [c, m, y].map((v) => tall((1 - v) * (1 - s))).join(' ')
    if (farge.blandes || delvis(farge)) {
      const gruppe = [`${GJÆRINGSGRENSE} M\n`, `${cmyk} k ${cmyk} K\n`]
      skrivLag(lag, gruppe, bilder)
      // Multiplisering er det trykkfarge gjør: fargen legger seg til det som
      // er der, og kan bare gjøre det mørkere.
      const tilstand = `${farge.blandes ? '/Bland gs ' : ''}${delvis(farge) ? `/${dekningsnavn(farge.dekning!)} gs ` : ''}`
      ut.push(`q ${tilstand}/G${(fra?.gruppe ?? 0) + grupper.length} Do Q\n`)
      grupper.push(gruppe)
    } else {
      const fargevalg = somRgb ? `${rgb} rg ${rgb} RG\n` : `${cmyk} k ${cmyk} K\n`
      const kjente = minne?.get(lag[0]!)
      const kjent = kjente?.find(
        (k) => k.farge === fargevalg && k.lag.length === lag.length && k.lag.every((p, i) => p === lag[i]),
      )
      if (kjent) {
        segmenter.push(kjent.biter, (ut = []))
        continue
      }
      const biter = [fargevalg]
      const før = bilder.length
      skrivLag(lag, biter, bilder)
      segmenter.push(biter, (ut = []))
      // Bildene har numre på sida, så et lag med dem er sidas eget.
      if (minne && bilder.length === før) {
        const nytt = { lag: [...lag], farge: fargevalg, biter }
        if (kjente) kjente.push(nytt)
        else minne.set(lag[0]!, [nytt])
      }
    }
  }

  ut.push('Q\n')
  return { segmenter, grupper, bilder }
}

/** Strekstilen leseren står i, så den bare settes når den endrer seg. */
interface Tilstand {
  bredde: number
  ende: number
  hjørne: number
}

function skrivLag(lag: Primitiv[], ut: string[], bilder: Bilde[], tilstand?: Tilstand): void {
  const t = tilstand ?? { bredde: -1, ende: -1, hjørne: -1 }
  // Streker i samme stil samles i én bane og tegnes med ett strøk. Det er
  // trygt fordi alt i laget har samme farge: rekkefølgen dem imellom synes ikke.
  let åpenStrek = false
  const avslutt = () => {
    if (åpenStrek) ut.push('S\n')
    åpenStrek = false
  }

  for (const p of lag) {
    if (p.t === 'strek') {
      if (p.bredde !== t.bredde || p.ende !== t.ende || p.hjørne !== t.hjørne) {
        avslutt()
        if (p.bredde !== t.bredde) ut.push(`${tall(p.bredde)} w\n`)
        if (p.ende !== t.ende) ut.push(`${p.ende} J\n`)
        if (p.hjørne !== t.hjørne) ut.push(`${p.hjørne} j\n`)
        t.bredde = p.bredde
        t.ende = p.ende
        t.hjørne = p.hjørne
      }
      skrivBane(p.bane, ut)
      åpenStrek = true
      continue
    }
    avslutt()
    if (p.t === 'fyll') {
      skrivBane(p.bane, ut)
      ut.push(p.jevnOdde ? 'f*\n' : 'f\n')
    } else if (p.t === 'klipp') {
      // q og Q rammer inn klippingen, og setter samtidig strekstilen tilbake
      // til det den var. Innholdet får derfor sin egen tilstand.
      ut.push('q\n')
      skrivBane(p.klipp, ut)
      ut.push('W* n\n')
      skrivLag(p.innhold, ut, bilder, { ...t })
      ut.push('Q\n')
    } else if (p.t === 'bilde') {
      // Et bilde fyller enhetskvadratet; matrisa strekker det ut til plassen sin.
      const m = p.matrise ?? [p.bredde, 0, 0, p.høyde, p.x, p.y]
      ut.push(`q ${m.map(tall).join(' ')} cm /B${bilder.length} Do Q\n`)
      bilder.push(p)
    } else {
      if (p.omriss) {
        // Et omriss er tekst tegnet som strek: runde hjørner, så spissene i
        // sifrene ikke stikker ut. Stilen er endret når teksten er skrevet.
        ut.push(`${tall(p.omriss)} w 1 j 1 J\n`)
        t.bredde = p.omriss
        t.hjørne = 1
        t.ende = 1
      }
      skrivTekst(p, ut)
    }
  }
  avslutt()
}

function skrivBane(bane: Bane, ut: string[]): void {
  const deler: string[] = []
  let i = 0
  while (i < bane.length) {
    const op = bane[i++]!
    if (op === FLYTT) {
      deler.push(`${tall(bane[i]!)} ${tall(bane[i + 1]!)} m`)
      i += 2
    } else if (op === LINJE) {
      deler.push(`${tall(bane[i]!)} ${tall(bane[i + 1]!)} l`)
      i += 2
    } else if (op === KURVE) {
      deler.push(
        `${tall(bane[i]!)} ${tall(bane[i + 1]!)} ${tall(bane[i + 2]!)} ${tall(bane[i + 3]!)} ${tall(bane[i + 4]!)} ${tall(bane[i + 5]!)} c`,
      )
      i += 6
    } else {
      deler.push('h')
    }
  }
  deler.push('')
  ut.push(deler.join('\n'))
}

function skrivTekst(p: Tekst, ut: string[]): void {
  const cos = Math.cos(p.vinkel)
  const sin = Math.sin(p.vinkel)
  const fontnavn = p.fet ? (p.kursiv ? 'F4' : 'F2') : p.kursiv ? 'F3' : 'F1'
  // Tegnemåte 1 er strek uten fyll. Den er en del av grafikktilstanden, og
  // settes tilbake til vanlig fylt tekst (0) før teksten avsluttes.
  // Bokstav- og ordrommet (Tc, Tw) står i tekstrommet, der skriften er 1
  // høy: millimeterne deles på skriftstørrelsen. Tw gjelder bare byte 32,
  // som er mellomrommet i WinAnsi. Begge er en del av grafikktilstanden, og
  // settes tilbake etterpå, som tegnemåten.
  // En smal skrift er Helvetica trykket sammen på tvers i tekstmatrisa, så
  // rommet deles også på smalheten.
  const smal = p.smal ?? 1
  if (!(p.størrelse > 0 && smal > 0)) return
  const tc = (p.bokstavrom ?? 0) / (p.størrelse * smal)
  const tw = (p.ordrom ?? 0) / (p.størrelse * smal)
  const rom = `${tc ? ` ${tall4(tc)} Tc` : ''}${tw ? ` ${tall4(tw)} Tw` : ''}`
  ut.push(`BT /${fontnavn} 1 Tf${p.omriss ? ' 1 Tr' : ''}${rom}\n`)
  p.linjer.forEach((linje, i) => {
    const bredde = linjebredde(linje, p)
    const langs = p.juster === 'midt' ? -bredde / 2 : p.juster === 'høyre' ? -bredde : 0
    const ned = -i * p.linjeavstand
    const x = p.x + langs * cos - ned * sin
    const y = p.y + langs * sin + ned * cos
    // Skriftstørrelsen ligger i matrisa, sammen med dreiningen.
    ut.push(
      `${tall4(cos * p.størrelse * smal)} ${tall4(sin * p.størrelse * smal)} ${tall4(-sin * p.størrelse)} ${tall4(cos * p.størrelse)} ${tall(x)} ${tall(y)} Tm ${pdfStreng(linje)} Tj\n`,
    )
  })
  ut.push(`${p.omriss ? '0 Tr ' : ''}${tc ? '0 Tc ' : ''}${tw ? '0 Tw ' : ''}ET\n`)
}

// --- Tekst og skrift --------------------------------------------------------

/** Tegnene som ligger et annet sted i WinAnsi enn i Unicode. */
const WINANSI: Record<string, number> = {
  '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87,
  'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91,
  '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98,
  '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f,
}

/**
 * En tekst som PDF-streng i WinAnsi.
 *
 * Alt utenfor ASCII skrives som oktalkoder, så sideinnholdet er ren ASCII og
 * kan gjøres om til bytes uten å tenke på tegnsett.
 */
export function pdfStreng(tekst: string): string {
  let ut = '('
  for (const tegn of tekst) {
    const kode = WINANSI[tegn] ?? tegn.charCodeAt(0)
    if (tegn === '(' || tegn === ')' || tegn === '\\') ut += `\\${tegn}`
    else if (kode >= 32 && kode < 127) ut += tegn
    else if (kode >= 128 && kode <= 255) ut += `\\${kode.toString(8).padStart(3, '0')}`
    else ut += '?'
  }
  return `${ut})`
}

function font(navn: string): Uint8Array {
  return ascii(`<< /Type /Font /Subtype /Type1 /BaseFont /${navn} /Encoding /WinAnsiEncoding >>`)
}

function utf16Heks(tekst: string): string {
  let heks = 'FEFF'
  for (let i = 0; i < tekst.length; i++) {
    heks += tekst.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase()
  }
  return `<${heks}>`
}

// --- Tall og bytes ----------------------------------------------------------

/**
 * Et tall med tre desimaler. I kart-millimeter er det en tusendels millimeter,
 * finere enn noen skriver, og et siffer mindre per koordinat merkes godt på
 * filstørrelsen når det er en million av dem.
 */
export function tall(v: number): string {
  const avrundet = Math.round(v * 1000) / 1000
  return Object.is(avrundet, -0) ? '0' : String(avrundet)
}

/** Fire desimaler, til tekstmatrisa: en dreining tåler ikke like grov avrunding. */
function tall4(v: number): string {
  const avrundet = Math.round(v * 10000) / 10000
  return Object.is(avrundet, -0) ? '0' : String(avrundet)
}

function ascii(innhold: string): Uint8Array {
  const ut = new Uint8Array(innhold.length)
  for (let i = 0; i < innhold.length; i++) ut[i] = innhold.charCodeAt(i) & 0xff
  return ut
}

function tekstbytes(biter: readonly string[]): Uint8Array {
  let lengde = 0
  for (const b of biter) lengde += b.length
  const ut = new Uint8Array(lengde)
  let pos = 0
  for (const b of biter) {
    for (let i = 0; i < b.length; i++) ut[pos++] = b.charCodeAt(i)
  }
  return ut
}

function slåSammen(deler: Uint8Array[]): Uint8Array {
  let lengde = 0
  for (const d of deler) lengde += d.length
  const ut = new Uint8Array(lengde)
  let pos = 0
  for (const d of deler) {
    ut.set(d, pos)
    pos += d.length
  }
  return ut
}

/**
 * Pakker sideinnholdet med deflate.
 *
 * Tegneoperasjoner er tall og mellomrom og pakkes til en femtedel. Nettleseren
 * har pakkingen innebygd; finnes den ikke, skrives innholdet upakket — fila blir
 * større, men like riktig.
 */
async function pakk(data: Uint8Array): Promise<{ data: Uint8Array; pakket: boolean }> {
  if (typeof CompressionStream === 'undefined') return { data, pakket: false }
  const strøm = new CompressionStream('deflate')
  const skriver = strøm.writable.getWriter()
  // Skrivingen venter på at noen leser, så de to må gå samtidig.
  const skrevet = skriver.write(data as Uint8Array<ArrayBuffer>).then(() => skriver.close())
  const leser = strøm.readable.getReader()
  const deler: Uint8Array[] = []
  for (;;) {
    const { done, value } = await leser.read()
    if (done) break
    deler.push(value)
  }
  await skrevet
  return { data: slåSammen(deler), pakket: true }
}

/**
 * Setter objektene sammen til en fil, med kryssreferansetabellen som forteller
 * hvor hvert objekt begynner. Objekt 1 er katalogen og objekt 5 dokumentinfoen.
 */
function settSammen(objekter: Uint8Array[]): Uint8Array {
  const deler: Uint8Array[] = []
  const forskyvninger: number[] = []
  let lengde = 0
  const legg = (del: Uint8Array) => {
    deler.push(del)
    lengde += del.length
  }

  legg(ascii('%PDF-1.4\n'))
  // Et binært merke i kommentaren sier at fila ikke er ren tekst.
  legg(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]))

  objekter.forEach((objekt, i) => {
    forskyvninger.push(lengde)
    legg(ascii(`${i + 1} 0 obj\n`))
    legg(objekt)
    legg(ascii('\nendobj\n'))
  })

  const xref = lengde
  const antall = objekter.length + 1
  const linjer = ['xref', `0 ${antall}`, '0000000000 65535 f ']
  for (const f of forskyvninger) linjer.push(`${String(f).padStart(10, '0')} 00000 n `)
  legg(ascii(`${linjer.join('\n')}\n`))
  legg(ascii(`trailer\n<< /Size ${antall} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`))
  return slåSammen(deler)
}
