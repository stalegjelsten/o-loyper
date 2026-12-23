import { STANDARD_APPNAVN } from './appnavn.ts'
import type { Innloggingsvalg } from '../../src/lib/tilgang.ts'

/**
 * Sida som møter en enhet som ikke er godkjent ennå.
 *
 * Håndskrevet HTML framfor en del av appen: skallet til appen er nettopp det
 * denne sida skal stenge for, og en innlogging som må lastes ned fra det den
 * beskytter ville vært en sirkel. Dette er dessuten den ene sida som må virke på
 * en enhet uten noe cachet i det hele tatt, og den er derfor én fil uten et
 * eneste kall ut.
 *
 * Fargene er appens egne (se `src/styles.css`), så det ikke ser ut som at man
 * har havnet et helt annet sted.
 *
 * Viser ett skjema per innloggingsmåte verten har valgt (se
 * `innloggingsmater.ts`), med en veksler øverst når det er flere. Med `passkey`
 * står det også en knapp for passnøkkel under, se `passkey.ts`.
 */
export function innloggingsside(
  måter: Innloggingsvalg[] = [PASSORD],
  passkey = false,
  navn = STANDARD_APPNAVN,
): string {
  const flere = måter.length > 1
  const velger = flere
    ? `<div class="velger" role="tablist">${måter
        .map(
          (måte, i) =>
            `<button type="button" role="tab" data-velg="${trygt(måte.id)}" aria-selected="${i === 0}">${trygt(måte.navn)}</button>`,
        )
        .join('')}</div>`
    : ''
  const skjemaer = måter
    .map(
      (måte, i) => `
    <section data-mate="${trygt(måte.id)}"${i === 0 ? '' : ' hidden'}>
      <p>${trygt(måte.hjelp)}</p>
${måte.felt
  .map(
    (felt) => `      <label for="${trygt(måte.id)}-${trygt(felt.navn)}">${trygt(felt.etikett)}</label>
      <input
        id="${trygt(måte.id)}-${trygt(felt.navn)}"
        name="${trygt(felt.navn)}"
        type="${felt.type}"
        autocomplete="${trygt(felt.autocomplete)}"
        autocapitalize="off"
        autocorrect="off"
        spellcheck="false"
      />`,
  )
  .join('\n')}
    </section>`,
    )
    .join('')

  return `<!doctype html>
<html lang="nb">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="theme-color" content="#7a1fa2" />
<meta name="robots" content="noindex" />
<link rel="icon" href="/favicon.png" sizes="48x48" />
<title>${trygt(navn)}</title>
<style>
${SIDESTIL}</style>
</head>
<body>
  <form id="skjema" autocomplete="on">
    <h1>${trygt(navn)}</h1>
    ${velger}${skjemaer}

    <button type="submit" id="knapp">Logg inn</button>${
      passkey
        ? `
    <button type="button" id="passkey" hidden>Logg inn med passnøkkel</button>`
        : ''
    }
    <p class="feil" id="feil" role="alert"></p>
    <p class="personvern"><a href="/personvern">Personvern</a> · <a href="/kildekode">Kildekode og lisens</a></p>
  </form>

<script>
  // En gjestelenke til enkelte løyper (\`#/del/NØKKEL\`) slipper inn uten
  // innlogging. Nøkkelen sendes til serveren, som gir en kapsel for appen om
  // den gjelder, se \`POST /api/gjest\`. Gjelder den ikke, er det en vanlig
  // delelenke, og innloggingen står der som før.
  ;(function () {
    var m = /^#\\/del\\/([A-Za-z0-9-]+)/.exec(location.hash)
    if (!m) return
    document.body.style.visibility = 'hidden'
    fetch('/api/gjest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 'nøkkel': m[1].toUpperCase() }),
    })
      .then(function (svar) {
        if (svar.ok) location.reload()
        else document.body.style.visibility = ''
      })
      .catch(function () { document.body.style.visibility = '' })
  })()

  // Etter innloggingen: tilbake dit man kom fra, eller til en side på
  // serveren oppgitt med \`?til=/lop…\` (resultatsidene og løpsarkivet) eller
  // \`?til=/mcp/autoriser…\` (godkjenningen av en assistent, se mcp/server.ts).
  function videre() {
    var til = new URLSearchParams(location.search).get('til')
    if (til && (/^\\/lop(\\/[0-9]{6}(\\/kart)?)?(\\?[^\\r\\n]*)?$/.test(til) ||
        /^\\/mcp\\/autoriser\\?[^\\r\\n]*$/.test(til))) location.href = til
    else location.reload()
  }

  var skjema = document.getElementById('skjema')
  var knapp = document.getElementById('knapp')
  var feil = document.getElementById('feil')
  var deler = [].slice.call(document.querySelectorAll('section[data-mate]'))
  var valg = [].slice.call(document.querySelectorAll('[data-velg]'))

  // Bare feltene i måten som er valgt, skal være påkrevd — og bare de skal
  // nettleseren tilby å fylle ut.
  function vis(id) {
    deler.forEach(function (del) {
      var valgt = del.getAttribute('data-mate') === id
      del.hidden = !valgt
      ;[].forEach.call(del.querySelectorAll('input'), function (felt) {
        felt.required = valgt
        felt.disabled = !valgt
      })
    })
    valg.forEach(function (v) {
      v.setAttribute('aria-selected', String(v.getAttribute('data-velg') === id))
    })
    var første = aktiv().querySelector('input')
    if (første) første.focus()
  }

  function aktiv() {
    return deler.filter(function (del) { return !del.hidden })[0]
  }

  valg.forEach(function (v) {
    v.addEventListener('click', function () {
      feil.textContent = ''
      vis(v.getAttribute('data-velg'))
    })
  })
  vis(deler[0].getAttribute('data-mate'))

  skjema.addEventListener('submit', function (e) {
    e.preventDefault()
    feil.textContent = ''
    knapp.disabled = true

    var del = aktiv()
    var kropp = { 'måte': del.getAttribute('data-mate') }
    ;[].forEach.call(del.querySelectorAll('input'), function (felt) {
      kropp[felt.name] = felt.value
    })

    fetch('/api/logg-inn', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(kropp),
    })
      .then(function (svar) {
        if (svar.ok) {
          // Adressen beholdes som den er, med et eventuelt delingsnøkkel-fragment
          // i behold — den som fikk en delelenke skal komme dit lenka pekte.
          videre()
          return null
        }
        return svar.json().catch(function () { return {} })
      })
      .then(function (svar) {
        if (!svar) return
        knapp.disabled = false
        feil.textContent = svar.error || 'Innloggingen gikk ikke.'
        var passord = del.querySelector('input[type=password]')
        if (passord) passord.select()
      })
      .catch(function () {
        knapp.disabled = false
        feil.textContent = 'Fikk ikke kontakt med serveren. Sjekk dekningen.'
      })
  })

  // --- Passnøkkel -----------------------------------------------------------
  //
  // Det samme som \`src/lib/passkey.ts\` gjør i appen, skrevet om igjen her:
  // denne sida kan ikke laste noe av appen.
  var passkey = document.getElementById('passkey')

  function fraB64(tekst) {
    var rå = atob(tekst.replace(/-/g, '+').replace(/_/g, '/'))
    var byte = new Uint8Array(rå.length)
    for (var i = 0; i < rå.length; i++) byte[i] = rå.charCodeAt(i)
    return byte.buffer
  }

  function tilB64(buffer) {
    if (!buffer) return undefined
    var byte = new Uint8Array(buffer)
    var rå = ''
    for (var i = 0; i < byte.length; i++) rå += String.fromCharCode(byte[i])
    return btoa(rå).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '')
  }

  function send(sti, kropp) {
    return fetch(sti, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(kropp || {}),
    }).then(function (svar) {
      return svar.json().catch(function () { return {} }).then(function (data) {
        if (!svar.ok) throw new Error(data.error || 'Innloggingen gikk ikke.')
        return data
      })
    })
  }

  if (passkey && window.PublicKeyCredential && navigator.credentials) {
    passkey.hidden = false
    passkey.addEventListener('click', function () {
      feil.textContent = ''
      passkey.disabled = true
      send('/api/passkey/logg-inn/valg')
        .then(function (start) {
          return navigator.credentials
            .get({
              publicKey: {
                challenge: fraB64(start.valg.challenge),
                rpId: start.valg.rpId,
                timeout: start.valg.timeout,
                userVerification: start.valg.userVerification,
              },
            })
            .then(function (nøkkel) {
              return send('/api/passkey/logg-inn', {
                flyt: start.flyt,
                svar: {
                  id: nøkkel.id,
                  rawId: tilB64(nøkkel.rawId),
                  type: nøkkel.type,
                  response: {
                    clientDataJSON: tilB64(nøkkel.response.clientDataJSON),
                    authenticatorData: tilB64(nøkkel.response.authenticatorData),
                    signature: tilB64(nøkkel.response.signature),
                    userHandle: tilB64(nøkkel.response.userHandle),
                  },
                  clientExtensionResults: nøkkel.getClientExtensionResults(),
                  authenticatorAttachment: nøkkel.authenticatorAttachment || undefined,
                },
              })
            })
        })
        .then(function () { videre() })
        .catch(function (err) {
          passkey.disabled = false
          // Den som lukker ruta fra enheten, har ombestemt seg. Det er ingen feil.
          if (err && (err.name === 'NotAllowedError' || err.name === 'AbortError')) return
          feil.textContent = (err && err.message) || 'Innloggingen gikk ikke.'
        })
    })
  }
</script>
</body>
</html>
`
}

/** Det felles passordet, slik sida så ut før måtene fantes. */
const PASSORD: Innloggingsvalg = {
  id: 'passord',
  navn: 'Passord',
  hjelp: 'Skriv passordet én gang. Denne enheten blir husket etterpå.',
  felt: [
    { navn: 'passord', etikett: 'Passord', type: 'password', autocomplete: 'current-password' },
  ],
}

function trygt(tekst: string): string {
  return tekst
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Stilen til sidene serveren serverer selv, utenfor appen: innloggingssida og
 * invitasjonssida (`invitasjonsside.ts`). Fargene er appens egne.
 */
export const SIDESTIL = `  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    min-height: 100dvh;
    display: grid;
    place-items: center;
    padding: 1.5rem;
    background: #f4f4f6;
    color: #16161a;
    font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  }
  form {
    width: min(24rem, 100%);
    background: #fff;
    border: 1px solid #d5d5de;
    border-radius: 14px;
    padding: 1.5rem;
    box-shadow: 0 2px 12px rgb(0 0 0 / 0.14);
  }
  h1 { margin: 0 0 0.75rem; font-size: 1.35rem; color: #7a1fa2; }
  p.personvern { margin: 1rem 0 0; text-align: center; font-size: 0.82rem; }
  p.personvern a { color: #5c5c6b; }
  p { margin: 0 0 1.1rem; color: #5c5c6b; font-size: 0.92rem; }
  label { display: block; font-size: 0.85rem; color: #5c5c6b; margin: 0.8rem 0 0.3rem; }
  section label:first-of-type { margin-top: 0; }
  input {
    width: 100%;
    padding: 0.7rem 0.8rem;
    font-size: 1rem;
    border: 1px solid #d5d5de;
    border-radius: 10px;
    background: #fff;
    color: inherit;
  }
  input:focus-visible, button:focus-visible { outline: 2px solid #b0009e; outline-offset: 1px; }
  .velger {
    display: flex;
    gap: 0.25rem;
    padding: 0.25rem;
    margin: 0 0 1rem;
    background: #f4f4f6;
    border-radius: 10px;
  }
  .velger button {
    flex: 1;
    padding: 0.45rem 0.5rem;
    font-size: 0.92rem;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: #5c5c6b;
    cursor: pointer;
  }
  .velger button[aria-selected="true"] {
    background: #fff;
    color: #16161a;
    font-weight: 600;
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.14);
  }
  #knapp {
    width: 100%;
    margin-top: 1rem;
    padding: 0.75rem 1rem;
    font-size: 1rem;
    font-weight: 600;
    border: 0;
    border-radius: 10px;
    background: #7a1fa2;
    color: #fff;
    cursor: pointer;
  }
  #knapp:disabled { opacity: 0.6; cursor: default; }
  #passkey {
    width: 100%;
    margin-top: 0.6rem;
    padding: 0.7rem 1rem;
    font-size: 1rem;
    border: 1px solid #d5d5de;
    border-radius: 10px;
    background: #fff;
    color: #7a1fa2;
    cursor: pointer;
  }
  #passkey:disabled { opacity: 0.6; cursor: default; }
  .feil { margin: 0.9rem 0 0; color: #c62828; font-size: 0.9rem; }
  .feil:empty { display: none; }
`

/** Gjør tekst trygg å sette inn i HTML. */
export const tryggHtml = trygt

/**
 * Serialiserer en verdi som JSON trygt for innbygging i en `<script>`-blokk:
 * unngår at `</script>`, `<!--` eller linjeskift bryter ut av skriptet.
 */
export function tryggJsonISkript(verdi: unknown): string {
  return JSON.stringify(verdi)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}
