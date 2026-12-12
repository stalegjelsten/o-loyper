import { useCallback, useEffect, useState } from 'react'
import { lesJson, skrivJson } from './lagring'

/**
 * Hvor stor en piksel er på skjermen, i millimeter — det som skal til for å
 * vise kartet i samme størrelse som det får på papiret.
 *
 * Nettleseren sier hvor mange piksler skjermen har (`screen.width` ganger
 * `devicePixelRatio`), men ikke hvor stor den er. CSS sier riktignok at en
 * tomme er 96 piksler, men det stemmer sjelden: på en MacBook er en CSS-piksel
 * nærmere 0,2 mm enn 0,26. Vi anslår derfor ut fra kjente skjermer, og lar
 * brukeren kalibrere — med skjermdiagonalen eller et bankkort mot skjermen.
 *
 * Kalibreringen lagres i enhetspiksler for skjermen den gjelder. Zoomer man i
 * nettleseren, endrer Chrome og Firefox `devicePixelRatio` og dermed størrelsen
 * på en CSS-piksel, men enhetspikslene står fast — så kalibreringen holder.
 * Safari endrer ikke `devicePixelRatio` når siden zoomes, så der må siden stå
 * på 100 %.
 */

/** Et bankkort (ID-1, ISO/IEC 7810) — noe alle har i lomma. */
export const KORT_MM = { bredde: 85.6, høyde: 53.98 } as const

/** CSS-standarden: 96 piksler per tomme. Stemmer om lag på vanlige skjermer. */
export const CSS_MM_PER_PIKSEL = 25.4 / 96

export interface Skjerminfo {
  /** `screen.width` og `screen.height`, i CSS-piksler. */
  bredde: number
  høyde: number
  /** `devicePixelRatio`: enhetspiksler per CSS-piksel. */
  dpr: number
}

/** Skjermen i enhetspiksler, den lengste siden først — så den tåler å snus. */
export function enhetspiksler(s: Skjerminfo): [number, number] {
  const a = Math.round(s.bredde * s.dpr)
  const b = Math.round(s.høyde * s.dpr)
  return a >= b ? [a, b] : [b, a]
}

/** Nøkkelen en kalibrering lagres under: skjermens oppløsning. */
export function skjermnøkkel(s: Skjerminfo): string {
  const [a, b] = enhetspiksler(s)
  return `${a}x${b}`
}

/**
 * Skjermer vi kjenner diagonalen til, etter oppløsningen nettleseren ser i
 * standardoppsettet. En Mac som står på «Mer plass» kan treffe en annen
 * modell, derfor er dette bare et anslag.
 */
const KJENTE_SKJERMER: Record<string, { navn: string; tommer: number }> = {
  '2560x1600': { navn: 'MacBook 13"', tommer: 13.3 },
  '2880x1800': { navn: 'MacBook 13"', tommer: 13.3 },
  '2940x1912': { navn: 'MacBook Air 13,6"', tommer: 13.6 },
  '3420x2224': { navn: 'MacBook Air 15"', tommer: 15.3 },
  '3024x1964': { navn: 'MacBook Pro 14"', tommer: 14.2 },
  '3456x2234': { navn: 'MacBook Pro 16"', tommer: 16.2 },
  '4480x2520': { navn: 'iMac 24"', tommer: 23.5 },
  '5120x2880': { navn: '27" 5K-skjerm', tommer: 27 },
  '2732x2048': { navn: 'iPad Pro 12,9"', tommer: 12.9 },
  '2388x1668': { navn: 'iPad Pro 11"', tommer: 11 },
  '2360x1640': { navn: 'iPad 10,9"', tommer: 10.9 },
  '2532x1170': { navn: 'iPhone 6,1"', tommer: 6.1 },
  '2556x1179': { navn: 'iPhone 6,1"', tommer: 6.1 },
  '2622x1206': { navn: 'iPhone 6,3"', tommer: 6.3 },
  '2778x1284': { navn: 'iPhone 6,7"', tommer: 6.7 },
  '2796x1290': { navn: 'iPhone 6,7"', tommer: 6.7 },
  '2868x1320': { navn: 'iPhone 6,9"', tommer: 6.9 },
}

/** Millimeter per enhetspiksel for en skjerm med gitt diagonal. */
export function fraDiagonal(tommer: number, s: Skjerminfo): number {
  const [a, b] = enhetspiksler(s)
  return (tommer * 25.4) / Math.hypot(a, b)
}

/** Diagonalen skjermen har, gitt millimeter per enhetspiksel. */
export function diagonalTommer(mmPerEnhetspiksel: number, s: Skjerminfo): number {
  const [a, b] = enhetspiksler(s)
  return (mmPerEnhetspiksel * Math.hypot(a, b)) / 25.4
}

export type Målekilde = 'kalibrert' | 'kjent' | 'css'

export interface Pikselmål {
  /** Millimeter per CSS-piksel — det kartet tegnes i. */
  mmPerPiksel: number
  kilde: Målekilde
  /** Navnet på skjermen når den er kjent. */
  navn?: string
}

/** Anslaget uten kalibrering. */
export function anslå(s: Skjerminfo): Pikselmål {
  const kjent = KJENTE_SKJERMER[skjermnøkkel(s)]
  if (kjent) {
    return { mmPerPiksel: fraDiagonal(kjent.tommer, s) * s.dpr, kilde: 'kjent', navn: kjent.navn }
  }
  return { mmPerPiksel: CSS_MM_PER_PIKSEL, kilde: 'css' }
}

/** Kalibreringene, i millimeter per enhetspiksel, etter `skjermnøkkel`. */
export type Kalibreringer = Record<string, number>

export function pikselmål(s: Skjerminfo, kalibreringer: Kalibreringer): Pikselmål {
  const k = kalibreringer[skjermnøkkel(s)]
  if (k && Number.isFinite(k) && k > 0) return { mmPerPiksel: k * s.dpr, kilde: 'kalibrert' }
  return anslå(s)
}

/**
 * Zoomnivået der kartet står i samme størrelse som på arket.
 *
 * Regnes ut fra det kartet viser nå, slik målestokken nede i hjørnet gjør, så
 * kartets egen projeksjon og målestokk er med: på papiret er én millimeter
 * `målestokk / 1000` meter, på skjermen er én piksel `meterPerPiksel` meter.
 * Hvert zoomnivå halverer meter per piksel.
 */
export function zoomForEnTilEn(opts: {
  zoom: number
  /** Meter i terrenget per CSS-piksel ved `zoom`. */
  meterPerPiksel: number
  mmPerPiksel: number
  /** Målestokken arket skrives ut i, f.eks. 10000. */
  målestokk: number
}): number | null {
  const { zoom, meterPerPiksel, mmPerPiksel, målestokk } = opts
  const mål = (mmPerPiksel * målestokk) / 1000
  if (!(meterPerPiksel > 0) || !(mål > 0)) return null
  return zoom + Math.log2(meterPerPiksel / mål)
}

const LAGER = 'skjermkalibrering'

function lagret(): Kalibreringer {
  const v = lesJson<unknown>(LAGER)
  return v && typeof v === 'object' ? (v as Kalibreringer) : {}
}

function lesSkjerm(): Skjerminfo {
  if (typeof window === 'undefined') return { bredde: 1920, høyde: 1080, dpr: 1 }
  return {
    bredde: window.screen?.width || window.innerWidth,
    høyde: window.screen?.height || window.innerHeight,
    dpr: window.devicePixelRatio || 1,
  }
}

/**
 * Skjermen og hvor stor en piksel er på den. Følger med når vinduet flyttes
 * til en annen skjerm eller nettleseren zoomes.
 */
export function useSkjermmål() {
  const [skjerm, setSkjerm] = useState(lesSkjerm)
  const [kalibreringer, setKalibreringer] = useState(lagret)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const oppdater = () =>
      setSkjerm((f) => {
        const n = lesSkjerm()
        return n.bredde === f.bredde && n.høyde === f.høyde && n.dpr === f.dpr ? f : n
      })
    window.addEventListener('resize', oppdater)
    // Endret oppløsning (ny skjerm, zoom) gir ikke alltid en resize.
    const mq = window.matchMedia?.(`(resolution: ${skjerm.dpr}dppx)`)
    mq?.addEventListener('change', oppdater)
    return () => {
      window.removeEventListener('resize', oppdater)
      mq?.removeEventListener('change', oppdater)
    }
  }, [skjerm.dpr])

  /** Lagrer millimeter per CSS-piksel for skjermen, eller glemmer den med null. */
  const kalibrer = useCallback(
    (mmPerPiksel: number | null) => {
      setKalibreringer((k) => {
        const nøkkel = skjermnøkkel(skjerm)
        const neste = { ...k }
        if (mmPerPiksel === null) delete neste[nøkkel]
        else neste[nøkkel] = mmPerPiksel / skjerm.dpr
        skrivJson(LAGER, neste)
        return neste
      })
    },
    [skjerm],
  )

  return { skjerm, ...pikselmål(skjerm, kalibreringer), kalibrer }
}
