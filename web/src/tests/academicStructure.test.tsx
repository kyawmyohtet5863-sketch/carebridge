import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { AcademicYear, SchoolClass, Section, Subject } from '../types/academic'
import { adminUser, json, mockApi, noContent, renderAt, signInAs } from './helpers'

const math: Subject = { id: 1, code: 'MATH', name: 'Mathematics' }
const history: Subject = { id: 2, code: 'HIST', name: 'History' }

describe('subjects page', () => {
  it('lists subjects', async () => {
    mockApi({ ...signInAs(adminUser), 'GET /subjects': () => json(200, { data: [math] }) })
    renderAt('/admin/subjects')

    const table = await screen.findByRole('table')
    expect(within(table).getByText('Mathematics')).toBeInTheDocument()
    expect(within(table).getByText('MATH')).toBeInTheDocument()
  })

  it('adds a subject and refreshes the list', async () => {
    let subjects = [math]
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /subjects': () => json(200, { data: subjects }),
      'POST /subjects': () => {
        subjects = [math, history]
        return json(201, { data: history })
      },
    })
    renderAt('/admin/subjects')
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText('Code'), 'hist')
    await user.type(screen.getByLabelText('Name'), 'History')
    await user.click(screen.getByRole('button', { name: 'Add subject' }))

    expect(await screen.findByText('History', { selector: 'td' })).toBeInTheDocument()
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(JSON.parse(post[1]!.body as string)).toEqual({ code: 'hist', name: 'History' })
    expect(screen.getByLabelText('Code')).toHaveValue('')
  })

  it('shows validation errors next to the field', async () => {
    mockApi({
      ...signInAs(adminUser),
      'GET /subjects': () => json(200, { data: [math] }),
      'POST /subjects': () =>
        json(422, { message: 'The code has already been taken.', errors: { code: ['The code has already been taken.'] } }),
    })
    renderAt('/admin/subjects')
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText('Code'), 'math')
    await user.type(screen.getByLabelText('Name'), 'Maths again')
    await user.click(screen.getByRole('button', { name: 'Add subject' }))

    expect(await screen.findByText('The code has already been taken.')).toBeInTheDocument()
    const code = screen.getByLabelText('Code')
    expect(code).toHaveAttribute('aria-invalid', 'true')
    expect(code).toHaveAccessibleDescription('The code has already been taken.')
  })

  it('explains why a subject in use cannot be deleted', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    mockApi({
      ...signInAs(adminUser),
      'GET /subjects': () => json(200, { data: [math] }),
      'DELETE /subjects/1': () =>
        json(409, { message: 'This subject has teacher assignments, results or covered lessons and cannot be deleted.' }),
    })
    renderAt('/admin/subjects')

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Delete Mathematics' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('cannot be deleted')
  })

  it('removes a deleted subject from the list', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    let subjects = [math, history]
    mockApi({
      ...signInAs(adminUser),
      'GET /subjects': () => json(200, { data: subjects }),
      'DELETE /subjects/2': () => {
        subjects = [math]
        return noContent()
      },
    })
    renderAt('/admin/subjects')

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Delete History' }))

    await vi.waitFor(() => expect(screen.queryByText('History', { selector: 'td' })).not.toBeInTheDocument())
    expect(screen.getByText('Mathematics', { selector: 'td' })).toBeInTheDocument()
  })

  it('does nothing when the deletion is cancelled', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    const fetchMock = mockApi({ ...signInAs(adminUser), 'GET /subjects': () => json(200, { data: [math] }) })
    renderAt('/admin/subjects')

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Delete Mathematics' }))

    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false)
  })
})

describe('sections page', () => {
  const year: AcademicYear = { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true }
  const grade7: SchoolClass = { id: 7, name: 'Grade 7', grade_level: 7 }
  const section: Section = { id: 1, name: 'A', class: grade7, academic_year: year }

  it('defaults to the current year and sends numeric ids', async () => {
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /sections': () => json(200, { data: [section] }),
      'GET /classes': () => json(200, { data: [grade7] }),
      'GET /academic-years': () => json(200, { data: [year] }),
      'POST /sections': () => json(201, { data: { ...section, id: 2, name: 'B' } }),
    })
    renderAt('/admin/sections')
    const user = userEvent.setup()

    expect(await screen.findByRole('option', { name: '2026-2027' })).toBeInTheDocument()
    expect(screen.getByLabelText('Academic year')).toHaveValue('1')

    await user.selectOptions(screen.getByLabelText('Class'), 'Grade 7')
    await user.type(screen.getByLabelText('Section name'), 'B')
    await user.click(screen.getByRole('button', { name: 'Add section' }))

    await vi.waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true))
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(JSON.parse(post[1]!.body as string)).toEqual({ class_id: 7, academic_year_id: 1, name: 'B' })
  })
})

describe('academic years page', () => {
  const thisYear: AcademicYear = { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true }
  const nextYear: AcademicYear = { id: 2, name: '2027-2028', starts_on: '2027-06-01', ends_on: '2028-03-31', is_current: false }

  it('makes a year current after explaining what changes', async () => {
    let years = [thisYear, nextYear]
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /academic-years': () => json(200, { data: years }),
      'PUT /academic-years/2': () => {
        years = [{ ...thisYear, is_current: false }, { ...nextYear, is_current: true }]
        return json(200, { data: years[1] })
      },
    })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const user = userEvent.setup()
    renderAt('/admin/academic-years')

    expect(await screen.findByText(/nothing changes until you make that year current/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Make 2026-2027 the current year' })).not.toBeInTheDocument()
    const button = await screen.findByRole('button', { name: 'Make 2027-2028 the current year' })
    await user.click(button)
    expect(confirm.mock.calls[0][0]).toMatch(/^Make 2027-2028 the current year\? Students enrolled in 2027-2028 move/)
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false)

    await user.click(button)
    expect(await screen.findByRole('button', { name: 'Make 2026-2027 the current year' })).toBeInTheDocument()
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({ name: '2027-2028', starts_on: '2027-06-01', ends_on: '2028-03-31', is_current: true })
  })
})

describe('admin navigation', () => {
  it('links to every academic structure page', async () => {
    mockApi(signInAs(adminUser))
    renderAt('/admin')

    const nav = await screen.findByRole('navigation', { name: 'Administration' })
    for (const name of ['Academic years', 'Classes', 'Sections', 'Subjects']) {
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument()
    }
  })
})
