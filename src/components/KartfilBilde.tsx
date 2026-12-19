import { useEffect, useRef, useState } from 'react'
import { OVERLEGG_MAKS_SIDE } from '../lib/overlegg'

/**
 * Hele kartfila tegnet som ett bilde, til å lese det som står i kartet
 * (kolofonen, karteieren, årstallene) og se på høydekurvene mens
 * kartopplysningene fylles inn i kartarkivet (`KartinfoDialog` med `kartbilde`).
 *
 * Tegnes av utskriftsmotoren (`overlegg`), siden kartvisningen i appen ikke
 * tegner tekst. Hjulet (og knip) zoomer rundt pekeren, et drag flytter, og
 * dobbeltklikk zoomer inn der.
 */
export function KartfilBilde({ hent }: { hent: () => Promise<ArrayBuffer> }) {
  const [url, setUrl] = useState<string | null>(null)
  const [feil, setFeil] = useState<string | null>(null)
  const hentRef = useRef(hent)

  useEffect(() => {
    let avbrutt = false
    let lagd: string | null = null
    void import('../lib/trykk/utskriftMotor')
      .then(async ({ workerMotor }) => {
        const motor = workerMotor(() => hentRef.current())
        try {
          return await motor.overlegg(OVERLEGG_MAKS_SIDE)
        } finally {
          motor.avslutt()
        }
      })
      .then(({ png }) => {
        if (avbrutt) return
        lagd = URL.createObjectURL(new Blob([png as BlobPart], { type: 'image/png' }))
        setUrl(lagd)
      })
      .catch((err: unknown) => {
        if (!avbrutt) setFeil(err instanceof Error ? err.message : String(err))
      })
    return () => {
      avbrutt = true
      if (lagd) URL.revokeObjectURL(lagd)
    }
  }, [])

  if (feil) return <div className="kartfilbilde tom">Kunne ikke tegne kartet: {feil}</div>
  if (!url) return <div className="kartfilbilde tom">Tegner kartet …</div>
  return <Bildevisning url={url} />
}

/** Utsnittet: bildet skalert med `z` og flyttet `x`, `y` piksler fra hjørnet av flaten. */
type Utsnitt = { x: number; y: number; z: number }

function Bildevisning({ url }: { url: string }) {
  const flate = useRef<HTMLDivElement>(null)
  const bilde = useRef<HTMLImageElement>(null)
  const [utsnitt, setUtsnitt] = useState<Utsnitt | null>(null)
  const helt = useRef<Utsnitt | null>(null)
  const drag = useRef<{ id: number; x: number; y: number }[]>([])
  const knip = useRef<{ avstand: number; z: number } | null>(null)

  /** Hele kartet i flaten. */
  const tilpass = () => {
    const f = flate.current
    const b = bilde.current
    if (!f || !b || !b.naturalWidth) return
    const z = Math.min(f.clientWidth / b.naturalWidth, f.clientHeight / b.naturalHeight)
    const u = {
      z,
      x: (f.clientWidth - b.naturalWidth * z) / 2,
      y: (f.clientHeight - b.naturalHeight * z) / 2,
    }
    helt.current = u
    setUtsnitt(u)
  }

  /** Zoomer med `faktor` rundt punktet (`px`, `py`) i flaten. */
  const zoom = (faktor: number, px: number, py: number) =>
    setUtsnitt((u) => {
      if (!u) return u
      const min = (helt.current?.z ?? u.z) / 2
      const z = Math.min(4, Math.max(min, u.z * faktor))
      const f = z / u.z
      return { z, x: px - (px - u.x) * f, y: py - (py - u.y) * f }
    })

  // Hjulet må være et aktivt lytteri, så siden ikke ruller samtidig.
  useEffect(() => {
    const f = flate.current
    if (!f) return
    const påHjul = (e: WheelEvent) => {
      e.preventDefault()
      const r = f.getBoundingClientRect()
      zoom(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top)
    }
    f.addEventListener('wheel', påHjul, { passive: false })
    return () => f.removeEventListener('wheel', påHjul)
  }, [])

  const midt = () => {
    const f = flate.current
    return f ? { x: f.clientWidth / 2, y: f.clientHeight / 2 } : { x: 0, y: 0 }
  }

  return (
    <div className="kartfilbilde">
      <div
        ref={flate}
        className="kartfilbilde-flate"
        onPointerDown={(e) => {
          try {
            e.currentTarget.setPointerCapture(e.pointerId)
          } catch {
            // Pekeren er ikke lenger aktiv.
          }
          drag.current = [...drag.current.filter((p) => p.id !== e.pointerId), { id: e.pointerId, x: e.clientX, y: e.clientY }]
          if (drag.current.length === 2) {
            const [a, b] = drag.current
            knip.current = { avstand: Math.hypot(a!.x - b!.x, a!.y - b!.y), z: utsnitt?.z ?? 1 }
          }
        }}
        onPointerMove={(e) => {
          const forrige = drag.current.find((p) => p.id === e.pointerId)
          if (!forrige) return
          const dx = e.clientX - forrige.x
          const dy = e.clientY - forrige.y
          forrige.x = e.clientX
          forrige.y = e.clientY
          if (drag.current.length === 2 && knip.current && knip.current.avstand > 0) {
            const [a, b] = drag.current
            const r = e.currentTarget.getBoundingClientRect()
            const avstand = Math.hypot(a!.x - b!.x, a!.y - b!.y)
            if (avstand > 0) {
              const mål = (knip.current.z * avstand) / knip.current.avstand
              zoom(mål / (utsnitt?.z ?? mål), (a!.x + b!.x) / 2 - r.left, (a!.y + b!.y) / 2 - r.top)
            }
            return
          }
          setUtsnitt((u) => (u ? { ...u, x: u.x + dx, y: u.y + dy } : u))
        }}
        onPointerUp={(e) => {
          drag.current = drag.current.filter((p) => p.id !== e.pointerId)
          if (drag.current.length < 2) knip.current = null
        }}
        onPointerCancel={(e) => {
          drag.current = drag.current.filter((p) => p.id !== e.pointerId)
          knip.current = null
        }}
        onDoubleClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          zoom(2, e.clientX - r.left, e.clientY - r.top)
        }}
      >
        <img
          ref={bilde}
          src={url}
          alt="Kartet i fila"
          draggable={false}
          onLoad={tilpass}
          style={
            utsnitt
              ? { transform: `translate(${utsnitt.x}px, ${utsnitt.y}px) scale(${utsnitt.z})` }
              : { visibility: 'hidden' }
          }
        />
      </div>
      <div className="kartfilbilde-knapper">
        <button type="button" aria-label="Zoom inn" onClick={() => zoom(1.5, midt().x, midt().y)}>
          +
        </button>
        <button type="button" aria-label="Zoom ut" onClick={() => zoom(1 / 1.5, midt().x, midt().y)}>
          −
        </button>
        <button type="button" onClick={tilpass}>
          Hele kartet
        </button>
      </div>
    </div>
  )
}
