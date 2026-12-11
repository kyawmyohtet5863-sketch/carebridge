/** GET /school/timezone */
export interface SchoolTimezone {
  timezone: string
  /** Every timezone, with its local time when this was read (ISO 8601 with offset). */
  options: { id: string; now: string }[]
}
