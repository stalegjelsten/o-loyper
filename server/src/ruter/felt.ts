import { createReadStream } from 'node:fs'
import type { Annotation } from '../../../src/lib/annotations.ts'
import type { Oppgave } from '../../../src/lib/oppgaver.ts'
import { erGyldigEnhet, lesPosisjon } from '../../../src/lib/posisjon.ts'
import { lesTilstede } from '../../../src/lib/tilstede.ts'
import type { ControlStatus } from '../../../src/lib/types.ts'
import { HttpFeil, lesJson, send } from '../http.ts'
import type { Rutekontekst } from '../api.ts'

/**
 * Største vedlegg på en kommentar. Telefonen krymper bildene til rundt en
 * halv megabyte og lydklippene er korte, så dette er bare et tak.
 */
const MAKS_VEDLEGG = 15 * 1024 * 1024

/** Det laget fører i felt: status, kommentarer med vedlegg, posisjoner og loggspor, hvem som er inne, og oppgavene. */
export function feltruter(k: Rutekontekst) {
  const {
    lukket,
    gjestI,
    krev,
    gjesteposter,
    krevId,
    sendMedMerke,
    store,
    oppsett,
    gjestekommentarer,
    gjester,
    posisjoner,
    spørrer,
    tilstede,
  } = k

  // --- Feltstatus ----------------------------------------------------------

  lukket('GET', '/api/events/:kode/status', ({ req, res, params }) => {
    const lenke = gjestI(req)
    if (lenke) {
      const arrangement = krev(params.kode)
      const poster = lenke.modus === 'kontroll' ? gjesteposter(lenke, arrangement) : new Set()
      send(
        res,
        200,
        store.hentStatuser(arrangement.id).filter((s) => poster.has(s.controlId)),
        undefined,
        req,
      )
      return
    }
    const id = krevId(params.kode)
    sendMedMerke(req, res, store.merke(id, 'status'), () => store.hentStatuser(id))
  })

  lukket('POST', '/api/events/:kode/status', async ({ req, res, params }) => {
    const id = krevId(params.kode)
    const kropp = await lesJson<ControlStatus[]>(req)
    if (!Array.isArray(kropp)) throw new HttpFeil(400, 'Forventet en liste.')

    let gyldige = kropp.filter(
      (s) =>
        s &&
        typeof s === 'object' &&
        typeof s.controlId === 'string' &&
        s.controlId.length > 0 &&
        typeof s.state === 'string' &&
        s.state.length > 0,
    )
    // En kontrollør fører bare på postene i løypene sine.
    const lenke = gjestI(req)
    if (lenke) {
      const poster = gjesteposter(lenke, krev(params.kode))
      gyldige = gyldige.filter((s) => poster.has(s.controlId))
    }
    const skrevet = store.skrivStatuser(id, gyldige)
    if (skrevet > 0) oppsett.varsleStatus?.(id)
    send(res, 200, { written: skrevet })
  })

  // --- Kommentarer ---------------------------------------------------------

  lukket('GET', '/api/events/:kode/annotations', ({ req, res, params }) => {
    const id = krevId(params.kode)
    const lenke = gjestI(req)
    if (lenke) {
      send(res, 200, gjestekommentarer(lenke, id), undefined, req)
      return
    }
    sendMedMerke(req, res, store.merke(id, 'annotations'), () =>
      store.hentAnnotasjoner(id),
    )
  })

  lukket(
    'POST',
    '/api/events/:kode/annotations',
    async ({ req, res, params }) => {
      const id = krevId(params.kode)
      const kropp = await lesJson<Annotation[]>(req)
      if (!Array.isArray(kropp)) throw new HttpFeil(400, 'Forventet en liste.')

      let gyldige = kropp.filter(
        (a) =>
          a &&
          typeof a === 'object' &&
          typeof a.id === 'string' &&
          a.id.length > 0 &&
          a.geometry &&
          typeof a.geometry === 'object' &&
          typeof a.at === 'string' &&
          a.at.length > 0,
      )
      // En kontrollør skriver nye kommentarer og endrer sine egne — svarene
      // laget har gitt, står i dem — men rører ikke lagets.
      const lenke = gjestI(req)
      if (lenke) {
        const egne = gjester.egneKommentarer(lenke.id)
        const finnes = new Set(store.hentAnnotasjoner(id).map((a) => a.id))
        gyldige = gyldige.filter(
          (a) => typeof a.id === 'string' && (egne.has(a.id) || !finnes.has(a.id)),
        )
        for (const a of gyldige) gjester.merkKommentar(lenke.id, a.id)
      }
      send(res, 200, {
        written: store.skrivAnnotasjoner(id, gyldige),
      })
    },
  )

  // --- Vedlegg: bilder og lydklipp på kommentarene -------------------------
  //
  // Fila går for seg, som rå bytes, med medietypen i `Content-Type`, som
  // revisjonsfilene. Kommentaren som viser til den, synkes som før. Se
  // src/lib/vedlegg.ts for telefonens halvdel.

  const TILLATTE_BILDETYPER = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/avif',
    'image/heic',
    'image/heif',
    'image/bmp',
  ])

  lukket(
    'PUT',
    '/api/events/:kode/vedlegg/:id',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      const type = String(req.headers['content-type'] ?? '')
        .split(';')[0]
        .trim()
        .toLowerCase()
      // SVG tillates ikke: den kan inneholde skript og serveres fra egen opprinnelse.
      const lovlig =
        TILLATTE_BILDETYPER.has(type) || /^audio\/[\w.+-]{1,40}$/.test(type)
      if (!lovlig) {
        throw new HttpFeil(415, 'Bare bilder og lyd kan legges ved.')
      }
      if (!/^[0-9a-f-]{36}$/i.test(params.id)) {
        throw new HttpFeil(400, 'Ugyldig vedleggs-id.')
      }
      const oppgitt = Number(req.headers['content-length'])
      if (Number.isFinite(oppgitt) && oppgitt > MAKS_VEDLEGG) {
        throw new HttpFeil(413, 'Vedlegget er for stort.')
      }
      // Et vedlegg endres aldri: er det alt lastet opp, blir originalen stående.
      const eksisterende = store.vedleggInfo(arrangement.id, params.id)
      if (eksisterende) {
        req.resume()
        send(res, 200, { byteLength: eksisterende.size })
        return
      }
      const skrevet = await store.skrivVedlegg(arrangement.id, params.id, type, req, MAKS_VEDLEGG)
      if (skrevet === 'for-stor') throw new HttpFeil(413, 'Vedlegget er for stort.')
      if (skrevet === 0) throw new HttpFeil(400, 'Tom fil.')
      send(res, 200, { byteLength: skrevet })
    },
  )

  lukket('GET', '/api/events/:kode/vedlegg/:id', ({ req, res, params }) => {
    const arrangement = krev(params.kode)
    if (!/^[0-9a-f-]{36}$/i.test(params.id)) {
      throw new HttpFeil(400, 'Ugyldig vedleggs-id.')
    }
    const lenke = gjestI(req)
    if (lenke) {
      const harVedlegg = gjestekommentarer(lenke, arrangement.id).some((a) =>
        a.vedlegg?.some((v) => v.id === params.id),
      )
      if (!harVedlegg) throw new HttpFeil(404, 'Vedlegget er ikke lastet opp ennå.')
    }
    const info = store.vedleggInfo(arrangement.id, params.id)
    if (!info) throw new HttpFeil(404, 'Vedlegget er ikke lastet opp ennå.')
    res.writeHead(200, {
      'content-type': info.type,
      'content-length': info.size,
      // Et vedlegg endres aldri: en ny fil får ny id.
      'cache-control': 'private, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
    })
    if (req.method === 'HEAD') {
      res.end()
      return
    }
    const strøm = createReadStream(info.sti)
    strøm.on('error', (feil) => {
      console.error('[api] kunne ikke lese vedlegg', params.id, feil)
      res.destroy()
    })
    res.on('close', () => {
      if (!res.writableEnded) strøm.destroy()
    })
    strøm.pipe(res)
  })

  // --- Posisjoner ----------------------------------------------------------
  //
  // Bare i minnet, med vilje: en posisjon er ferskvare, og en omstart som
  // glemmer dem alle koster ingenting — telefonene sender på nytt innen et
  // minutt. Det som aldri ble skrevet til disk, kan heller ikke lekke derfra.
  // Se `src/lib/posisjon.ts`.

  lukket('GET', '/api/events/:kode/posisjoner', ({ req, res, params }) => {
    if (gjestI(req)) return send(res, 200, [], undefined, req)
    send(res, 200, posisjoner.hent(krevId(params.kode), Date.now()), undefined, req)
  })

  /** Loggsporene: punktene hver enhet har delt i dag. Se `Posisjonslager.hentSpor`. */
  lukket('GET', '/api/events/:kode/spor', ({ req, res, params }) => {
    if (gjestI(req)) return send(res, 200, [], undefined, req)
    send(res, 200, posisjoner.hentSpor(krevId(params.kode), Date.now()), undefined, req)
  })

  lukket('DELETE', '/api/events/:kode/spor/:enhet', ({ res, params }) => {
    const arrangement = krev(params.kode)
    if (!erGyldigEnhet(params.enhet)) throw new HttpFeil(400, 'Ugyldig enhet.')
    posisjoner.fjernSpor(arrangement.id, params.enhet)
    send(res, 200, { ok: true })
  })

  lukket(
    'PUT',
    '/api/events/:kode/posisjoner/:enhet',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      if (!erGyldigEnhet(params.enhet)) {
        throw new HttpFeil(400, 'Ugyldig enhet.')
      }
      const melding = lesPosisjon(await lesJson<unknown>(req, 4 * 1024))
      if (!melding) throw new HttpFeil(400, 'Ugyldig posisjon.')
      posisjoner.sett(arrangement.id, params.enhet, melding, Date.now())
      send(res, 200, { ok: true })
    },
  )

  // --- Hvem som er inne ----------------------------------------------------
  //
  // Bare i minnet, som posisjonene. Livstegnet svarer med de andre, så det er
  // ett kall hvert tjuende sekund. Se `src/lib/tilstede.ts`.

  lukket(
    'PUT',
    '/api/events/:kode/tilstede/:enhet',
    async ({ req, res, params }) => {
      const arrangement = krev(params.kode)
      if (!erGyldigEnhet(params.enhet)) throw new HttpFeil(400, 'Ugyldig enhet.')
      const melding = lesTilstede(await lesJson<unknown>(req, 4 * 1024))
      if (!melding) throw new HttpFeil(400, 'Ugyldig melding.')
      // Kjenner serveren brukeren, er det navnet derfra som står.
      const hvem = spørrer(req).hvem
      if (hvem?.slag === 'bruker') melding.navn = hvem.bruker.navn
      const nå = Date.now()
      tilstede.sett(arrangement.id, params.enhet, melding, nå)
      send(res, 200, tilstede.hent(arrangement.id, nå, params.enhet))
    },
  )

  lukket('DELETE', '/api/events/:kode/posisjoner/:enhet', ({ res, params }) => {
    const arrangement = krev(params.kode)
    if (!erGyldigEnhet(params.enhet)) throw new HttpFeil(400, 'Ugyldig enhet.')
    posisjoner.fjern(arrangement.id, params.enhet)
    send(res, 200, { ok: true })
  })

  // --- Oppgaver ------------------------------------------------------------

  lukket('GET', '/api/events/:kode/oppgaver', ({ req, res, params }) => {
    if (gjestI(req)) return send(res, 200, [], undefined, req)
    const id = krevId(params.kode)
    sendMedMerke(req, res, store.merke(id, 'oppgaver'), () => store.hentOppgaver(id))
  })

  lukket('POST', '/api/events/:kode/oppgaver', async ({ req, res, params }) => {
    const id = krevId(params.kode)
    const kropp = await lesJson<Oppgave[]>(req)
    if (!Array.isArray(kropp)) throw new HttpFeil(400, 'Forventet en liste.')

    const gyldige = kropp.filter(
      (o) =>
        o &&
        typeof o === 'object' &&
        typeof o.id === 'string' &&
        o.id.length > 0 &&
        typeof o.trinn === 'string' &&
        o.trinn.length > 0 &&
        typeof o.at === 'string' &&
        o.at.length > 0,
    )
    send(res, 200, { written: store.skrivOppgaver(id, gyldige) })
  })
}
