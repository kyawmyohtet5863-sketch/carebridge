import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { en, type MessageKey } from '../i18n/en'
import { my } from '../i18n/my'
import type { AcademicYear, Section } from '../types/academic'
import type { SubAdmin } from '../types/access'
import type { TeacherAssignment } from '../types/assignments'
import type { User } from '../types/user'
import { adminUser, json, mockApi, renderAt, schoolDefault, signInAs, subAdminUser } from './helpers'

const guardian: User = { id: 'u-g', name: 'Demo Guardian Three', email: 'g3@example.test', role: 'guardian', locale: null, school_locale: 'en' }

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

afterEach(() => {
  document.documentElement.lang = ''
})

describe('translations', () => {
  it('has a Myanmar translation for every English message, with the same placeholders', () => {
    const keys = Object.keys(en) as MessageKey[]
    const missing = keys.filter((key) => !my[key])
    // Release check (planning report v1.1, section 7): no missing keys.
    expect(missing).toEqual([])

    for (const key of keys) {
      expect({ key, placeholders: placeholders(my[key]!) }).toEqual({ key, placeholders: placeholders(en[key]) })
    }
  })

  it('has no Myanmar keys that English does not know', () => {
    expect(Object.keys(my).filter((key) => !(key in en))).toEqual([])
  })
})

describe('choosing the language', () => {
  it("uses the school's default before anyone signs in", async () => {
    mockApi({ 'GET /school': schoolDefault('my') })
    renderAt('/login')

    expect(await screen.findByRole('heading', { name: 'အကောင့်ဝင်ရန်' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('my')
  })

  it("remembers this device's choice before signing in", async () => {
    localStorage.setItem('carebridge.locale', 'my')
    mockApi({})
    renderAt('/login')

    expect(await screen.findByRole('heading', { name: 'အကောင့်ဝင်ရန်' })).toBeInTheDocument()
  })

  it("follows the account's own choice over the school default", async () => {
    mockApi({
      ...signInAs({ ...guardian, locale: 'my', school_locale: 'en' }),
      'GET /my/children': () => json(200, { data: [] }),
    })
    renderAt('/parent')

    expect(await screen.findByRole('heading', { name: 'ကျွန်ုပ်၏ ကလေးများ' })).toBeInTheDocument()
  })

  it('uses the school default for an account that has not chosen', async () => {
    mockApi({
      ...signInAs({ ...guardian, locale: null, school_locale: 'my' }),
      'GET /my/children': () => json(200, { data: [] }),
    })
    renderAt('/parent')

    expect(await screen.findByRole('heading', { name: 'ကျွန်ုပ်၏ ကလေးများ' })).toBeInTheDocument()
  })
})

describe('switching language', () => {
  it('keeps the page and unsaved input, and saves the choice to the account', async () => {
    const fetchMock = mockApi({
      ...signInAs(guardian),
      'GET /my/link-requests': () => json(200, { data: [] }),
      'PATCH /me': () => json(200, { data: { ...guardian, locale: 'my' } }),
    })
    renderAt('/parent/add-child')
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText('Student number'), 'S-0002')
    await user.type(screen.getByLabelText("Child's full name"), 'Demo Student Two')
    const requestsBefore = fetchMock.mock.calls.length

    await user.click(within(screen.getByRole('group', { name: 'Language' })).getByRole('button', { name: 'မြန်မာ' }))

    // Same page, now in Myanmar, with what was typed still there.
    expect(screen.getByRole('heading', { name: 'ကလေး ထည့်ရန်' })).toBeInTheDocument()
    expect(screen.getByLabelText('ကျောင်းသားအမှတ်')).toHaveValue('S-0002')
    expect(screen.getByLabelText('ကလေး၏ အမည်အပြည့်အစုံ')).toHaveValue('Demo Student Two')
    expect(screen.getByRole('button', { name: 'မြန်မာ' })).toHaveAttribute('aria-pressed', 'true')
    expect(document.documentElement.lang).toBe('my')

    // Saved to the account; nothing on the page was loaded again.
    await waitFor(() => expect(fetchMock.mock.calls.length).toBe(requestsBefore + 1))
    const [url, init] = fetchMock.mock.calls.at(-1)!
    expect(`${init?.method} ${String(url)}`).toMatch(/PATCH .*\/me$/)
    expect(JSON.parse(String(init?.body))).toEqual({ locale: 'my' })
    expect(localStorage.getItem('carebridge.locale')).toBe('my')
  })

  it('shows sign-in errors from their code in the chosen language, and switches them too', async () => {
    mockApi({
      'POST /auth/login': () =>
        json(422, {
          message: 'These credentials do not match our records.',
          code: 'validation_failed',
          errors: { email: ['These credentials do not match our records.'] },
          error_codes: { email: ['auth.failed'] },
        }),
    })
    renderAt('/login')
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText('Email'), 'nobody@example.test')
    await user.type(screen.getByLabelText('Password'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('These credentials do not match our records.')

    await user.click(screen.getByRole('button', { name: 'မြန်မာ' }))
    expect(screen.getByRole('alert')).toHaveTextContent('အီးမေးလ် သို့မဟုတ် စကားဝှက် မှားနေပါသည်။')
    // The email typed is still there.
    expect(screen.getByLabelText('အီးမေးလ်')).toHaveValue('nobody@example.test')
  })

  it('translates errors by code, and falls back to the English message for unknown codes', async () => {
    localStorage.setItem('carebridge.locale', 'my')
    mockApi({
      ...signInAs(guardian),
      'GET /my/children/c-1/reports': () => json(500, { message: 'Server Error', code: 'server_error' }),
      'GET /my/children/c-2/reports': () => json(418, { message: 'I am a teapot', code: 'teapot' }),
    })
    const first = renderAt('/parent/children/c-1/reports')
    expect(await screen.findByRole('alert')).toHaveTextContent('ဆာဗာတွင် အမှားတစ်ခု ဖြစ်ပေါ်ခဲ့သည်။')
    first.unmount()

    renderAt('/parent/children/c-2/reports')
    expect(await screen.findByRole('alert')).toHaveTextContent('I am a teapot')
  })
})

describe('school language setting', () => {
  it('lets the Main Admin change the school default', async () => {
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /school': schoolDefault('en'),
      'PATCH /school': () => json(200, { data: { default_locale: 'my', locales: [] } }),
    })
    renderAt('/admin/settings/language')
    const user = userEvent.setup()

    const nav = await screen.findByRole('navigation', { name: 'Administration' })
    expect(within(nav).getByRole('link', { name: 'Language' })).toHaveAttribute('href', '/admin/settings/language')

    await user.selectOptions(await screen.findByLabelText('Default language'), 'my')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Saved.')
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH')!
    expect(JSON.parse(String(patch[1]!.body))).toEqual({ default_locale: 'my' })
  })

  it('is hidden from a Sub-admin without the language grant', async () => {
    const fetchMock = mockApi(signInAs(subAdminUser({ 'students.manage': [1] })))
    renderAt('/admin/settings/language')

    expect(await screen.findByRole('alert')).toHaveTextContent('You do not have access to this page.')
    const nav = screen.getByRole('navigation', { name: 'Administration' })
    expect(within(nav).queryByRole('link', { name: 'Language' })).not.toBeInTheDocument()
    // Once for the branding on every page, not again for this one.
    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/school'))).toHaveLength(1)
  })
})

describe('Administration and teacher pages in Myanmar', () => {
  const year: AcademicYear = { id: 1, name: '2026-2027', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true }
  const section7A: Section = { id: 1, name: 'A', class: { id: 7, name: 'Grade 7', grade_level: 7 }, academic_year: year }
  const teacher: User = { id: 't-1', name: 'Demo Teacher', email: 't@example.test', role: 'teacher', locale: 'my' }

  it("shows a teacher's classes in Myanmar, keeping names as the school wrote them", async () => {
    const assignment: TeacherAssignment = {
      id: 10,
      is_active: true,
      section: section7A,
      subject: { id: 1, code: 'MATH', name: 'Mathematics' },
      student_count: 3,
    }
    mockApi({ ...signInAs(teacher), 'GET /my/assignments': () => json(200, { data: [assignment] }) })
    renderAt('/teacher')

    expect(await screen.findByRole('heading', { name: 'ကျွန်ုပ်၏ အတန်းများ' })).toBeInTheDocument()
    expect(await screen.findByText('ကျောင်းသား 3 ဦး')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Grade 7 A (Mathematics) အတွက် ကျောင်းတက်ရောက်မှု မှတ်ရန်' })).toHaveAttribute(
      'href',
      '/teacher/attendance/1',
    )
    // Class, section and subject names are data, not interface text.
    expect(screen.getByText('Mathematics')).toBeInTheDocument()
  })

  it('labels access by its code, and falls back to the server label for a code it does not know', async () => {
    localStorage.setItem('carebridge.locale', 'my')
    const grant = (id: number, capability: string, capability_label: string) => ({
      id,
      capability,
      capability_label,
      section: null,
      reason: 'Office work',
      expires_at: null,
      granted_by: 'Demo Admin',
      granted_at: '2026-12-01T09:00:00+00:00',
      revoked_at: null,
      revoked_by: null,
      revoke_reason: null,
      active: true,
    })
    const office = {
      id: 'sa-1',
      name: 'Demo Office',
      email: 'office@example.test',
      is_active: true,
      grants: [grant(1, 'reports.publish', 'Publish reports'), grant(2, 'future.capability', 'Something new')],
    } as unknown as SubAdmin
    mockApi({ ...signInAs(adminUser), 'GET /sub-admins': () => json(200, { data: [office] }) })
    renderAt('/admin/sub-admins')

    expect(await screen.findByText('အစီရင်ခံစာများ ထုတ်ပြန်ရန်')).toBeInTheDocument()
    expect(screen.queryByText('Publish reports')).not.toBeInTheDocument()
    expect(screen.getByText('Something new')).toBeInTheDocument()
    expect(screen.getAllByText('· ကျောင်းတစ်ခုလုံး')).toHaveLength(2)
  })

  it('switches an admin form to Myanmar without losing what was typed', async () => {
    mockApi({
      ...signInAs(adminUser),
      'GET /subjects': () => json(200, { data: [] }),
      'PATCH /me': () => json(200, { data: { ...adminUser, locale: 'my' } }),
    })
    renderAt('/admin/subjects')
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText('Code'), 'HIST')
    await user.click(screen.getByRole('button', { name: 'မြန်မာ' }))

    expect(screen.getByRole('heading', { name: 'ဘာသာရပ်များ' })).toBeInTheDocument()
    expect(screen.getByLabelText('ကုဒ်')).toHaveValue('HIST')
    expect(screen.getByText('ဘာသာရပ် မရှိသေးပါ။')).toBeInTheDocument()
  })
})
