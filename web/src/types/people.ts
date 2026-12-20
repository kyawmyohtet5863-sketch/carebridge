import type { Section } from './academic'

export interface LinkedGuardian {
  id: string
  name: string
  email: string
  phone: string | null
  relationship: string | null
}

export interface Student {
  id: string
  student_number: string
  name: string
  date_of_birth: string | null
  is_active: boolean
  /** Section in the most recent academic year, or null if not enrolled. */
  section: Section | null
  /** Present on the detail endpoint. */
  guardians?: LinkedGuardian[]
}

export interface LinkedStudent {
  id: string
  student_number: string
  name: string
  relationship: string | null
}

export interface Guardian {
  id: string
  name: string
  email: string
  phone: string | null
  is_active: boolean
  students?: LinkedStudent[]
}

export interface Teacher {
  id: string
  name: string
  email: string
  staff_number: string | null
  is_active: boolean
}
