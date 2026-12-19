import { STANDARD_APPNAVN } from './appnavn.ts'
import { SIDESTIL, tryggHtml, tryggJsonISkript } from './innlogging.ts'
import { type Invitasjonsinnhold, MIN_PASSORD } from './lokale.ts'

/**
 * Sida en invitasjonslenke åpner: velg navn, brukernavn og passord — eller
 * bare et nytt passord, når lenka gjelder en bruker som finnes.
 *
 * Håndskrevet HTML som innloggingssida, og av samme grunn: den som åpner
 * lenka, er ikke inne ennå, og appen er nettopp det som ligger bak
 * innloggingen. Se `lokale.ts` for hva lenka er.
 *
 * Koden står i adressen og sendes med skjemaet. Sida sier ikke mer enn lenka
 * selv gir rett til: hvilken rolle den gir, eller hvem passordet gjelder.
 */
export function invitasjonsside(
  kode: string,
  innhold: Invitasjonsinnhold | null,
  navn = STANDARD_APPNAVN,
): string {
  if (!innhold) {
    return ramme(navn, `
    <h1>${tryggHtml(navn)}</h1>
    <p>Denne lenka gjelder ikke lenger. Den kan være brukt, trukket tilbake eller
    for gammel. Be den som sendte den, om en ny.</p>
    <p><a href="/">Til innloggingen</a></p>`)
  }

  const ny = innhold.slag === 'ny'
  const felt = ny
    ? `
      <label for="navn">Navnet ditt</label>
      <input id="navn" name="navn" type="text" autocomplete="name" required maxlength="80" />
      <label for="brukernavn">Brukernavn</label>
      <input id="brukernavn" name="brukernavn" type="text" autocomplete="username"
        autocapitalize="off" autocorrect="off" spellcheck="false" required minlength="3" maxlength="64" />`
    : `
      <input name="brukernavn" type="text" autocomplete="username" value="${tryggHtml(innhold.brukernavn)}" readonly hidden />`

  return ramme(navn, `
    <h1>${tryggHtml(navn)}</h1>
    <p>${
      ny
        ? `Du er invitert${innhold.rolle === 'admin' ? ' som administrator' : ''}. Velg et brukernavn og et passord, så er du inne.`
        : `Velg et nytt passord for ${tryggHtml(innhold.navn)} (${tryggHtml(innhold.brukernavn)}).`
    }</p>
    <section>${felt}
      <label for="passord">${ny ? 'Passord' : 'Nytt passord'}</label>
      <input id="passord" name="passord" type="password" autocomplete="new-password"
        required minlength="${MIN_PASSORD}" />
      <label for="gjenta">Passordet en gang til</label>
      <input id="gjenta" type="password" autocomplete="new-password" required />
    </section>
    <button type="submit" id="knapp">${ny ? 'Lag bruker' : 'Lagre passordet'}</button>
    <p class="feil" id="feil" role="alert"></p>`, `
  var skjema = document.getElementById('skjema')
  var knapp = document.getElementById('knapp')
  var feil = document.getElementById('feil')
  var første = skjema.querySelector('input:not([hidden])')
  if (første) første.focus()

  skjema.addEventListener('submit', function (e) {
    e.preventDefault()
    feil.textContent = ''
    var passord = document.getElementById('passord').value
    if (passord !== document.getElementById('gjenta').value) {
      feil.textContent = 'De to passordene er ikke like.'
      return
    }
    var kropp = { passord: passord }
    ;['navn', 'brukernavn'].forEach(function (navn) {
      var felt = skjema.querySelector('[name=' + navn + ']')
      if (felt) kropp[navn] = felt.value
    })
    knapp.disabled = true
    fetch('/api/invitasjon/' + encodeURIComponent(${tryggJsonISkript(kode)}), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(kropp),
    })
      .then(function (svar) {
        if (svar.ok) {
          // Inne. Til appen, og bort fra adressen med koden i.
          location.replace('/')
          return null
        }
        return svar.json().catch(function () { return {} })
      })
      .then(function (svar) {
        if (!svar) return
        knapp.disabled = false
        feil.textContent = svar.error || 'Det gikk ikke.'
      })
      .catch(function () {
        knapp.disabled = false
        feil.textContent = 'Fikk ikke kontakt med serveren. Sjekk dekningen.'
      })
  })`)
}

function ramme(navn: string, innhold: string, skript = ''): string {
  return `<!doctype html>
<html lang="nb">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="theme-color" content="#7a1fa2" />
<meta name="robots" content="noindex" />
<meta name="referrer" content="no-referrer" />
<link rel="icon" href="/favicon.png" sizes="48x48" />
<title>${tryggHtml(navn)}</title>
<style>
${SIDESTIL}</style>
</head>
<body>
  <form id="skjema" autocomplete="on">${innhold}
  </form>
${skript ? `<script>${skript}\n</script>` : ''}
</body>
</html>
`
}
