/**
 * Hvor postnummeret skal stå rundt postringen.
 *
 * På et trykt løypekart flytter løypeleggeren nummeret rundt ringen for hånd,
 * slik at det ikke legger seg over noe som betyr noe. Appen tegner påtrykket
 * selv, og må gjøre det samme valget: står to poster tett, havner ellers koden
 * til den ene midt oppå ringen til den andre — og da ser det ut som ringen ikke
 * er der.
 *
 * Først og fremst regnes de andre symbolene inn. Det er dem det gjør mest skade
 * å dekke: en postring ingen ser, er en post ingen setter ut. Når kartet under
 * er kjent (`Bakgrunn`, fra `lib/kartmorke.ts`), teller også hvor mørkt det er
 * der nummeret ville stått: blandet med kartet forsvinner lilla i svart og mørkt
 * grønt. Mørket velger bare mellom plasser som ellers er gode — nummeret
 * skyves heller litt ut fra ringen eller nærmere den enn inn i en annen ring,
 * et annet nummer eller et strekk.
 *
 * Målene tas som argumenter framfor å hentes fra kartnormen her, slik at samme
 * regnestykke kan gjøres både i kartfilas millimeter — der postene ligger — og
 * i normens egne, som er rommet symbolet tegnes i.
 */

/** Et punkt i kartets mål (samme rom som ringene). */
export interface Nummerpunkt {
  x: number
  y: number
}

/** Et symbol nummeret må holde seg unna, med radius i samme mål som x og y. */
export interface Ring {
  id: string
  x: number
  y: number
  r: number
}

/**
 * Et stykke av en forbindelseslinje i løypa, i samme mål som ringene.
 *
 * `fraId` og `tilId` oppgir hvilke poster stykket henger direkte fast i, slik
 * at egne strekk inn og ut av posten kan skilles fra forbindelsesstreker mellom
 * andre poster. Utelates de, regnes stykket som en forbindelsesstrek mellom
 * andre poster.
 */
export interface Strekkstykke {
  fra: Nummerpunkt
  til: Nummerpunkt
  fraId?: string
  tilId?: string
}

/** Plassen et nummer tar, målt fra midten av teksten. */
export interface Boks {
  bredde: number
  høyde: number
}

export interface Nummerplass {
  /** Retningen fra ringens senter, i grader mot klokka fra øst. */
  vinkel: number
  /** Fra ringens senter til nummerets senter, i samme mål som ringen. */
  avstand: number
  /**
   * Symbolene nummeret fortsatt dekker.
   *
   * Tom når det fant en ledig retning. Er den ikke tom, sto postene så tett at
   * ingen retning var fri, og den som viser nummeret må ta stilling til det.
   */
  dekker: string[]
}

/**
 * Retningene nummeret kan stå i, i den rekkefølgen de forsøkes.
 *
 * Grader mot klokka fra øst, i kartets koordinater — der y peker oppover.
 * Nordøst først, fordi det er der nummeret står når ingenting er i veien, og et
 * kart der de fleste numrene står likt er lettere å lese enn et der hvert
 * nummer har funnet sin egen plass. De skrå retningene kommer før de rette: på
 * skrå er nummeret lengst unna både ringen og strekket inn og ut av den.
 *
 * Rekkefølgen er fast, ikke «den retningen med mest luft». Et nummer som
 * flytter seg litt hver gang noe annet endrer seg, er vanskeligere å følge enn
 * et som står der det alltid har stått.
 */
export const NUMMERVINKLER = [45, 135, -45, -135, 90, -90, 0, 180]

/**
 * Sifrenes høyde som andel av skriftstørrelsen, i Helvetica og Arial.
 *
 * Normen oppgir nummerets høyde som høyden på sifrene (4,0 mm i ISOM), ikke
 * skriftstørrelsen. Skriften må derfor være omtrent 1,4 ganger så stor.
 */
export const SIFFERHØYDE = 0.716

/**
 * Et siffers bredde som andel av skriftstørrelsen. Alle sifre er like brede i
 * Helvetica og Arial (0,556); litt rundet opp, så et nummer heller står et
 * hår for langt unna enn borti ringen.
 */
const SIFFERBREDDE = 0.58

/**
 * Lufta mellom ringens ytterkant og nummeret, som andel av sifferhøyden.
 *
 * Normen målsetter ikke avstanden; den sier bare at nummeret skal stå nær
 * ringen. Purple Pen holder 1,825 mm luft ved 4,0 mm sifre
 * (`controlNumberCircleDistance`), og det er bildet løypeleggerne kjenner.
 * Lufta holdes lik rundt hele ringen og for ethvert antall sifre — det er den
 * øyet leser, ikke avstanden mellom midtpunktene.
 */
export const NUMMERLUFT_ANDEL = 1.825 / 4

/**
 * Postkodene på et kart over alle poster står mindre enn løypenumrene.
 *
 * Normens nummerhøyde er laget for en løype, der hver ring har ett nummer og
 * naboene er få. Vises alle postene samtidig, står ringene tett, og koder i
 * full størrelse fyller kartet og kommer borti naboringene — da blir det tvil
 * om hvilken kode som hører til hvilken ring.
 */
export const KODEANDEL = 0.7

/** Skriftstørrelsen som gir sifre i den høyden normen oppgir. */
export function nummerSkrift(sifferhøyde: number): number {
  return sifferhøyde / SIFFERHØYDE
}

/** Lufta mellom ringens strek og nummeret, i samme mål som skriften. */
export function nummerLuft(skrift: number): number {
  return skrift * SIFFERHØYDE * NUMMERLUFT_ANDEL
}

/** Plassen koden tar, med skriftstørrelsen oppgitt i samme mål som kartet. */
export function nummerBoks(label: string, skrift: number): Boks {
  return {
    bredde: skrift * SIFFERBREDDE * Math.max(label.length, 1),
    høyde: skrift * SIFFERHØYDE,
  }
}

/**
 * Fra ringens senter til nummerets senter, når nummeret står i retningen
 * `vinkel` og det skal være `luft` mellom ringen og nærmeste kant av nummeret.
 *
 * Avstanden mellom midtpunktene kan ikke være fast: et tosifret nummer er
 * dobbelt så bredt som høyt, og står det til siden for ringen, ville det kommet
 * nesten borti den, mens det på skrå ville stått langt unna. `radius` er til
 * ytterkanten av ringens strek.
 */
export function nummerAvstand(radius: number, boks: Boks, vinkel: number, luft: number): number {
  const rad = (vinkel * Math.PI) / 180
  const ux = Math.cos(rad)
  const uy = Math.sin(rad)
  const mål = radius + luft
  // Nærmeste punkt i boksen til ringens senter, når boksen står i avstand t.
  const nærmest = (t: number) =>
    Math.hypot(
      Math.max(Math.abs(t * ux) - boks.bredde / 2, 0),
      Math.max(Math.abs(t * uy) - boks.høyde / 2, 0),
    )
  let lav = 0
  let høy = mål + boks.bredde + boks.høyde
  for (let i = 0; i < 40; i++) {
    const midt = (lav + høy) / 2
    if (nærmest(midt) < mål) lav = midt
    else høy = midt
  }
  return høy
}

/**
 * Retningen nummeret skal stå i, og hva det eventuelt fortsatt dekker.
 *
 * Uten løype (verken naboer eller strekk) prøves de faste retningene i
 * `NUMMERVINKLER` i rekkefølge, slik at et kart over alle poster står rolig
 * og ensartet.
 *
 * I en løype vurderes retninger hele veien rundt ringen — inkludert midt i
 * hver vinkelsektor mellom strekkene inn og ut av posten — mot en samlet
 * kostnad: overlapp mot ringer, andre numre og strekk straffes hardest; deretter
 * liten klaring til forbindelsesstreker mellom andre poster, egne strekk, andre
 * ringer og andre numre; og først når flere retninger er helt frie avgjør
 * sektorbredde (ofte yttersvingen), symmetri mellom egne strekk og nordøst.
 * Dermed kan nummeret vike til siden eller inn i svingen når yttersvingen
 * kommer for nærme et annet strekk eller en annen post.
 */
export function velgNummerplass(
  eier: Ring,
  boks: Boks,
  /** Lufta mellom ringen og nummeret, se `nummerLuft`. */
  luft: number,
  andre: Ring[],
  /**
   * Retningspunkter langs strekkene inn og ut av posten (nabopost eller første
   * knekkpunkt). Brukes til å finne åpne sektorer rundt ringen og som egne
   * strekk når `strekk` ikke er oppgitt.
   */
  naboer: Nummerpunkt[] = [],
  /**
   * Numre som alt står på kartet. Det nye skal holde minst ett siffers bredde
   * unna dem, så to numre ikke leses som ett («5» og «1» som «51»).
   */
  numre: Nummerboks[] = [],
  /**
   * Forbindelsesstreker i løypa som nummeret skal holde seg unna — både egne
   * strekk og strekk mellom andre poster.
   */
  strekk: Strekkstykke[] = [],
): Nummerplass {
  if (naboer.length === 0 && strekk.length === 0) {
    return velgUtenLøype(eier, boks, luft, andre, numre)
  }

  const h = Math.max(boks.høyde, 1e-6)
  const effektiveStrekk = strekk.length > 0 ? strekk : egneStrekkFraNaboer(eier, naboer)
  const kandidater = lagKandidater(eier, boks, luft, andre, naboer, numre, effektiveStrekk, h)

  let beste = kandidater[0]!
  for (let i = 1; i < kandidater.length; i++) {
    const k = kandidater[i]!
    if (k.kostnad < beste.kostnad) beste = k
  }
  return { vinkel: beste.vinkel, avstand: beste.avstand, dekker: beste.dekker }
}

/** Uten løype: første ledige retning i `NUMMERVINKLER`, ellers den som dekker minst. */
function velgUtenLøype(
  eier: Ring,
  boks: Boks,
  luft: number,
  andre: Ring[],
  numre: Nummerboks[],
): Nummerplass {
  const mellomrom = boks.høyde * (SIFFERBREDDE / SIFFERHØYDE)
  let beste: Nummerplass | undefined
  let besteKlaring = -Infinity

  for (const vinkel of NUMMERVINKLER) {
    const avstand = nummerAvstand(eier.r, boks, vinkel, luft)
    const rad = (vinkel * Math.PI) / 180
    const x = eier.x + avstand * Math.cos(rad)
    const y = eier.y + avstand * Math.sin(rad)

    const dekker: string[] = []
    let minste = Infinity
    for (const ring of andre) {
      const fri = klaring(x, y, boks, ring)
      if (fri < 0) dekker.push(ring.id)
      minste = Math.min(minste, fri)
    }
    for (const annet of numre) {
      minste = Math.min(minste, boksklaring(x, y, boks, annet) - mellomrom)
    }

    if (minste >= 0) return { vinkel, avstand, dekker: [] }
    if (minste > besteKlaring) {
      besteKlaring = minste
      beste = { vinkel, avstand, dekker }
    }
  }

  const første = NUMMERVINKLER[0]!
  return beste ?? { vinkel: første, avstand: nummerAvstand(eier.r, boks, første, luft), dekker: [] }
}

/**
 * Hvor mørkt kartet er i en boks (kart-millimeter), fra 0 for hvitt papir til
 * 1 for helt svart, se `lib/kartmorke.ts`.
 */
export type Bakgrunn = (minX: number, minY: number, maxX: number, maxY: number) => number

/**
 * Hvor mye et helt mørkt underlag koster. Retningsvalget koster opptil 7, en
 * ring eller et strekk tett inntil 40 og mer, og overlapp tusen: mørket skal
 * velge mellom gode plasser, aldri presse et nummer inn i noe annet.
 */
const TERRENGVEKT = 28

/** Under dette mørket er det ingen grunn til å prøve andre avstander. */
const MØRKE_UTEN_BETYDNING = 0.12

interface Kandidat {
  vinkel: number
  avstand: number
  x: number
  y: number
  dekker: string[]
  /** Kostnaden mot alt som ligger fast: ringer, strekk, faste numre og retning. */
  kostnad: number
}

interface Sektor {
  fra: number
  til: number
  bredde: number
  midt: number
}

/**
 * Bygger de åpne vinkelsektorene mellom strekkene inn og ut av en post.
 *
 * To strekk gir to sektorer (yttersving og innersving, eller to halve på et
 * rett strekk); en sommerfuglpost med fire strekk gir fire sektorer.
 */
function sektorer(eier: Nummerpunkt, naboer: Nummerpunkt[]): Sektor[] {
  const stråler: number[] = []
  for (const n of naboer) {
    const d = Math.hypot(n.x - eier.x, n.y - eier.y)
    if (d > 1e-9) stråler.push((Math.atan2(n.y - eier.y, n.x - eier.x) * 180) / Math.PI)
  }
  if (stråler.length === 0) return []
  stråler.sort((a, b) => a - b)

  const unike: number[] = []
  for (const r of stråler) {
    if (unike.length === 0 || Math.abs(r - unike[unike.length - 1]!) > 1) unike.push(r)
  }
  if (unike.length > 1 && 360 - (unike[unike.length - 1]! - unike[0]!) <= 1) unike.pop()

  const ut: Sektor[] = []
  for (let i = 0; i < unike.length; i++) {
    const fra = unike[i]!
    const til = i + 1 < unike.length ? unike[i + 1]! : unike[0]! + 360
    const bredde = til - fra
    ut.push({ fra, til, bredde, midt: normaliser(fra + bredde / 2) })
  }
  return ut
}

function finnSektor(vinkel: number, seks: Sektor[]): Sektor {
  for (const s of seks) {
    const d = (((vinkel - s.fra) % 360) + 360) % 360
    if (d <= s.bredde + 1e-6) return s
  }
  return seks[0]!
}

/** Kandidatvinkler rundt ringen: midt i hver åpen sektor, pluss hvert 15. grad. */
function kandidatvinkler(seks: Sektor[]): number[] {
  const rå: number[] = seks.map((s) => s.midt)
  for (let v = 0; v < 360; v += 15) rå.push(normaliser(v))
  const vinkler: number[] = []
  for (const v of rå) {
    if (!vinkler.some((u) => vinkelavstand(u, v) < 0.5)) vinkler.push(v)
  }
  return vinkler
}

/**
 * Når bare `naboer` er oppgitt (uten eksplisitte strekk), brukes linjene fra
 * kanten av postens egen ring ut til hver nabo som egne strekk.
 */
function egneStrekkFraNaboer(eier: Ring, naboer: Nummerpunkt[]): Strekkstykke[] {
  const ut: Strekkstykke[] = []
  for (const n of naboer) {
    const d = Math.hypot(n.x - eier.x, n.y - eier.y)
    if (d <= eier.r + 1e-6) continue
    ut.push({
      fra: {
        x: eier.x + ((n.x - eier.x) / d) * eier.r,
        y: eier.y + ((n.y - eier.y) / d) * eier.r,
      },
      til: n,
      fraId: eier.id,
    })
  }
  return ut
}

/** Evaluerer alle kandidatvinkler for én post mot ringer, strekk og faste numre. */
function lagKandidater(
  eier: Ring,
  boks: Boks,
  luft: number,
  andre: Ring[],
  naboer: Nummerpunkt[],
  numre: Nummerboks[],
  strekk: Strekkstykke[],
  h: number,
  bakgrunn?: Bakgrunn,
): Kandidat[] {
  // Alle terskler er skalert etter sifferhøyden `h`, slik at samme avveining
  // gjelder i 1:15 000, 1:4 000 og egendefinerte symbolstørrelser.
  const strekHalv = h * 0.05
  // Et nummer bør holde minst like mye luft til en annen ring som til sin egen,
  // ellers er det vanskelig å se hvilken ring det hører til.
  const ringGrense = Math.max(luft, h * 0.5)
  const ringKomfort = ringGrense + h * 0.5
  // Forbindelsesstreker mellom andre poster skal ha god luft rundt seg;
  // egne strekk inn og ut av posten kan ligge ørlite nærmere (f.eks. i en
  // 90-graders innersving) uten at det blir tvil om tilhørighet.
  const andreStrekkGrense = Math.max(luft * 1.2, h * 0.7)
  const andreStrekkKomfort = andreStrekkGrense + h * 0.55
  const egetStrekkGrense = Math.max(luft * 0.9, h * 0.5)
  const egetStrekkKomfort = egetStrekkGrense + h * 0.6

  const seks = sektorer(eier, naboer)
  const vinkler = kandidatvinkler(seks)
  const ut: Kandidat[] = []

  // Mørket rundt sifrene teller med: lilla blandet med kartet er vanskelig å
  // lese også når bare kanten av nummeret ligger i svart eller mørkt grønt.
  const kant = h * 0.1
  const mørke = (x: number, y: number) =>
    bakgrunn
      ? bakgrunn(
          x - boks.bredde / 2 - kant,
          y - boks.høyde / 2 - kant,
          x + boks.bredde / 2 + kant,
          y + boks.høyde / 2 + kant,
        )
      : 0

  for (const vinkel of vinkler) {
    const avstand = nummerAvstand(eier.r, boks, vinkel, luft)
    const rad = (vinkel * Math.PI) / 180
    ut.push(vurder(vinkel, avstand, 0))
    if (!bakgrunn) continue
    // Ligger nummeret mørkt, prøves det også litt lenger ut og litt nærmere
    // ringen i samme retning, før det må over på en annen side. Et nummer
    // som står litt lenger ut, er lettere å følge enn ett som har flyttet seg
    // rundt ringen — men det koster litt, så det skjer bare når det hjelper.
    const her = mørke(eier.x + avstand * Math.cos(rad), eier.y + avstand * Math.sin(rad))
    if (her < MØRKE_UTEN_BETYDNING) continue
    ut.push(vurder(vinkel, nummerAvstand(eier.r, boks, vinkel, luft * 0.45), 2.5))
    ut.push(vurder(vinkel, avstand + h * 0.4, 1.5))
    ut.push(vurder(vinkel, avstand + h * 0.8, 4))
  }

  return ut

  function vurder(vinkel: number, avstand: number, tillegg: number): Kandidat {
    const rad = (vinkel * Math.PI) / 180
    const x = eier.x + avstand * Math.cos(rad)
    const y = eier.y + avstand * Math.sin(rad)

    const dekker: string[] = []
    let kostnad = tillegg

    // Hvor nær nummeret står sin egen ring. Står det nesten like nær en annen,
    // kan det leses som den andres — det er verre enn å stå litt trangt.
    const egen = Math.max(klaring(x, y, boks, eier), 0)
    const entydig = egen * 2 + h * 0.6

    for (const ring of andre) {
      const fri = klaring(x, y, boks, ring)
      if (fri < entydig) {
        const d = (entydig - Math.max(fri, 0)) / entydig
        kostnad += 150 * d * d + 30 * d + 8
      }
      if (fri < 0) {
        dekker.push(ring.id)
        kostnad += 1000 + (-fri / h) * 1000
      } else if (fri < ringGrense) {
        const d = (ringGrense - fri) / ringGrense
        kostnad += 200 * d * d + 40 * d + 6
      } else if (fri < ringKomfort) {
        const d = (ringKomfort - fri) / (ringKomfort - ringGrense)
        kostnad += 6 * d * d
      }
    }

    for (const annet of numre) {
      kostnad += nummerKostnad(x, y, boks, annet, h)
    }

    for (const s of strekk) {
      const eget = s.fraId === eier.id || s.tilId === eier.id
      const fri = segmentklaring(x, y, boks, s.fra, s.til)
      if (fri < strekHalv) {
        const grunn = eget ? 600 : 700
        kostnad += grunn + ((strekHalv - fri) / h) * grunn
      } else if (eget) {
        if (fri < egetStrekkGrense) {
          const d = (egetStrekkGrense - fri) / (egetStrekkGrense - strekHalv)
          kostnad += 160 * d * d + 35 * d + 6
        } else if (fri < egetStrekkKomfort) {
          const d = (egetStrekkKomfort - fri) / (egetStrekkKomfort - egetStrekkGrense)
          kostnad += 6 * d * d
        }
      } else {
        if (fri < andreStrekkGrense) {
          const d = (andreStrekkGrense - fri) / (andreStrekkGrense - strekHalv)
          kostnad += 180 * d * d + 40 * d + 10
        } else if (fri < andreStrekkKomfort) {
          const d = (andreStrekkKomfort - fri) / (andreStrekkKomfort - andreStrekkGrense)
          kostnad += 10 * d * d
        }
      }
    }

    // Retningspreferanse (lav vekt): bred åpen sektor og midt i sektoren
    // (ofte yttersvingen) foretrekkes når alt annet er fritt, men viker alltid
    // for ringer, andre numre og forbindelsesstreker.
    if (seks.length > 0) {
      const sek = finnSektor(vinkel, seks)
      const avvikMidt =
        sek.bredde > 0 ? Math.min(1, vinkelavstand(vinkel, sek.midt) / (sek.bredde / 2)) : 0
      kostnad += 3.0 * ((360 - sek.bredde) / 360) + 3.0 * avvikMidt
    }
    kostnad += 0.9 * (vinkelavstand(vinkel, NUMMERVINKLER[0]!) / 180)
    // Uten løype står numrene helst i de faste retningene, i fast rekkefølge,
    // så et kart over alle poster ser ensartet ut der det er plass.
    if (seks.length === 0) {
      const fast = NUMMERVINKLER.findIndex((v) => vinkelavstand(v, vinkel) < 0.5)
      kostnad += fast < 0 ? 2 : fast * 0.1
    }

    // Mørkt underlag (lav vekt mot ringer, numre og strekk, men tyngre enn
    // retningen): helt svart under nummeret koster omtrent som å stå tett
    // inntil en annen ring, mørkt grønt som en dårligere retning.
    if (bakgrunn) {
      const m = mørke(x, y)
      kostnad += TERRENGVEKT * (m * m * 0.8 + m * 0.2)
    }

    return { vinkel, avstand, x, y, dekker, kostnad }
  }
}

/** Kostnad for avstand mellom to postnumre: minst ett siffers bredde mellom dem. */
function nummerKostnad(
  x: number,
  y: number,
  boks: Boks,
  annet: Nummerboks,
  h: number,
): number {
  const mellomrom = h * (SIFFERBREDDE / SIFFERHØYDE)
  const komfort = mellomrom + h * 0.3
  const fri = boksklaring(x, y, boks, annet)
  if (fri < 0) return 900 + (-fri / h) * 900
  if (fri < mellomrom) {
    const d = (mellomrom - fri) / mellomrom
    return 250 * d * d + 50 * d + 4
  }
  if (fri < komfort) {
    const d = (komfort - fri) / (komfort - mellomrom)
    return 4 * d * d
  }
  return 0
}

/**
 * Retningen ut av svingen løypa tar i posten, i grader mot klokka fra øst.
 *
 * Summen av retningene til nabopostene peker inn i svingen; nummeret skal
 * motsatt vei. Går løypa rett gjennom posten, er det ingen sving å stå utenfor,
 * og nummeret står på tvers av strekket — på den siden som ligger nærmest
 * nordøst, der numrene ellers står. Uten naboer er det ingen retning å gå etter.
 */
export function yttersving(
  eier: { x: number; y: number },
  naboer: { x: number; y: number }[],
): number | undefined {
  const retninger = naboer.flatMap((n) => {
    const d = Math.hypot(n.x - eier.x, n.y - eier.y)
    return d > 1e-9 ? [{ x: (n.x - eier.x) / d, y: (n.y - eier.y) / d }] : []
  })
  if (retninger.length === 0) return undefined
  const sum = retninger.reduce((s, r) => ({ x: s.x + r.x, y: s.y + r.y }), { x: 0, y: 0 })
  const grader = (x: number, y: number) => (Math.atan2(y, x) * 180) / Math.PI
  if (Math.hypot(sum.x, sum.y) > 0.25) return grader(-sum.x, -sum.y)
  const r = retninger[0]!
  const a = grader(-r.y, r.x)
  const b = grader(r.y, -r.x)
  return vinkelavstand(a, NUMMERVINKLER[0]) <= vinkelavstand(b, NUMMERVINKLER[0]) ? a : b
}

function normaliser(v: number): number {
  const n = ((v + 180) % 360 + 360) % 360 - 180
  return Math.round(n * 1000) / 1000
}

function vinkelavstand(a: number, b: number): number {
  return Math.abs(normaliser(a - b))
}

/**
 * Avstanden fra nummerets boks til ringen, negativ når de overlapper.
 *
 * Boksen mot sirkelen framfor sirkel mot sirkel: en tresifret kode er tre
 * ganger så bred som høy, og en omskrevet sirkel rundt den ville meldt
 * overlapp for naboer nummeret ikke er i nærheten av — og dermed flyttet
 * numrene rundt uten grunn.
 */
function klaring(x: number, y: number, boks: Boks, ring: Ring): number {
  const dx = Math.max(Math.abs(ring.x - x) - boks.bredde / 2, 0)
  const dy = Math.max(Math.abs(ring.y - y) - boks.høyde / 2, 0)
  return Math.hypot(dx, dy) - ring.r
}

/**
 * Avstanden fra nummerets akserettede boks til et linjestykke `a`–`b`.
 *
 * Positiv når linjestykket ligger utenfor boksen; negativ når det krysser
 * boksen (minus den største dybden linjestykket går inn i boksen, slik at et
 * strekk som snitter et hjørne straffes mildere enn ett som skjærer tvers
 * gjennom sifferet).
 */
export function segmentklaring(
  x: number,
  y: number,
  boks: Boks,
  a: Nummerpunkt,
  b: Nummerpunkt,
): number {
  const minX = x - boks.bredde / 2
  const maxX = x + boks.bredde / 2
  const minY = y - boks.høyde / 2
  const maxY = y + boks.høyde / 2

  const dx = b.x - a.x
  const dy = b.y - a.y
  let t0 = 0
  let t1 = 1
  const flater: [number, number][] = [
    [-dx, a.x - minX],
    [dx, maxX - a.x],
    [-dy, a.y - minY],
    [dy, maxY - a.y],
  ]
  let treff = true
  for (const [p, q] of flater) {
    if (Math.abs(p) < 1e-12) {
      if (q < 0) {
        treff = false
        break
      }
    } else {
      const r = q / p
      if (p < 0) t0 = Math.max(t0, r)
      else t1 = Math.min(t1, r)
      if (t0 > t1) {
        treff = false
        break
      }
    }
  }

  if (treff) {
    // Dybden inne i boksen langs [t0, t1] er minimum av fire lineære funksjoner;
    // maksimum oppstår i endepunktene eller der to av dem er like.
    const linjer: [number, number][] = [
      [a.x - minX, dx],
      [maxX - a.x, -dx],
      [a.y - minY, dy],
      [maxY - a.y, -dy],
    ]
    const ts = [t0, t1]
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        const dm = linjer[i]![1] - linjer[j]![1]
        if (Math.abs(dm) > 1e-12) {
          const t = (linjer[j]![0] - linjer[i]![0]) / dm
          if (t > t0 && t < t1) ts.push(t)
        }
      }
    }
    let maksDybde = 0
    for (const t of ts) {
      const px = a.x + t * dx
      const py = a.y + t * dy
      const dybde = Math.min(px - minX, maxX - px, py - minY, maxY - py)
      if (dybde > maksDybde) maksDybde = dybde
    }
    return -maksDybde
  }

  const punktTilBoks = (p: Nummerpunkt) =>
    Math.hypot(
      Math.max(minX - p.x, 0, p.x - maxX),
      Math.max(minY - p.y, 0, p.y - maxY),
    )
  return Math.min(
    punktTilBoks(a),
    punktTilBoks(b),
    punktTilSegment(minX, minY, a, b),
    punktTilSegment(maxX, minY, a, b),
    punktTilSegment(minX, maxY, a, b),
    punktTilSegment(maxX, maxY, a, b),
  )
}

function punktTilSegment(px: number, py: number, a: Nummerpunkt, b: Nummerpunkt): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const l2 = dx * dx + dy * dy
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l2))
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy))
}

/** Et nummer som står på kartet: midten av det, og plassen det tar. */
export interface Nummerboks extends Boks {
  x: number
  y: number
}

/** Avstanden mellom kantene på to numre, negativ når de overlapper. */
function boksklaring(x: number, y: number, boks: Boks, annet: Nummerboks): number {
  const gx = Math.abs(annet.x - x) - (boks.bredde + annet.bredde) / 2
  const gy = Math.abs(annet.y - y) - (boks.høyde + annet.høyde) / 2
  if (gx < 0 && gy < 0) return Math.max(gx, gy)
  return Math.hypot(Math.max(gx, 0), Math.max(gy, 0))
}

/** En post i løypa, slik nummerplasseringen ser den. */
export interface Nummerpost extends Ring {
  /** Nummeret som skal stå ved posten; tomt for start og mål, som bare er i veien. */
  label: string
  /** Postene før og etter i løypa, se `velgNummerplass`. */
  naboer?: Nummerpunkt[]
  /** Nummerets størrelse i forhold til `skrift`, se `KODEANDEL`. 1 når utelatt. */
  skala?: number
}

export interface PlassertNummer extends Nummerplass {
  /** Fra postens senter til midten av nummeret. */
  midt: { x: number; y: number }
}

/**
 * Plasserer numrene i en hel løype samlet.
 *
 * Numre løypeleggeren har flyttet for hånd (`faste`, avstand fra posten), står
 * der de står, og settes først. Deretter plasseres de øvrige: i en løype tas
 * de trangeste postene først (færrest frie retninger), etterfulgt av en
 * finjusteringsrunde slik at to naboposter ikke presser hverandre ut over et
 * strekk eller en ring. Samme funksjon brukes av kartet, PDF-en og
 * løypeleggeren, så de er enige om hvor hvert nummer står. En post som er med
 * to ganger får samlet naboretningene fra alle passeringene.
 */
export function plasserNumre(
  poster: Nummerpost[],
  skrift: number,
  luft: number,
  faste: Record<string, { x: number; y: number }> = {},
  strekk: Strekkstykke[] = [],
  /** Hvor mørkt kartet er under nummeret, se `Bakgrunn`. Uten den teller ikke kartet. */
  bakgrunn?: Bakgrunn,
): Map<string, PlassertNummer> {
  // Slå sammen poster som besøkes flere ganger, og bevar alle naboretninger.
  const unike: Nummerpost[] = []
  const perId = new Map<string, Nummerpost>()
  for (const p of poster) {
    const eks = perId.get(p.id)
    if (!eks) {
      const kopi: Nummerpost = { ...p, naboer: [...(p.naboer ?? [])] }
      perId.set(p.id, kopi)
      unike.push(kopi)
    } else {
      if (!eks.label && p.label) eks.label = p.label
      if (p.naboer?.length) eks.naboer = [...(eks.naboer ?? []), ...p.naboer]
    }
  }

  const ut = new Map<string, PlassertNummer>()
  const fasteNumre: Nummerboks[] = []
  for (const post of unike) {
    const midt = faste[post.id]
    if (!post.label || !midt) continue
    const boks = nummerBoks(post.label, skrift * (post.skala ?? 1))
    fasteNumre.push({ ...boks, x: post.x + midt.x, y: post.y + midt.y })
    ut.set(post.id, {
      vinkel: (Math.atan2(midt.y, midt.x) * 180) / Math.PI,
      avstand: Math.hypot(midt.x, midt.y),
      dekker: [],
      midt,
    })
  }

  // Uten løype (et kart over alle poster) gjøres samme samlede søk, bare uten
  // strekk: postene står ofte tettere der enn i noen løype, og det er nettopp
  // da det trengs at numrene vurderes mot hverandre og ikke bare tas i tur.
  // Forhåndsberegn alle kandidater per flyttbar post mot alt som står fast.
  interface Postvalg {
    indeks: number
    post: Nummerpost
    boks: Boks
    h: number
    kandidater: Kandidat[]
    frieAntall: number
    besteStatisk: number
    valgt: number
    /** Hvor langt fra posten nummeret kan havne, ytterkant av boksen medregnet. */
    rekkevidde: number
    /** De andre flyttbare postene hvis numre kan komme borti dette. */
    nære: Postvalg[]
  }
  const valg: Postvalg[] = []
  for (let i = 0; i < unike.length; i++) {
    const post = unike[i]!
    if (!post.label || ut.has(post.id)) continue
    const boks = nummerBoks(post.label, skrift * (post.skala ?? 1))
    const h = Math.max(boks.høyde, 1e-6)
    const naboer = post.naboer ?? []
    const effektiveStrekk = strekk.length > 0 ? strekk : egneStrekkFraNaboer(post, naboer)
    const kandidater = lagKandidater(
      post,
      boks,
      luft,
      unike.filter((q) => q.id !== post.id),
      naboer,
      fasteNumre,
      effektiveStrekk,
      h,
      bakgrunn,
    )
    let frieAntall = 0
    let besteStatisk = Infinity
    for (const k of kandidater) {
      if (k.kostnad < 20) frieAntall++
      if (k.kostnad < besteStatisk) besteStatisk = k.kostnad
    }
    let rekkevidde = 0
    for (const k of kandidater) rekkevidde = Math.max(rekkevidde, k.avstand)
    rekkevidde += Math.hypot(boks.bredde, boks.høyde) / 2
    valg.push({ indeks: i, post, boks, h, kandidater, frieAntall, besteStatisk, valgt: -1, rekkevidde, nære: [] })
  }
  // Bare numre som kan nå hverandre, sammenlignes: på et kart over alle
  // poster er det de færreste.
  for (let a = 0; a < valg.length; a++) {
    const p = valg[a]!
    for (let b = a + 1; b < valg.length; b++) {
      const q = valg[b]!
      const grense = p.rekkevidde + q.rekkevidde + Math.max(p.h, q.h) * 2
      if (Math.hypot(p.post.x - q.post.x, p.post.y - q.post.y) < grense) {
        p.nære.push(q)
        q.nære.push(p)
      }
    }
  }

  // Mest inneklemt post først (færrest gode retninger, deretter høyest
  // uunngåelig kostnad, og ellers løypas rekkefølge).
  const rekkefølge = [...valg].sort(
    (a, b) =>
      a.frieAntall - b.frieAntall ||
      (a.frieAntall === 0 ? b.besteStatisk - a.besteStatisk : 0) ||
      a.indeks - b.indeks,
  )

  for (const p of rekkefølge) {
    let bestIdx = 0
    let bestKost = Infinity
    for (let ci = 0; ci < p.kandidater.length; ci++) {
      const k = p.kandidater[ci]!
      let kost = k.kostnad
      for (const q of p.nære) {
        if (q.valgt < 0) continue
        const qk = q.kandidater[q.valgt]!
        kost += nummerKostnad(k.x, k.y, p.boks, { ...q.boks, x: qk.x, y: qk.y }, p.h)
      }
      if (kost < bestKost) {
        bestKost = kost
        bestIdx = ci
      }
    }
    p.valgt = bestIdx
  }

  // Finjustering: la naboposter bytte plass hvis det senker den samlede
  // kostnaden (f.eks. når en tidlig post tok den eneste frie plassen til neste).
  for (let runde = 0; runde < 3; runde++) {
    let endret = false
    for (const p of valg) {
      const nåK = p.kandidater[p.valgt]!
      let nåKost = nåK.kostnad
      for (const q of p.nære) {
        const qk = q.kandidater[q.valgt]!
        nåKost += 2 * nummerKostnad(nåK.x, nåK.y, p.boks, { ...q.boks, x: qk.x, y: qk.y }, p.h)
      }
      let bestIdx = p.valgt
      let bestKost = nåKost
      for (let ci = 0; ci < p.kandidater.length; ci++) {
        if (ci === p.valgt) continue
        const k = p.kandidater[ci]!
        let kost = k.kostnad
        for (const q of p.nære) {
          const qk = q.kandidater[q.valgt]!
          kost += 2 * nummerKostnad(k.x, k.y, p.boks, { ...q.boks, x: qk.x, y: qk.y }, p.h)
        }
        if (kost + 1e-6 < bestKost) {
          bestKost = kost
          bestIdx = ci
        }
      }
      if (bestIdx !== p.valgt) {
        p.valgt = bestIdx
        endret = true
      }
    }
    if (!endret) break
  }

  for (const p of valg) {
    const k = p.kandidater[p.valgt]!
    ut.set(p.post.id, {
      vinkel: k.vinkel,
      avstand: k.avstand,
      dekker: k.dekker,
      midt: { x: k.x - p.post.x, y: k.y - p.post.y },
    })
  }

  return ut
}
