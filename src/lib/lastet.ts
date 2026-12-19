import type { StoredEvent } from './db'
import type { OcadMapResult } from './ocadMap'
import type { CourseRevision, Revision } from './revisions'

/** Arrangementet som er åpent i appen: det lagrede, versjonene og kartet som er lest inn. */
export interface Loaded {
  stored: StoredEvent
  /** Revisjoner det finnes en fil å laste ned for. */
  nedlastbare: Set<string>
  /** Løyperevisjonen som gjelder. Løypene leses herfra, ikke fra arrangementet. */
  courseRev: CourseRevision
  mapData: OcadMapResult
  /**
   * Utsnittet `mapData` ble klippet til, se `StoredEvent.kartkropp`. Endres
   * utsnittet i løypeleggeren, leses kartet inn på nytt når man kommer tilbake.
   * `'hele'` mens kartet kalibreres, se `kalibrererHele`.
   */
  kartLestMed?: StoredEvent['kartkropp'] | 'hele'
  revisions: Revision[]
}
