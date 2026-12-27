import {
  arkMm,
  iBiblioteket as stårIBiblioteket,
  type Bibliotekløype,
  type Bibliotektrening,
  ordneBibliotek,
} from '../../../src/lib/bibliotek.ts'
import { grunnløype, grunnløyper, stemplingsposter } from '../../../src/lib/klokkelop.ts'
import { erLøypebildeId } from '../../../src/lib/loypebilder.ts'
import { HttpFeil, send } from '../http.ts'
import { tryggHtml } from '../innlogging.ts'
import { medSkriptNonce } from '../sikkerhet.ts'
import type { LagretKlokkeløp } from '../klokkelop.ts'
import type { Rutekontekst } from '../api.ts'

/**
 * Treningsbiblioteket, se `src/lib/bibliotek.ts`: klokkeløpene verten har
 * lagt ut for klubben. Alle som er logget inn (en bruker eller med det felles
 * passordet) ser dem, uten å ha tilgang til arrangementet; gjester og andre
 * tjenester gjør ikke. Løypene gis ut som løypebildet, og ingenting annet fra
 * arrangementet.
 */
export function bibliotekruter(k: Rutekontekst) {
  const { lukket, klokkeløp, store, erInnlogget } = k

  type Req = import('node:http').IncomingMessage

  const krevKlubben = (req: Req) => {
    if (!erInnlogget(req)) throw new HttpFeil(403, 'Treningsbiblioteket er bare for klubben.', 'ikke-klubben')
  }

  /** Løpet med koden, når det ligger i biblioteket. */
  const iBiblioteket = (kode: string | undefined): LagretKlokkeløp => {
    const løp = klokkeløp.medKode(kode ?? '')
    if (!løp || !stårIBiblioteket(løp.bibliotek, Date.now())) {
      throw new HttpFeil(404, 'Treningen ligger ikke i biblioteket.', 'ukjent-trening')
    }
    return løp
  }

  lukket('GET', '/api/bibliotek', ({ req, res }) => {
    krevKlubben(req)
    const treninger: Bibliotektrening[] = klokkeløp.bibliotek().map((løp) => {
      const bilder = store.hentLøypebilder(løp.eventId)
      return {
        kode: løp.kode,
        tittel: løp.tittel,
        beskrivelse: løp.bibliotek.beskrivelse,
        lagtUt: løp.bibliotek.lagtUt,
        hjelp: løp.hjelp,
        radius: løp.radius,
        antall: løp.antall,
        ...(løp.bibliotek.til != null ? { til: løp.bibliotek.til } : {}),
        løyper: grunnløyper(løp.løyper).map(({ id, navn, varianter }): Bibliotekløype => {
          const l = varianter[0]
          const bilde = bilder.get(id)
          return {
            id,
            navn,
            lengde: l.lengde,
            poster: stemplingsposter(l).length,
            ...(l.klasser && l.klasser.length > 1 ? { klasser: l.klasser } : {}),
            ...(l.poeng ? { poeng: true as const } : {}),
            ...(bilde ? { ark: arkMm(bilde.bredde, bilde.høyde) } : {}),
          }
        }),
      }
    })
    send(res, 200, { treninger: ordneBibliotek(treninger) }, { 'cache-control': 'no-store' })
  })

  /** Løypebildet til en løype i en trening i biblioteket, som JPEG. */
  lukket('GET', '/api/bibliotek/:lopskode/loyper/:fil', ({ req, res, params }) => {
    krevKlubben(req)
    const løp = iBiblioteket(params.lopskode)
    const id = /^(.+)\.jpg$/.exec(params.fil ?? '')?.[1]
    const jpeg =
      erLøypebildeId(id) && løp.løyper.some((l) => grunnløype(l) === id) ? store.hentLøypebilde(løp.eventId, id) : null
    if (!jpeg) throw new HttpFeil(404, 'Løypa har ikke noe bilde ennå.', 'ukjent-bilde')
    res.writeHead(200, {
      'content-type': 'image/jpeg',
      'content-length': jpeg.length,
      'cache-control': 'private, no-cache',
      'x-content-type-options': 'nosniff',
    })
    res.end(req.method === 'HEAD' ? undefined : jpeg)
  })

  /**
   * Utskriftssida for en løype: løypebildet på et ark av samme størrelse,
   * uten marger, og utskriftsdialogen med en gang.
   */
  lukket('GET', '/bibliotek/:lopskode/:loype', ({ req, res, params }) => {
    krevKlubben(req)
    const løp = iBiblioteket(params.lopskode)
    const løype = grunnløyper(løp.løyper).find((l) => l.id === params.loype)
    const bilde = løype ? store.hentLøypebilder(løp.eventId).get(løype.id) : undefined
    if (!løype || !bilde) throw new HttpFeil(404, 'Løypa har ikke noe bilde ennå.', 'ukjent-bilde')
    const ark = arkMm(bilde.bredde, bilde.høyde)
    const src = `/api/bibliotek/${encodeURIComponent(løp.kode)}/loyper/${encodeURIComponent(løype.id)}.jpg`
    const { html, csp } = medSkriptNonce(utskriftsside(`${løp.tittel} – ${løype.navn}`, src, ark))
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'content-length': Buffer.byteLength(html),
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
      'content-security-policy': csp,
    })
    res.end(req.method === 'HEAD' ? undefined : html)
  })
}

/** Sida som skriver ut ett løypebilde i riktig størrelse. */
export function utskriftsside(tittel: string, src: string, ark: { bredde: number; høyde: number }): string {
  const t = tryggHtml(tittel)
  return `<!doctype html>
<html lang="nb">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" />
<title>${t}</title>
<style>
  @page { size: ${ark.bredde}mm ${ark.høyde}mm; margin: 0; }
  body { margin: 0; font: 15px/1.4 system-ui, sans-serif; background: #e6e6ec; color: #16161a; }
  .linje { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; padding: 10px 16px; background: #fff; border-bottom: 1px solid #d5d5de; }
  .linje h1 { font-size: 16px; margin: 0; flex: 1; }
  .linje button { font: inherit; padding: 6px 14px; border-radius: 8px; border: 0; background: #7a1fa2; color: #fff; cursor: pointer; }
  .linje p { margin: 0; color: #5c5c6b; font-size: 13px; width: 100%; }
  img { display: block; margin: 16px auto; max-width: calc(100% - 32px); height: auto; box-shadow: 0 2px 10px rgb(0 0 0 / 0.2); background: #fff; }
  @media print {
    body { background: none; }
    .linje { display: none; }
    img { margin: 0; max-width: none; width: ${ark.bredde}mm; height: ${ark.høyde}mm; box-shadow: none; }
  }
</style>
</head>
<body>
<div class="linje">
  <h1>${t}</h1>
  <button type="button" id="skriv">Skriv ut</button>
  <p>Arket er ${ark.bredde} × ${ark.høyde} mm. Velg «Faktisk størrelse» (100 %) i utskriften, så målestokken stemmer.</p>
</div>
<img src="${tryggHtml(src)}" alt="${t}" />
<script>
  const knapp = document.getElementById('skriv')
  knapp.addEventListener('click', () => window.print())
  const bilde = document.querySelector('img')
  const skriv = () => setTimeout(() => window.print(), 100)
  if (bilde.complete) skriv()
  else bilde.addEventListener('load', skriv, { once: true })
</script>
</body>
</html>`
}
