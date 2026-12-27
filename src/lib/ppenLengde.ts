import { alleVarianter } from './gafling'
import { parsePpen } from './ppen'

/**
 * .ppen-fila med lengden Purple Pen skal vise, der løypa måles langs korteste
 * lovlige vei.
 *
 * Purple Pen hopper over attributtene våre og måler langs strekene, og en
 * sprintløype ble da ofte en femdel kortere der enn i appen. Programmet har et
 * eget felt for en oppgitt lengde (`course-length`, i meter), og det fylles ut i
 * fila som lastes ned. Appens egen fil røres ikke. En løype uten `layout-length`
 * er ikke målt av appen, og lengden løypeleggeren har skrevet i Purple Pen, står.
 */
export function ppenMedOppgittLengde(tekst: string): string {
  if (!tekst.includes(' layout-length="')) return tekst
  const event = parsePpen(tekst)
  return tekst.replace(
    /(<course\s[^>]*?layout-length="(legal|straight)"[^>]*>)([\s\S]*?<\/course>)/g,
    (_, start: string, slag: string, resten: string) => {
      const løype = event.courses.find((l) => l.id === /\sid="([^"]*)"/.exec(start)?.[1])
      let lengde = 0
      if (slag === 'legal' && løype && løype.lengthM > 0) {
        // Purple Pen har én lengde for alle gaflingene: midten av dem.
        const m = løype.ledd?.length ? alleVarianter(event, løype).map((v) => v.lengdeM) : [løype.lengthM]
        lengde = Math.round((Math.min(...m) + Math.max(...m)) / 2)
      }
      return (
        start +
        resten.replace(/<options\b([^>]*?)\s*(\/?)>/, (_o, attributter: string, slutt: string) => {
          const uten = attributter.replace(/\s+course-length="[^"]*"/, '')
          return `<options${uten}${lengde > 0 ? ` course-length="${lengde}"` : ''}${slutt ? ' /' : ''}>`
        })
      )
    },
  )
}
