import { createReadStream, statSync } from 'node:fs'
import { LEVETID_DAGER } from '../../../src/lib/lopsspor.ts'
import { HttpFeil } from '../http.ts'
import { personvernside } from '../personvern.ts'
import { kildekodeside } from '../kildekode.ts'
import type { Rutekontekst } from '../api.ts'

/** De åpne sidene utenom løpene: personvernerklæringen og kildekoden. */
export function sideruter(k: Rutekontekst) {
  const { ruter, instansnavn, medArrangør, oppsett } = k

  /** Personvernerklæringen, åpen for alle, se `personvern.ts`. */
  ruter.legg('GET', '/personvern', ({ req, res }) => {
    const side = personvernside({
      måter: ['passord'],
      sporLevetidDager: LEVETID_DAGER,
      eventorApi: false,
      ...oppsett.personvern,
      instansnavn,
      arrangørsystem: medArrangør,
    })
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'content-length': Buffer.byteLength(side),
      'cache-control': 'no-cache',
      'referrer-policy': 'no-referrer',
    })
    res.end(req.method === 'HEAD' ? undefined : side)
  })

  /**
   * Kildekoden og lisensen (AGPL-3.0-or-later), åpen for alle, se
   * `kildekode.ts`. Fila ses etter ved hver visning, så den kan legges dit
   * uten omstart.
   */
  const kildekodefil = () => {
    const fil = oppsett.kildekode?.fil
    if (!fil) return null
    try {
      const info = statSync(fil)
      return info.isFile() ? { sti: fil, size: info.size } : null
    } catch {
      return null
    }
  }
  ruter.legg('GET', '/kildekode', ({ req, res }) => {
    const side = kildekodeside({
      instansnavn,
      url: oppsett.kildekode?.url,
      harFil: kildekodefil() !== null,
    })
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'content-length': Buffer.byteLength(side),
      'cache-control': 'no-cache',
      'referrer-policy': 'no-referrer',
    })
    res.end(req.method === 'HEAD' ? undefined : side)
  })
  ruter.legg('GET', '/kildekode.tar.gz', ({ req, res }) => {
    const info = kildekodefil()
    if (!info) throw new HttpFeil(404, 'Kildekoden ligger ikke på denne serveren.')
    res.writeHead(200, {
      'content-type': 'application/gzip',
      'content-length': info.size,
      'cache-control': 'no-cache',
      'content-disposition': 'attachment; filename="o-loyper-kildekode.tar.gz"',
    })
    if (req.method === 'HEAD') {
      res.end()
      return
    }
    const strøm = createReadStream(info.sti)
    strøm.on('error', (feil) => {
      console.error('[api] kunne ikke lese kildekoden', feil)
      res.destroy()
    })
    res.on('close', () => {
      if (!res.writableEnded) strøm.destroy()
    })
    strøm.pipe(res)
  })
}
