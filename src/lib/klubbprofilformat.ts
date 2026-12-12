/**
 * Formatet til klubbprofilen og lesingen av den, uten noe fra React, så
 * serveren kan bruke det (`server/src/klubbprofil.ts`). Resten står i
 * `klubbprofil.ts`.
 */
export type Profilformat = 'svg' | 'png' | 'jpeg'

/** Et bilde i profilen. */
export interface Profilbilde {
  /** Filnavnet, som står ved bildet på arket. */
  navn: string
  format: Profilformat
  /** Bildet i base64, uten `data:`-hode. */
  data: string
  /** Høyde delt på bredde. */
  forhold: number
}

export interface Klubbprofil {
  /** Kort navn foran arkmalene: «HOK A4 stående». */
  kortnavn: string
  /** Hele navnet på klubben, i beskrivelsen av malene. */
  navn: string | null
  /** Én eller to farger (#rrggbb) til ramma: øvre høyre og nedre venstre. */
  farger: string[]
  merke: Profilbilde | null
  nordpil: Profilbilde | null
  /** Andre bilder til logobanken. */
  logoer: Profilbilde[]
}

/** Høyst så mange bilder i `logoer`. */
export const MAKS_PROFILLOGOER = 20

const HEX = /^#[0-9a-f]{6}$/i

function lesBilde(v: unknown): Profilbilde | null {
  if (!v || typeof v !== 'object') return null
  const b = v as Record<string, unknown>
  if (typeof b.navn !== 'string' || typeof b.data !== 'string' || !b.data) return null
  if (b.format !== 'svg' && b.format !== 'png' && b.format !== 'jpeg') return null
  if (typeof b.forhold !== 'number' || !(b.forhold > 0) || !Number.isFinite(b.forhold)) return null
  return { navn: b.navn.slice(0, 120), format: b.format, data: b.data, forhold: b.forhold }
}

/** Leser en profil fra serveren eller lageret, og gir `null` når den ikke henger sammen. */
export function lesKlubbprofil(v: unknown): Klubbprofil | null {
  if (!v || typeof v !== 'object') return null
  const p = v as Record<string, unknown>
  const kortnavn = typeof p.kortnavn === 'string' ? p.kortnavn.trim().slice(0, 30) : ''
  if (!kortnavn) return null
  return {
    kortnavn,
    navn: typeof p.navn === 'string' && p.navn.trim() ? p.navn.trim().slice(0, 120) : null,
    farger: Array.isArray(p.farger)
      ? p.farger.filter((f): f is string => typeof f === 'string' && HEX.test(f)).slice(0, 2)
      : [],
    merke: lesBilde(p.merke),
    nordpil: lesBilde(p.nordpil),
    logoer: Array.isArray(p.logoer)
      ? p.logoer.flatMap((l) => {
          const b = lesBilde(l)
          return b ? [b] : []
        }).slice(0, MAKS_PROFILLOGOER)
      : [],
  }
}

