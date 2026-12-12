import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react'
import { readCourseFile } from './courseFile'

/** Filene brukeren slapp på vinduet. `id` skiller to slipp med like filer. */
export interface Slipp {
  id: number
  filer: File[]
}

export type Filtype = 'spor' | 'bilde' | 'ppen' | 'ocad' | 'omap' | 'ukjent'

/** Slår opp hva en fil er etter endelsen: iOS og nettlesere gir ingen typer for .ppen, .ocd og .omap. */
export function filtype(fil: { name: string }): Filtype {
  const navn = fil.name.toLowerCase()
  if (/\.(gpx|fit)$/.test(navn)) return 'spor'
  if (/\.(png|jpe?g)$/.test(navn)) return 'bilde'
  if (/\.ppen$/.test(navn)) return 'ppen'
  if (/\.ocd$/.test(navn)) return 'ocad'
  if (/\.(omap|xmap)$/.test(navn)) return 'omap'
  return 'ukjent'
}

/**
 * Om fila er en løypefil og ikke et bakgrunnskart. En OCAD-fil kan være
 * begge deler, og skillet er om den har løyper i seg (`readCourseFile`).
 */
export async function erLøypefil(fil: File): Promise<boolean> {
  const type = filtype(fil)
  if (type === 'ppen') return true
  if (type !== 'ocad') return false
  try {
    await readCourseFile(fil)
    return true
  } catch {
    return false
  }
}

function harFiler(e: { dataTransfer: DataTransfer | null }): boolean {
  return Array.from(e.dataTransfer?.types ?? []).includes('Files')
}

/**
 * Gjør et element til et slippfelt. Spre `props` på elementet, og legg
 * klassen `over` på det mens noe dras over.
 */
export function useFilslipp(onFiler: (filer: File[]) => void) {
  const [over, setOver] = useState(false)
  const props = {
    onDragOver: (e: DragEvent) => {
      if (!harFiler(e)) return
      e.preventDefault()
      setOver(true)
    },
    onDragLeave: () => setOver(false),
    onDrop: (e: DragEvent) => {
      if (!harFiler(e)) return
      // Feltet tar imot fila selv; vinduet skal ikke også gjøre det.
      e.preventDefault()
      e.stopPropagation()
      setOver(false)
      const filer = [...e.dataTransfer.files]
      if (filer.length > 0) onFiler(filer)
    },
  }
  return { over, props }
}

/**
 * Tar imot filer sluppet hvor som helst i vinduet. Uten dette åpner
 * nettleseren fila i stedet for appen. Slipp på et slippfelt (`useFilslipp`)
 * kommer ikke hit.
 */
export function useVinduslipp(onSlipp: (slipp: Slipp) => void) {
  const [dras, setDras] = useState(false)
  const teller = useRef(0)
  const id = useRef(0)
  const siste = useRef(onSlipp)
  siste.current = onSlipp

  const ferdig = useCallback(() => {
    teller.current = 0
    setDras(false)
  }, [])

  useEffect(() => {
    const over = (e: globalThis.DragEvent) => {
      if (!harFiler(e)) return
      e.preventDefault()
    }
    const inn = (e: globalThis.DragEvent) => {
      if (!harFiler(e)) return
      teller.current++
      setDras(true)
    }
    const ut = (e: globalThis.DragEvent) => {
      if (!harFiler(e)) return
      teller.current = Math.max(0, teller.current - 1)
      if (teller.current === 0) setDras(false)
    }
    const slipp = (e: globalThis.DragEvent) => {
      if (!harFiler(e)) return
      e.preventDefault()
      ferdig()
      const filer = [...(e.dataTransfer?.files ?? [])]
      if (filer.length > 0) siste.current({ id: ++id.current, filer })
    }
    // Et slippfelt stopper slippet før det bobler hit, så draget må
    // avsluttes i capture-fasen, ellers blir slippflaten stående.
    const avslutt = () => ferdig()
    window.addEventListener('dragover', over)
    window.addEventListener('dragenter', inn)
    window.addEventListener('dragleave', ut)
    window.addEventListener('drop', slipp)
    window.addEventListener('drop', avslutt, true)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragenter', inn)
      window.removeEventListener('dragleave', ut)
      window.removeEventListener('drop', slipp)
      window.removeEventListener('drop', avslutt, true)
    }
  }, [ferdig])

  return dras
}
