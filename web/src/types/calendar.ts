/** A holiday or other closure: no school from starts_on to ends_on, both included. */
export interface SchoolClosure {
  id: number
  name: string
  starts_on: string
  ends_on: string
}

/** GET /calendar */
export interface SchoolCalendar {
  /** ISO weekdays: 1 = Monday ... 7 = Sunday. */
  weekly_days_off: number[]
  closures: SchoolClosure[]
}

/** Why there is no school on a day: a weekly day off, or a named closure. */
export interface DayOff {
  type: 'weekly' | 'closure'
  name: string | null
}
