/**
 * Tegner en tegneliste på en canvas — forhåndsvisningen av utskriften.
 *
 * Det er den samme lista PDF-skriveren tømmer, lag for lag i samme rekkefølge,
 * med de samme strekene, flatene, klippene og blandingene. Slik viser skjermen
 * det som faktisk havner på arket, og ikke et kart tegnet på en annen måte.
 *
 * Fargene regnes grovt om fra CMYK til RGB. Det er godt nok til å se om løypa
 * ligger riktig og er lesbar; fargene på papiret avgjøres av PDF-en.
 */
import type { Bane } from './bane'
import { FLYTT, GJÆRINGSGRENSE, KURVE, LINJE } from './bane'
import { linjebredde, tekstbredde } from './tekstbredde'
import type { Bilde, Farge, Primitiv, Tegneliste, Tekst } from './tegneliste'
import { ENDE_RUND, HJØRNE_GJÆRET, HJØRNE_RUNDT } from './tegneliste'

/** Det canvas-API-et som trengs. Både vanlig canvas og OffscreenCanvas har det. */
export type Tegneflate = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

export interface Skjermoppsett {
  /** Den delen av kartet som tegnes, i kart-millimeter. */
  område: { minX: number; minY: number; maxX: number; maxY: number }
  /** Piksler per kart-millimeter. */
  skala: number
}

/** CMYK fra 0 til 1, til en CSS-farge. */
export function rgb([c, m, y, k]: [number, number, number, number]): string {
  const kanal = (v: number) => Math.round(255 * (1 - v) * (1 - k))
  return `rgb(${kanal(c)}, ${kanal(m)}, ${kanal(y)})`
}

/**
 * Tegner lista. `bilder` har bildene ferdig dekodet, siden dekodingen er
 * asynkron og tegningen ikke er det. Et bilde som mangler, hoppes over.
 * `lagflate` lager en tom flate like stor som `flate`, til farger som blandes.
 */
export function tegnPåSkjerm(
  flate: Tegneflate,
  liste: Tegneliste,
  farger: Farge[],
  oppsett: Skjermoppsett,
  bilder: Map<Bilde, CanvasImageSource>,
  lagflate: () => Tegneflate | null,
  /** Uten hvit bunn står det som ikke tegnes, gjennomsiktig. */
  hvitBunn = true,
): void {
  const bredde = flate.canvas.width
  const høyde = flate.canvas.height
  if (hvitBunn) {
    flate.save()
    flate.setTransform(1, 0, 0, 1, 0, 0)
    flate.fillStyle = '#fff'
    flate.fillRect(0, 0, bredde, høyde)
    flate.restore()
  }

  const rekkefølge = [...farger].sort((a, b) => b.orden - a.orden)
  for (const farge of rekkefølge) {
    const lag = liste.lag.get(farge.nummer)
    if (!lag || lag.length === 0) continue
    const css = rgb(farge.cmyk)
    const dekning = farge.dekning ?? 1
    const gruppe = farge.blandes || dekning < 1 ? lagflate() : null
    if (gruppe) {
      // Nullstill hjelpeflata før tegning så kalleren kan gjenbruke én canvas
      // på tvers av alle farger som blandes uten ekstra GPU-allokering.
      gruppe.setTransform(1, 0, 0, 1, 0, 0)
      gruppe.clearRect?.(0, 0, bredde, høyde)
    }
    const mål = gruppe ?? flate
    mål.save()
    still(mål, oppsett)
    mål.fillStyle = css
    mål.strokeStyle = css
    tegnLag(mål, lag, bilder, oppsett)
    mål.restore()
    if (gruppe) {
      // Trykkfarge legger seg til det som er der, og gjør det bare mørkere.
      // En farge som bare dekker delvis, legges på samlet, så den ikke dekker
      // mer der den krysser seg selv.
      flate.save()
      flate.setTransform(1, 0, 0, 1, 0, 0)
      if (farge.blandes) flate.globalCompositeOperation = 'multiply'
      flate.globalAlpha = dekning
      flate.drawImage(gruppe.canvas, 0, 0)
      flate.restore()
    }
  }
}

/** Kart-millimeter med y oppover, til piksler med y nedover. */
function still(f: Tegneflate, o: Skjermoppsett): void {
  f.setTransform(o.skala, 0, 0, -o.skala, -o.område.minX * o.skala, o.område.maxY * o.skala)
  f.miterLimit = GJÆRINGSGRENSE
}

function tegnLag(
  f: Tegneflate,
  lag: Primitiv[],
  bilder: Map<Bilde, CanvasImageSource>,
  o: Skjermoppsett,
): void {
  for (const p of lag) {
    if (p.t === 'strek') {
      f.lineWidth = p.bredde
      f.lineCap = p.ende === ENDE_RUND ? 'round' : p.ende === 0 ? 'butt' : 'square'
      f.lineJoin = p.hjørne === HJØRNE_RUNDT ? 'round' : p.hjørne === HJØRNE_GJÆRET ? 'miter' : 'bevel'
      f.beginPath()
      bane(f, p.bane)
      f.stroke()
    } else if (p.t === 'fyll') {
      f.beginPath()
      bane(f, p.bane)
      f.fill(p.jevnOdde ? 'evenodd' : 'nonzero')
    } else if (p.t === 'klipp') {
      f.save()
      f.beginPath()
      bane(f, p.klipp)
      f.clip('evenodd')
      tegnLag(f, p.innhold, bilder, o)
      f.restore()
    } else if (p.t === 'bilde') {
      const kilde = bilder.get(p)
      if (!kilde) continue
      const m = p.matrise ?? [p.bredde, 0, 0, p.høyde, p.x, p.y]
      f.save()
      f.transform(m[0], m[1], m[2], m[3], m[4], m[5])
      // Bildet fyller enhetskvadratet med øverste rad øverst, altså ved y = 1.
      f.transform(1, 0, 0, -1, 0, 1)
      f.drawImage(kilde, 0, 0, 1, 1)
      f.restore()
    } else {
      tekst(f, p, o)
    }
  }
}

function bane(f: Tegneflate, b: Bane): void {
  let i = 0
  while (i < b.length) {
    const op = b[i++]!
    if (op === FLYTT) {
      f.moveTo(b[i]!, b[i + 1]!)
      i += 2
    } else if (op === LINJE) {
      f.lineTo(b[i]!, b[i + 1]!)
      i += 2
    } else if (op === KURVE) {
      f.bezierCurveTo(b[i]!, b[i + 1]!, b[i + 2]!, b[i + 3]!, b[i + 4]!, b[i + 5]!)
      i += 6
    } else {
      f.closePath()
    }
  }
}

/**
 * Tekst plasseres som i PDF-en: grunnlinja der, og justert med de samme
 * Helvetica-breddene. Skjermens skrift er en annen, men den står likt.
 */
function tekst(f: Tegneflate, p: Tekst, o: Skjermoppsett): void {
  const cos = Math.cos(p.vinkel)
  const sin = Math.sin(p.vinkel)
  f.save()
  f.setTransform(1, 0, 0, 1, 0, 0)
  const px = p.størrelse * o.skala
  f.font = `${p.kursiv ? 'italic ' : ''}${p.fet ? 'bold ' : ''}${px}px Helvetica, Arial, sans-serif`
  f.textBaseline = 'alphabetic'
  f.textAlign = 'left'
  // Med bokstav- eller ordrom settes bokstavene én og én, hver der
  // Helvetica-breddene og luften sier, siden lerretets eget bokstavrom ikke
  // finnes i alle nettlesere og ikke kan strekkes som resten.
  const medRom = Boolean(p.bokstavrom || p.ordrom)
  p.linjer.forEach((linje, i) => {
    const bredde = linjebredde(linje, p)
    const langs = p.juster === 'midt' ? -bredde / 2 : p.juster === 'høyre' ? -bredde : 0
    const ned = -i * p.linjeavstand
    const biter = medRom ? bokstavplasser(linje, p) : [{ tekst: linje, fra: 0, bredde }]
    for (const bit of biter) {
      const fra = langs + bit.fra
      const x = p.x + fra * cos - ned * sin
      const y = p.y + fra * sin + ned * cos
      f.save()
      f.translate((x - o.område.minX) * o.skala, (o.område.maxY - y) * o.skala)
      f.rotate(-p.vinkel)
      // Skjermskriften er ikke Helvetica overalt; den strekkes til samme bredde.
      const målt = f.measureText(bit.tekst).width
      if (målt > 0) f.scale((bit.bredde * o.skala) / målt, 1)
      if (p.omriss) {
        // Strekken strekkes med skriften; bredden deles på strekkingen.
        const sx = målt > 0 && bit.bredde > 0 ? (bit.bredde * o.skala) / målt : 1
        f.lineWidth = (p.omriss * o.skala) / sx
        f.lineJoin = 'round'
        f.strokeText(bit.tekst, 0, 0)
      } else f.fillText(bit.tekst, 0, 0)
      f.restore()
    }
  })
  f.restore()
}

/** Hvor hver bokstav i linja begynner, og hvor bred den er, i kart-millimeter. */
function bokstavplasser(linje: string, p: Tekst): { tekst: string; fra: number; bredde: number }[] {
  const ut: { tekst: string; fra: number; bredde: number }[] = []
  let fra = 0
  for (const tegn of linje) {
    const bredde = tekstbredde(tegn, p.fet) * p.størrelse * (p.smal ?? 1)
    if (tegn !== ' ') ut.push({ tekst: tegn, fra, bredde })
    fra += bredde + (p.bokstavrom ?? 0) + (tegn === ' ' ? (p.ordrom ?? 0) : 0)
  }
  return ut
}

/** Alle bildene i lista, også dem inne i klipp. */
export function bilderI(liste: Tegneliste): Bilde[] {
  const ut: Bilde[] = []
  const gjennom = (lag: Primitiv[]) => {
    for (const p of lag) {
      if (p.t === 'bilde') ut.push(p)
      else if (p.t === 'klipp') gjennom(p.innhold)
    }
  }
  for (const lag of liste.lag.values()) gjennom(lag)
  return ut
}
