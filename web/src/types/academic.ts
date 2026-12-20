export interface AcademicYear {
  id: number
  name: string
  starts_on: string
  ends_on: string
  is_current: boolean
}

export interface SchoolClass {
  id: number
  name: string
  grade_level: number
}

export interface Section {
  id: number
  name: string
  class: SchoolClass
  academic_year: AcademicYear
}

export interface Subject {
  id: number
  code: string
  name: string
}
