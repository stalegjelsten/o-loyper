import { useEffect, useState } from 'react'

/**
 * Forslaget om å installere appen på telefonen (`Installforslag` på
 * startsida).
 *
 * Chrome og Edge på Android sender `beforeinstallprompt` når sida kan
 * installeres. Den kommer gjerne før React har startet, så `fangInstallering`
 * kalles i `main.tsx` og holder på hendelsen til forslaget viser knappen.
 * Safari på iPhone og iPad har ingen slik hendelse: der er veien gjennom
 * Del-knappen, og forslaget sier hvordan.
 */

/** Hendelsen fra Chrome; den står ikke i lib.dom. */
interface Installhendelse extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/** Hvor lenge «Ikke nå» holder forslaget borte. */
export const AVVIST_I_MS = 30 * 24 * 60 * 60 * 1000

const AVVIST_NØKKEL = 'installering.avvist'

let hendelse: Installhendelse | null = null
let installert = false
const lyttere = new Set<() => void>()
const varsle = () => lyttere.forEach((f) => f())

/** Lytter etter at sida kan installeres. Kalles én gang, så tidlig som mulig. */
export function fangInstallering() {
  if (typeof window === 'undefined') return
  window.addEventListener('beforeinstallprompt', (e) => {
    // Uten dette viser Chrome sin egen lille linje nederst i tillegg.
    e.preventDefault()
    hendelse = e as Installhendelse
    varsle()
  })
  window.addEventListener('appinstalled', () => {
    hendelse = null
    installert = true
    varsle()
  })
}

/** Appen er åpnet fra hjemskjermen, ikke i nettleseren. */
export function kjørerSomApp(): boolean {
  if (typeof window === 'undefined') return false
  if (window.matchMedia?.('(display-mode: standalone)').matches) return true
  if (window.matchMedia?.('(display-mode: fullscreen)').matches) return true
  return (navigator as { standalone?: boolean }).standalone === true
}

/** iPhone eller iPad (en iPad sier at den er en Mac, men har berøring). */
export function erIos(ua: string, berøringspunkter: number): boolean {
  if (/iPhone|iPad|iPod/.test(ua)) return true
  return /Macintosh/.test(ua) && berøringspunkter > 1
}

export type Installslag = 'knapp' | 'ios'

/**
 * Hva forslaget skal vise: en knapp som installerer (Chrome og andre som
 * sender hendelsen), veien gjennom Del-knappen (iPhone og iPad), eller
 * ingenting. Bare på en enhet med berøring, og ikke når appen alt er
 * installert eller forslaget er avvist den siste tida.
 */
export function installslag(f: {
  somApp: boolean
  berøring: boolean
  ios: boolean
  harHendelse: boolean
  avvist: number | null
  nå: number
}): Installslag | null {
  if (f.somApp || !f.berøring) return null
  if (f.avvist !== null && f.nå - f.avvist < AVVIST_I_MS) return null
  if (f.harHendelse) return 'knapp'
  if (f.ios) return 'ios'
  return null
}

function lesAvvist(): number | null {
  try {
    const v = Number(localStorage.getItem(AVVIST_NØKKEL))
    return Number.isFinite(v) && v > 0 ? v : null
  } catch {
    return null
  }
}

export function useInstallforslag(): {
  slag: Installslag | null
  installer: () => Promise<void>
  avvis: () => void
} {
  const [, setTikk] = useState(0)
  const [avvist, setAvvist] = useState(lesAvvist)

  useEffect(() => {
    const f = () => setTikk((t) => t + 1)
    lyttere.add(f)
    return () => {
      lyttere.delete(f)
    }
  }, [])

  const slag = installert
    ? null
    : installslag({
        somApp: kjørerSomApp(),
        berøring: typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches,
        ios: typeof navigator !== 'undefined' && erIos(navigator.userAgent, navigator.maxTouchPoints ?? 0),
        harHendelse: hendelse !== null,
        avvist,
        nå: Date.now(),
      })

  const avvis = () => {
    const nå = Date.now()
    try {
      localStorage.setItem(AVVIST_NØKKEL, String(nå))
    } catch {
      // Uten localStorage kommer forslaget igjen neste gang; det er alt.
    }
    setAvvist(nå)
  }

  const installer = async () => {
    const h = hendelse
    if (!h) return
    // Hendelsen kan bare brukes én gang.
    hendelse = null
    await h.prompt()
    const { outcome } = await h.userChoice
    if (outcome === 'dismissed') avvis()
    varsle()
  }

  return { slag, installer, avvis }
}
