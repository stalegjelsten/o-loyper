/**
 * Bilder og lydklipp på kommentarene, tatt med telefonen.
 *
 * Klokka har verken kamera eller mikrofon å snakke om, men telefonen i lomma
 * har begge: et bilde av stien som ikke finnes sier mer enn «Sti/vei stemmer
 * ikke», og et lydklipp er raskere enn å skrive med kalde fingre.
 *
 * Fila lagres først på telefonen (`vedleggsfiler` i lib/db.ts) og sendes ved
 * neste synk, før kommentaren som viser til den. Uten dekning i skogen virker
 * det derfor som alt annet i appen: det kommer fram når nettet gjør det.
 * Kommentaren bærer bare beskrivelsen, se `Vedlegg` i lib/annotations.ts.
 */
import type { Vedlegg } from './annotations'

/** Lengste side på et bilde etter krymping, i piksler. */
const BILDE_MAKS_PX = 1600

/** Lengste lydklipp, i sekunder. Lenger enn det er en telefonsamtale. */
export const LYD_MAKS_SEK = 120

export function nyVedleggId(): string {
  return crypto.randomUUID()
}

/** Beskrivelsen av et nytt vedlegg, til kommentaren. */
export function nyttVedlegg(
  id: string,
  fil: Blob,
  by: string | undefined,
  sekunder?: number,
): Vedlegg {
  return {
    id,
    art: fil.type.startsWith('audio/') ? 'lyd' : 'bilde',
    type: fil.type,
    ...(by ? { by } : {}),
    at: new Date().toISOString(),
    ...(sekunder !== undefined ? { sekunder: Math.round(sekunder) } : {}),
  }
}

/**
 * Bildet krympet til en størrelse som går over mobilnett i skogen: et bilde
 * rett fra kameraet er gjerne fire megabyte, dette en halv. Snus etter
 * kameraets retning (`imageOrientation`), så det står riktig vei overalt.
 * Klarer ikke nettleseren å lese bildet, sendes det som det er.
 */
export async function krympBilde(fil: Blob): Promise<Blob> {
  let bilde: ImageBitmap | null = null
  try {
    bilde = await createImageBitmap(fil, { imageOrientation: 'from-image' })
    const skala = Math.min(1, BILDE_MAKS_PX / Math.max(bilde.width, bilde.height))
    const bredde = Math.round(bilde.width * skala)
    const høyde = Math.round(bilde.height * skala)
    const lerret = document.createElement('canvas')
    lerret.width = bredde
    lerret.height = høyde
    const ctx = lerret.getContext('2d')
    if (!ctx) return fil
    ctx.drawImage(bilde, 0, 0, bredde, høyde)
    const krympet = await new Promise<Blob | null>((løs) =>
      lerret.toBlob(løs, 'image/jpeg', 0.82),
    )
    return krympet && krympet.size < fil.size ? krympet : fil
  } catch {
    return fil
  } finally {
    bilde?.close()
  }
}

/**
 * Formatet opptakene tas i. MP4 (AAC) først: det spilles av både på iPhone og
 * Android, mens WebM ikke virker i Safari på eldre iPhoner.
 */
export function lydformat(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined
  for (const type of ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg']) {
    if (MediaRecorder.isTypeSupported(type)) return type
  }
  return ''
}

/** Om telefonen kan ta opp lyd i nettleseren. */
export function kanTaOppLyd(): boolean {
  return lydformat() !== undefined && Boolean(navigator.mediaDevices?.getUserMedia)
}

/** Et opptak som pågår. `stopp` gir klippet og lengden. */
export interface Lydopptak {
  stopp(): Promise<{ fil: Blob; sekunder: number }>
  avbryt(): void
}

/** Starter et opptak fra mikrofonen. Spør om lov første gang. */
export async function startLydopptak(): Promise<Lydopptak> {
  const strøm = await navigator.mediaDevices.getUserMedia({ audio: true })
  const slipp = () => strøm.getTracks().forEach((spor) => spor.stop())
  const format = lydformat()
  let opptaker: MediaRecorder
  const biter: Blob[] = []
  try {
    opptaker = new MediaRecorder(strøm, format ? { mimeType: format } : undefined)
    opptaker.addEventListener('dataavailable', (e) => {
      if (e.data.size > 0) biter.push(e.data)
    })
    opptaker.start(1000)
  } catch (err) {
    slipp()
    throw err
  }
  const start = Date.now()

  return {
    stopp: () =>
      new Promise((løs) => {
        const fullfør = () => {
          slipp()
          // Medietypen uten kodek: det er den serveren tar imot og lagrer.
          const type = (opptaker.mimeType || format || 'audio/webm').split(';')[0]
          løs({ fil: new Blob(biter, { type }), sekunder: (Date.now() - start) / 1000 })
        }
        if (opptaker.state === 'inactive') {
          fullfør()
          return
        }
        opptaker.addEventListener('stop', fullfør, { once: true })
        opptaker.addEventListener('error', fullfør, { once: true })
        try {
          opptaker.stop()
        } catch {
          fullfør()
        }
      }),
    avbryt: () => {
      try {
        opptaker.stop()
      } catch {
        // Allerede stoppet.
      }
      slipp()
    },
  }
}

/** Vedleggene som skal vises: de slettede utelatt. */
export function synligeVedlegg(vedlegg: Vedlegg[] | undefined): Vedlegg[] {
  return (vedlegg ?? []).filter((v) => !v.deletedAt)
}
