import { createReadStream } from 'node:fs'
import { silPpen } from '../../../src/lib/gjestelenke.ts'
import { lesDeltGeoref } from '../../../src/lib/georefsynk.ts'
import type { Revision } from '../../../src/lib/revisions.ts'
import { HttpFeil, lesJson, MAKS_KROPP, send } from '../http.ts'
import type { Rutekontekst } from '../api.ts'
import { vedlegg, harMerke } from './felles.ts'
import { serKart } from './kartarkiv.ts'

/** Formen `Store` krever av en id som skal bli et filnavn. */
const UUID = /^[0-9a-f-]{36}$/i

/** Georefereringen og versjonene av kart og løyper, med filene. */
export function versjonsruter(k: Rutekontekst) {
  const {
    lukket,
    krevId,
    sendMedMerke,
    store,
    gjestI,
    silRevisjon,
    kanSiles,
    krev,
    krevRett,
    løyperFor,
    kartarkiv,
    erAdministrator,
    harKartarkiv,
    harKartfiler,
  } = k

  // --- Georeferering -------------------------------------------------------

  /**
   * Den gjeldende georefereringen, se src/lib/georefsynk.ts. `null` når ingen
   * har lagret noen, og hver enhet bruker kartfilas egen.
   */
  lukket('GET', '/api/events/:kode/georef', ({ req, res, params }) => {
    const id = krevId(params.kode)
    sendMedMerke(req, res, store.merke(id, 'georef'), () => store.hentGeoref(id))
  })

  /** Lagrer georefereringen hvis den er nyest, og svarer med den som gjelder. */
  lukket('PUT', '/api/events/:kode/georef', async ({ req, res, params }) => {
    const id = krevId(params.kode)
    const delt = lesDeltGeoref(await lesJson<unknown>(req))
    if (!delt) throw new HttpFeil(400, 'Ugyldig georeferering.')
    send(res, 200, store.skrivGeoref(id, delt))
  })

  // --- Revisjoner ----------------------------------------------------------

  lukket('GET', '/api/events/:kode/revisions', ({ req, res, params, url }) => {
    const id = krevId(params.kode)
    const slank = url.searchParams.get('slank') === '1'
    const lenke = gjestI(req)
    if (lenke) {
      const liste = slank ? store.hentRevisjonerSlank(id) : store.hentRevisjoner(id)
      send(
        res,
        200,
        liste.map((rev) => ({
          ...silRevisjon(lenke, rev),
          hasFile: store.harFil(rev.id) && (rev.kind === 'kart' || kanSiles(rev as Revision)),
        })),
        undefined,
        req,
      )
      return
    }
    const baseMerke = store.merke(id, 'revisions')
    const etag = slank ? `${baseMerke.slice(0, -1)}-s"` : baseMerke
    sendMedMerke(req, res, etag, () => {
      const liste = slank
        ? store.hentRevisjonerSlank(id)
        : store.hentRevisjoner(id)
      return liste.map((rev) => ({
        ...rev,
        hasFile: store.harFil(rev.id),
      }))
    })
  })

  lukket('GET', '/api/events/:kode/revisions/:id', ({ req, res, params }) => {
    const id = krevId(params.kode)
    const revisjon = store.finnRevisjon(params.id)
    if (!revisjon || revisjon.eventId !== id) {
      throw new HttpFeil(404, 'Ukjent versjon.')
    }
    const lenke = gjestI(req)
    if (lenke) {
      send(
        res,
        200,
        {
          ...silRevisjon(lenke, revisjon),
          hasFile: store.harFil(revisjon.id) && (revisjon.kind === 'kart' || kanSiles(revisjon)),
        },
        undefined,
        req,
      )
      return
    }
    send(res, 200, { ...revisjon, hasFile: store.harFil(revisjon.id) }, undefined, req)
  })

  lukket(
    'POST',
    '/api/events/:kode/revisions',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      const revisjon = await lesJson<Revision>(req)
      if (
        !revisjon?.id ||
        !revisjon.kind ||
        !Number.isInteger(revisjon.n) ||
        revisjon.n <= 0 ||
        typeof revisjon.at !== 'string' ||
        !revisjon.at
      ) {
        throw new HttpFeil(400, 'Mangler id, art, tidspunkt eller versjonsnummer.')
      }
      if (revisjon.kind !== 'løype' && revisjon.kind !== 'kart') {
        throw new HttpFeil(400, 'Ukjent art. Forventet «løype» eller «kart».')
      }
      krevRett(req, revisjon.kind === 'kart' ? 'kart' : 'løyper')
      // Fila får id-en som navn på disk, se `Store`. Sjekkes her framfor å
      // komme ut som en serverfeil når fila lastes opp etterpå.
      if (typeof revisjon.id !== 'string' || !UUID.test(revisjon.id)) {
        throw new HttpFeil(400, 'Ugyldig versjons-id.')
      }
      const skrevet = store.skrivRevisjon(arrangement.id, revisjon)
      if (!skrevet) {
        throw new HttpFeil(409, 'Versjonen hører til et annet arrangement.')
      }
      send(res, 201, skrevet)
    },
  )

  /**
   * Fila lastes opp for seg, som rå bytes.
   *
   * Alternativet — multipart sammen med metadataene — ville krevd en parser for
   * et format vi ellers ikke trenger. To kall er både enklere og lettere å ta
   * opp igjen: metadataene ligger inne, og opplastingen kan gjentas alene til
   * den går gjennom.
   */
  lukket(
    'PUT',
    '/api/events/:kode/revisions/:id/file',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      const revisjon = store.finnRevisjon(params.id)
      if (!revisjon || revisjon.eventId !== arrangement.id) {
        throw new HttpFeil(404, 'Ukjent versjon.')
      }
      krevRett(req, revisjon.kind === 'kart' ? 'kart' : 'løyper')

      // Avvis overdimensjonerte opplastinger med en gang før noe skrives til disk.
      const oppgitt = Number(req.headers['content-length'])
      if (Number.isFinite(oppgitt) && oppgitt > MAKS_KROPP) {
        throw new HttpFeil(413, 'Fila er for stor.')
      }

      // Strømmes rett til disk via midlertidig fil: ingen 80–160 MB buffer i RAM
      // og ingen blokkering av event-loopen på Raspberry Pi.
      const skrevet = await store.skrivFilStrøm(revisjon.id, req, MAKS_KROPP)
      if (skrevet === 'for-stor') throw new HttpFeil(413, 'Fila er for stor.')
      if (skrevet === 0) throw new HttpFeil(400, 'Tom fil.')
      send(res, 200, { byteLength: skrevet })
    },
  )

  /**
   * Viser kartversjonen til fila til et kart i kartarkivet, framfor at appen
   * laster opp en kopi. Kroppen er \`{ kart, sha256 }\`: id-en i arkivet og
   * SHA-256 av fila appen har. Svarer \`{ lenket: true }\` når det er det
   * samme kartet, og den som spør ser det i arkivet; ellers \`{ lenket: false }\`,
   * og appen laster opp fila som vanlig. Et kart med endringer fra
   * kartredigereren er en ny fil, og lenkes aldri.
   */
  lukket(
    'PUT',
    '/api/events/:kode/revisions/:id/arkivkart',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      const revisjon = store.finnRevisjon(params.id)
      if (!revisjon || revisjon.eventId !== arrangement.id) {
        throw new HttpFeil(404, 'Ukjent versjon.')
      }
      krevRett(req, 'kart')
      const kropp = await lesJson<{ kart?: unknown; sha256?: unknown }>(req)
      const kartId = typeof kropp?.kart === 'string' && UUID.test(kropp.kart) ? kropp.kart : null
      const sha256 =
        typeof kropp?.sha256 === 'string' && /^[0-9a-f]{64}$/.test(kropp.sha256)
          ? kropp.sha256
          : null
      const kart = kartId ? kartarkiv.finn(kartId) : null
      const lenkes =
        revisjon.kind === 'kart' &&
        !revisjon.endringer &&
        sha256 !== null &&
        !!kart?.klar &&
        serKart(kart, erAdministrator(req), harKartarkiv(req)) &&
        (await store.kartarkivfilSha256(kart.id)) === sha256
      if (lenkes) store.lenkTilKartarkiv(revisjon.id, kart.id)
      send(res, 200, { lenket: lenkes })
    },
  )

  lukket(
    'GET',
    '/api/events/:kode/revisions/:id/file',
    ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      const revisjon = store.finnRevisjon(params.id)
      if (!revisjon || revisjon.eventId !== arrangement.id) {
        throw new HttpFeil(404, 'Ukjent versjon.')
      }

      const info = store.filInfo(revisjon.id)
      if (!info) throw new HttpFeil(404, 'Versjonen har ingen fil.')

      // En gjest får løypefila silt for løypene sine, bygget for hvert kall
      // som IOF XML-en. Den er liten; kartfila strømmes som for alle andre.
      const lenke = gjestI(req)
      if (lenke && revisjon.kind === 'løype') {
        const fil = kanSiles(revisjon) ? store.lesFil(revisjon.id) : null
        if (!fil) throw new HttpFeil(404, 'Versjonen har ingen fil.')
        const kropp = Buffer.from(
          silPpen(fil.toString('utf8'), løyperFor(lenke, revisjon.event)),
          'utf8',
        )
        res.writeHead(200, {
          'content-type': 'application/octet-stream',
          'content-length': kropp.length,
          'cache-control': 'private, no-store',
          'content-disposition': vedlegg(revisjon.fileName),
        })
        res.end(kropp)
        return
      }

      // Et kart fra kartarkivet til en som bare skal bruke kartene
      // (`Bruker.kartfiler`): appen får fila og tegner av den, men nettleseren
      // skal ikke ta vare på den, og den har ikke noe filnavn å lagres under.
      if (revisjon.kind === 'kart' && revisjon.arkivkart && !harKartfiler(req)) {
        res.writeHead(200, {
          'content-type': 'application/octet-stream',
          'content-length': info.size,
          'cache-control': 'private, no-store',
        })
      } else {
        const etag = `"${info.size}-${Math.trunc(info.mtimeMs)}"`
        if (harMerke(req.headers['if-none-match'], etag)) {
          res.writeHead(304, { etag, 'cache-control': 'private, no-cache' }).end()
          return
        }

        res.writeHead(200, {
          'content-type': 'application/octet-stream',
          'content-length': info.size,
          etag,
          'cache-control': 'private, no-cache',
          // Filnavnet settes av appen ved nedlasting, men det hjelper å ha det
          // med for den som henter direkte med curl.
          'content-disposition': vedlegg(revisjon.fileName),
        })
      }
      // Strømmes fra disk: flere samtidige kartnedlastinger spiser ikke RAM på Pi-en.
      const strøm = createReadStream(info.sti)
      strøm.on('error', (feil) => {
        console.error('[api] kunne ikke lese revisjonsfil', revisjon.id, feil)
        res.destroy()
      })
      res.on('close', () => {
        if (!res.writableEnded) strøm.destroy()
      })
      strøm.pipe(res)
    },
  )
}
