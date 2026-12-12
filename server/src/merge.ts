import { flettSvar } from '../../src/lib/annotations.ts'
import { flettAnnotasjon, flettOppgave, skalErstatte } from '../../src/lib/flett.ts'
import { flettStatus, sammeStatus } from '../../src/lib/statusflett.ts'

/**
 * Reglene for hva som skjer når to enheter har endret det samme.
 *
 * Dette er hele grunnen til at det finnes en server: ute i skogen er dekningen
 * flekkvis, og to telefoner kan ha jobbet i timevis uten å se hverandre. Når de
 * omsider møtes, må utfallet være forutsigbart — og det må aldri være slik at
 * en enhet som har vært offline kan trekke tilbake noe andre har gjort i
 * mellomtiden.
 *
 * Selve flettelogikken bor i `src/lib/flett.ts` og `src/lib/statusflett.ts`,
 * som enheten også bruker direkte, så server og klient aldri kan være uenige.
 */
export { flettAnnotasjon, flettOppgave, flettStatus, flettSvar, sammeStatus, skalErstatte }
