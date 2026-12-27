import { vedArbeiderfeil } from './nyversjon'
import { trekantvalg } from './karttegner'
import type { ClipBox, OcadMapResult } from './ocadMap'
import type { OmapWorkerRequest } from './omapMap.worker'

type WorkerReply =
  | { ok: true; result: OcadMapResult }
  | { ok: false; error: string }

/**
 * Leser et OpenOrienteering Mapper-kart (.omap / .xmap) til ferdig projiserte
 * kartdata og MapLibre-lag i en egen Web Worker.
 */
export function loadOmapMap(
  buffer: ArrayBuffer,
  clip?: ClipBox,
): Promise<OcadMapResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL('./omapMap.worker.ts', import.meta.url),
      { type: 'module' },
    )

    worker.onmessage = (ev: MessageEvent<WorkerReply>) => {
      worker.terminate()
      if (ev.data.ok) resolve(ev.data.result)
      else reject(new Error(ev.data.error))
    }
    worker.onerror = (ev) => {
      vedArbeiderfeil(ev)
      worker.terminate()
      reject(new Error(ev.message || 'Klarte ikke å lese kartfila.'))
    }

    worker.postMessage(
      { buffer, clip, trekanter: trekantvalg() } satisfies OmapWorkerRequest,
      [buffer],
    )
  })
}
