import { forelder, underlag, type Flis, type UnderlagId } from './bakgrunnskart'
import { projeksjonTilWgs84, wgs84TilProjeksjon } from './geo'
import { utmEpsg } from './rasterkart'
import type { Worldtall } from './worldfil'

/**
 * Bakgrunnskartet som kart: løyper på Kartverket, flyfoto, OpenStreetMap eller MapAnt
 * -----------------------------------------------------------------------------------
 * Ikke hvert løp har et orienteringskart. En nærmiljøløype, en tur-o eller en
 * trening i et område ingen har kartlagt, kan godt legges på Kartverkets kart.
 *
 * Flisene hentes for utsnittet brukeren velger og legges om til ett bilde i
 * UTM, nord opp, med en world-fil ved siden av. Det er nøyaktig det et
 * georeferert bildekart er (se lib/rasterkart.ts), så resten av appen —
 * løypeleggeren, utskriften, postutsettingen — tar det imot uten å vite hvor
 * det kom fra.
 *
 * Flisene er i Web Mercator. Over én flis er veien derfra til UTM så godt som
 * lineær, så hver flis tegnes med en affin avbildning regnet av tre av
 * hjørnene dens; skjøtene mellom dem havner innenfor en brøkdel av en piksel.
 *
 * MapAnt har fliser i UTM 33 (`Flisnett.utm`). Da lages bildet i UTM 33 med
 * pikslene til flisene, så de legges rett inn uten omregning og blir like
 * skarpe som på mapant.no.
 */

export interface Utsnitt {
  vest: number
  sør: number
  øst: number
  nord: number
}

/**
 * Største bilde som lages, i piksler. Safari på iPhone nekter å tegne på et
 * lerret over 16,7 millioner piksler (4096²), og et større bilde er uansett
 * tungt å dra med seg til laget.
 */
export const MAKS_PIKSLER = 16_000_000
/** Lengste side. Noen nettlesere har en grense på lengden også. */
export const MAKS_SIDE = 8000
/** Grovere enn dette (meter per piksel) blir utskriften i 1:10 000 for uskarp. */
export const GROVESTE_M_PER_PIKSEL = 2.5

/** Meter per piksel i en flis på `z` ved breddegraden `lat`, i web-mercator. */
export function flisoppløsning(lat: number, z: number): number {
  return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** z
}

export interface Bildeplan {
  z: number
  epsg: number
  /** Meter per piksel i bildet (lik flisenes på `z`). */
  mpp: number
  bredde: number
  høyde: number
  /** Øverst til venstre i bildet, i UTM-meter. */
  øst0: number
  nord0: number
  /** World-fila: [A, D, B, E, C, F], midten av første piksel. */
  world: Worldtall
  /** Flisene står rett i bildets rutenett, piksel for piksel. */
  rett: boolean
}

/**
 * Hvordan bildet av et utsnitt blir: det dypeste zoomnivået kilden har, som
 * holder bildet under grensene. Gir `null` når utsnittet er så stort at selv
 * det grove bildet blir for uskarpt til å skrive ut.
 */
export function planleggBilde(utsnitt: Utsnitt, kildeId: UnderlagId): Bildeplan | null {
  const nett = underlag(kildeId).nett
  const midtLat = (utsnitt.sør + utsnitt.nord) / 2
  const midtLon = (utsnitt.vest + utsnitt.øst) / 2
  const epsg = nett.utm?.epsg ?? utmEpsg(midtLat, midtLon)
  // Hjørnene i UTM: utsnittet er en firkant i lengde og bredde, og den blir
  // litt skjev i UTM. Bildet tar den rette firkanten som omslutter den.
  const hjørner = [
    [utsnitt.vest, utsnitt.nord],
    [utsnitt.øst, utsnitt.nord],
    [utsnitt.øst, utsnitt.sør],
    [utsnitt.vest, utsnitt.sør],
  ].map(([lon, lat]) => wgs84TilProjeksjon(epsg, lat!, lon!))
  const vest = Math.min(...hjørner.map((h) => h[0]))
  const øst1 = Math.max(...hjørner.map((h) => h[0]))
  const nord = Math.max(...hjørner.map((h) => h[1]))
  const nord1 = Math.min(...hjørner.map((h) => h[1]))
  if (!(øst1 - vest > 0 && nord - nord1 > 0)) return null
  for (let z = nett.maxzoom; z >= 0; z--) {
    const mpp = nett.oppløsning(z, midtLat)
    if (mpp > GROVESTE_M_PER_PIKSEL) return null
    // Står flisene i bildets rutenett, legges hjørnet på en flispiksel, så
    // hver flis havner på hele piksler.
    const rett = nett.utm?.epsg === epsg
    const øst0 = rett ? nett.utm!.øst0 + Math.floor((vest - nett.utm!.øst0) / mpp) * mpp : vest
    const nord0 = rett ? nett.utm!.nord0 - Math.floor((nett.utm!.nord0 - nord) / mpp) * mpp : nord
    const bredde = Math.ceil((øst1 - øst0) / mpp)
    const høyde = Math.ceil((nord0 - nord1) / mpp)
    if (bredde * høyde > MAKS_PIKSLER || bredde > MAKS_SIDE || høyde > MAKS_SIDE) continue
    return {
      z,
      epsg,
      mpp,
      bredde,
      høyde,
      øst0,
      nord0,
      world: [mpp, 0, 0, -mpp, øst0 + mpp / 2, nord0 - mpp / 2],
      rett,
    }
  }
  return null
}

/** Oppløsningen bildet får på papiret i en målestokk, i punkter per tomme. */
export function dpiVed(plan: Pick<Bildeplan, 'mpp'>, målestokk: number): number {
  const mmPerPiksel = (plan.mpp * 1000) / målestokk
  return 25.4 / mmPerPiksel
}

/** Hvor i bildet (piksler fra øverst til venstre) et sted i lengde og bredde havner. */
export function iBildet(plan: Bildeplan, lon: number, lat: number): { x: number; y: number } {
  const [ø, n] = wgs84TilProjeksjon(plan.epsg, lat, lon)
  return { x: (ø - plan.øst0) / plan.mpp, y: (plan.nord0 - n) / plan.mpp }
}

/**
 * Den affine avbildningen som legger en flis (`piksler` × `piksler`) på plass
 * i bildet, som argumentene til `setTransform`.
 */
export function flisavbildning(
  plan: Bildeplan,
  f: Flis,
  kildeId: UnderlagId = 'topo',
): [number, number, number, number, number, number] {
  const nett = underlag(kildeId).nett
  const n = nett.piksler
  if (plan.rett && nett.utm) {
    // Rett inn: bare en forskyvning, på hele piksler.
    const l = n * plan.mpp
    return [
      1,
      0,
      0,
      1,
      Math.round((nett.utm.øst0 + f.x * l - plan.øst0) / plan.mpp),
      Math.round((plan.nord0 - (nett.utm.nord0 - f.y * l)) / plan.mpp),
    ]
  }
  const [ov, oh, , nv] = nett.hjørner(f)
  const p00 = iBildet(plan, ov![0], ov![1])
  const p10 = iBildet(plan, oh![0], oh![1])
  const p01 = iBildet(plan, nv![0], nv![1])
  return [
    (p10.x - p00.x) / n,
    (p10.y - p00.y) / n,
    (p01.x - p00.x) / n,
    (p01.y - p00.y) / n,
    p00.x,
    p00.y,
  ]
}

export interface Bakgrunnsbilde {
  navn: string
  buffer: ArrayBuffer
  bredde: number
  høyde: number
  world: Worldtall
  epsg: number
  /** Navnet på kilden, som «Kartverket». */
  kilde: string
  /** Krediteringen, som også står nede i hjørnet av bildet. */
  kreditering: string
}

/** Antall fliser som hentes samtidig. */
const SAMTIDIG = 6
/** Så mange nivåer opp letes det etter en grovere flis der en mangler. */
const OPP = 4

async function hentFlis(url: string, signal?: AbortSignal): Promise<ImageBitmap> {
  const svar = await fetch(url, { signal, mode: 'cors' })
  if (!svar.ok) throw new Error(`Flisa svarte ${svar.status}`)
  return createImageBitmap(await svar.blob())
}

/**
 * Henter flisene for utsnittet og tegner dem til ett bilde i UTM.
 *
 * Mangler en flis (flyfotoet har ikke alle nivåer i skogen), brukes en del av
 * en grovere flis framfor et hull i kartet.
 */
export async function lagBakgrunnsbilde(
  utsnitt: Utsnitt,
  kildeId: UnderlagId,
  navn: string,
  fremdrift?: (ferdig: number, totalt: number) => void,
  signal?: AbortSignal,
): Promise<Bakgrunnsbilde> {
  const plan = planleggBilde(utsnitt, kildeId)
  if (!plan) {
    throw new Error('Utsnittet er for stort til å skrives ut skarpt. Zoom inn, eller ta et mindre område.')
  }
  const kilde = underlag(kildeId)
  const nett = kilde.nett
  const lerret = document.createElement('canvas')
  lerret.width = plan.bredde
  lerret.height = plan.høyde
  const ctx = lerret.getContext('2d')
  if (!ctx) throw new Error('Nettleseren fikk ikke laget et så stort bilde.')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, plan.bredde, plan.høyde)

  // Flisene som dekker hele det rette bildet, ikke bare utsnittet.
  const hjørner = [
    [0, 0],
    [plan.bredde, 0],
    [plan.bredde, plan.høyde],
    [0, plan.høyde],
  ].map(([x, y]) => tilLengdeBredde(plan, x!, y!))
  const boks = {
    vest: Math.min(...hjørner.map((h) => h.lon)),
    øst: Math.max(...hjørner.map((h) => h.lon)),
    sør: Math.min(...hjørner.map((h) => h.lat)),
    nord: Math.max(...hjørner.map((h) => h.lat)),
  }
  const fliser = nett.dekker(boks, plan.z)
  let ferdig = 0
  let feilet = 0
  fremdrift?.(0, fliser.length)

  const tegn = async (f: Flis) => {
    let kilden: Flis | null = f
    for (let opp = 0; kilden && opp <= OPP; opp++, kilden = forelder(kilden)) {
      try {
        const bilde = await hentFlis(nett.url(kilden), signal)
        // Delen av den grovere flisa som dekker `f`.
        const deler = 2 ** opp
        const n = nett.piksler
        const side = n / deler
        const sx = (f.x % deler) * side
        const sy = (f.y % deler) * side
        ctx.setTransform(...flisavbildning(plan, f, kildeId))
        // Et halvt punkt ekstra hindrer lyse skjøter mellom flisene. Står de
        // rett i bildet, møtes de på hele piksler uten.
        const ut = plan.rett ? n : n + 0.5
        ctx.drawImage(bilde, sx, sy, side, side, 0, 0, ut, ut)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        bilde.close()
        return
      } catch (err) {
        if (signal?.aborted) throw err
      }
    }
    feilet++
  }

  const kø = [...fliser]
  const arbeidere = Array.from({ length: Math.min(SAMTIDIG, kø.length) }, async () => {
    while (kø.length) {
      const f = kø.shift()!
      await tegn(f)
      ferdig++
      fremdrift?.(ferdig, fliser.length)
    }
  })
  await Promise.all(arbeidere)
  if (feilet === fliser.length) {
    throw new Error(`Fikk ikke hentet kartet fra ${kilde.navn}. Er du på nett?`)
  }

  krediter(ctx, plan, kilde.attribution)

  // Flyfoto er et fotografi og pakkes best som JPEG; kartene har skarpe
  // streker og ensfargede flater, og blir penest som PNG.
  const jpeg = kildeId === 'flyfoto'
  const blob = await new Promise<Blob | null>((ok) =>
    lerret.toBlob(ok, jpeg ? 'image/jpeg' : 'image/png', 0.9),
  )
  // Slipp minnet til lerretet med en gang; på en telefon er det knapt.
  lerret.width = lerret.height = 0
  if (!blob) throw new Error('Nettleseren fikk ikke lagret kartbildet.')
  return {
    navn: `${navn}.${jpeg ? 'jpg' : 'png'}`,
    buffer: await blob.arrayBuffer(),
    bredde: plan.bredde,
    høyde: plan.høyde,
    world: plan.world,
    epsg: plan.epsg,
    kilde: kilde.navn,
    kreditering: kilde.attribution,
  }
}

/** Et sted i bildet tilbake til lengde og bredde. */
function tilLengdeBredde(plan: Bildeplan, x: number, y: number): { lon: number; lat: number } {
  return projeksjonTilWgs84(plan.epsg, plan.øst0 + x * plan.mpp, plan.nord0 - y * plan.mpp)
}

/**
 * Krediteringen nede i høyre hjørne av bildet, så den følger med på hvert ark
 * som skrives ut. Rundt 1,5 mm høy på papiret i 1:10 000.
 */
function krediter(ctx: CanvasRenderingContext2D, plan: Bildeplan, tekst: string): void {
  const pikslerPerMm = 1 / ((plan.mpp * 1000) / 10000)
  const størrelse = Math.max(10, Math.min(80, Math.round(1.5 * pikslerPerMm)))
  ctx.font = `${størrelse}px sans-serif`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'bottom'
  const marg = Math.round(størrelse / 2)
  const bredde = ctx.measureText(tekst).width
  ctx.fillStyle = 'rgba(255,255,255,0.75)'
  ctx.fillRect(plan.bredde - bredde - 2 * marg, plan.høyde - størrelse - 2 * marg, bredde + 2 * marg, størrelse + 2 * marg)
  ctx.fillStyle = '#333'
  ctx.fillText(tekst, plan.bredde - marg, plan.høyde - marg)
}
