import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { BrandColors, BrandingSettings, PublishedBranding } from '../types/branding'
import { adminUser, API, json, mockApi, renderAt, signInAs, subAdminUser } from './helpers'

const shades = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950']
const colors = (primary: string, accent = '#1d4ed8'): BrandColors => ({
  primary: Object.fromEntries(shades.map((s) => [s, primary])),
  accent: Object.fromEntries(shades.map((s) => [s, accent])),
})

const published: PublishedBranding = {
  version: 1,
  name: 'Demo Hill School',
  colors: colors('#7a1f5c'),
  logo: `/school/logo/${'a'.repeat(64)}`,
}
const school = (branding: unknown) => () => json(200, { data: { default_locale: 'en', locales: [], branding } })
const pageColor = () => document.documentElement.style.getPropertyValue('--brand-primary-700')

const settings = (draft: Partial<BrandingSettings['draft']> = {}): BrandingSettings => ({
  draft: {
    revision: 4,
    name: null,
    primary_color: null,
    accent_color: null,
    has_logo: false,
    updated_by: null,
    has_changes: false,
    preview: { name: 'CareBridge', colors: colors('#0f766e'), logo: null },
    errors: {},
    error_codes: {},
    ...draft,
  },
  published_version: 0,
  versions: [],
})
const changed = settings({
  revision: 5,
  name: 'Demo Hill School',
  primary_color: '#7a1f5c',
  updated_by: 'Demo Office',
  has_changes: true,
  preview: { name: 'Demo Hill School', colors: colors('#7a1f5c'), logo: null },
})

const sent = (fetchMock: ReturnType<typeof mockApi>, method: string, path: string) =>
  fetchMock.mock.calls.filter(([url, init]) => init?.method === method && url === `${API}${path}`).map(([, init]) => init)

describe('published branding', () => {
  it('shows the school name, logo and colours before signing in, and remembers them', async () => {
    mockApi({ 'GET /school': school(published) })
    const { container } = renderAt('/')

    expect(await screen.findByRole('heading', { name: 'Demo Hill School' })).toBeInTheDocument()
    const logo = container.querySelector('header img')!
    expect(logo).toHaveAttribute('src', `${API}${published.logo}`)
    expect(pageColor()).toBe('#7a1f5c')
    expect(document.title).toBe('Demo Hill School')
    expect(JSON.parse(localStorage.getItem('carebridge.branding')!)).toEqual(published)

    fireEvent.error(logo)
    expect(logo).toHaveAttribute('src', '/logo-placeholder.svg')
  })

  it('keeps the last known branding when the server cannot be reached', async () => {
    localStorage.setItem('carebridge.branding', JSON.stringify(published))
    mockApi({ 'GET /school': () => Promise.reject(new TypeError('offline')) })
    renderAt('/')

    expect(await screen.findByRole('heading', { name: 'Demo Hill School' })).toBeInTheDocument()
    expect(pageColor()).toBe('#7a1f5c')
  })

  it('uses the built-in branding when what it gets is not valid', async () => {
    localStorage.setItem('carebridge.branding', '{"version":1')
    const fetchMock = mockApi({ 'GET /school': school({ ...published, colors: colors('url(https://example.test)') }) })
    renderAt('/')

    expect(await screen.findByRole('heading', { name: 'CareBridge' })).toBeInTheDocument()
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(pageColor()).toBe('')
  })
})

describe('branding settings', () => {
  it('saves a draft, previews it, then publishes exactly that draft', async () => {
    let current = settings()
    let live: PublishedBranding | null = null
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /school': () => school(live)(),
      'GET /branding': () => json(200, { data: current }),
      'PUT /branding/draft': () => {
        current = changed
        return json(200, { data: current })
      },
      'POST /branding/publish': () => {
        live = published
        current = { ...changed, draft: { ...changed.draft, has_changes: false }, published_version: 1 }
        return json(200, { data: current })
      },
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const user = userEvent.setup()
    renderAt('/admin/settings/branding')

    const publish = await screen.findByRole('button', { name: 'Publish' })
    expect(publish).toBeDisabled()
    await user.type(screen.getByLabelText('School name'), 'Demo Hill School')
    await user.clear(screen.getByLabelText('Main colour'))
    await user.type(screen.getByLabelText('Main colour'), '#7a1f5c')
    expect(screen.getByText(/Save the draft first/)).toBeInTheDocument()
    expect(publish).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Save draft' }))

    expect(await screen.findByText('The draft is ready to publish.')).toBeInTheDocument()
    expect(JSON.parse(String(sent(fetchMock, 'PUT', '/branding/draft')[0]?.body))).toEqual({
      revision: 4,
      name: 'Demo Hill School',
      primary_color: '#7a1f5c',
      accent_color: '#1d4ed8',
    })
    // The draft's colours apply to the preview, not yet to the page around it.
    for (const locale of ['en', 'my']) {
      const preview = screen.getByTestId(`preview-${locale}`)
      expect(within(preview).getByText('Demo Hill School')).toBeInTheDocument()
      expect(preview.style.getPropertyValue('--brand-primary-700')).toBe('#7a1f5c')
    }
    expect(pageColor()).toBe('')

    await user.click(publish)
    expect(await screen.findByText(/^Published\./)).toBeInTheDocument()
    expect(JSON.parse(String(sent(fetchMock, 'POST', '/branding/publish')[0]?.body))).toEqual({ revision: 5 })
    await waitFor(() => expect(pageColor()).toBe('#7a1f5c'))
  })

  it('uploads a logo without losing what is typed, and refuses a large file itself', async () => {
    let current = settings()
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /branding': () => json(200, { data: current }),
      'POST /branding/draft/logo': () => {
        current = settings({ revision: 5, has_logo: true, has_changes: true })
        return json(200, { data: current })
      },
    })
    const user = userEvent.setup()
    renderAt('/admin/settings/branding')

    await user.type(await screen.findByLabelText('School name'), 'Typed')
    await user.upload(screen.getByLabelText('Logo'), new File([new Uint8Array(201 * 1024)], 'big.png', { type: 'image/png' }))
    expect(await screen.findByText('The logo file must be 200 KB or smaller.')).toBeInTheDocument()
    expect(sent(fetchMock, 'POST', '/branding/draft/logo')).toHaveLength(0)

    const file = new File(['png'], 'logo.png', { type: 'image/png' })
    await user.upload(screen.getByLabelText('Logo'), file)
    expect(await screen.findByRole('button', { name: 'Remove logo' })).toBeInTheDocument()
    const init = sent(fetchMock, 'POST', '/branding/draft/logo')[0]!
    const body = init.body as FormData
    expect(body.get('revision')).toBe('4')
    expect((body.get('logo') as File).name).toBe('logo.png')
    expect(init.headers).not.toHaveProperty('Content-Type')
    expect(screen.getByLabelText('School name')).toHaveValue('Typed')
    expect(screen.queryByText('The logo file must be 200 KB or smaller.')).not.toBeInTheDocument()
  })

  it('explains why a draft cannot be published', async () => {
    mockApi({
      ...signInAs(adminUser),
      'GET /branding': () =>
        json(200, {
          data: settings({
            has_changes: true,
            primary_color: '#ffd400',
            errors: { primary_color: ['Text in this colour is too hard to read. Choose a darker colour.'] },
            error_codes: { primary_color: ['color_contrast'] },
          }),
        }),
    })
    renderAt('/admin/settings/branding')

    expect(await screen.findByLabelText('Main colour')).toBeInvalid()
    expect(screen.getByText(/too hard to read/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled()
  })

  it('asks before an earlier version replaces changes in the draft', async () => {
    const version = {
      version: 1,
      name: 'Old Name',
      primary_color: '#7a1f5c',
      accent_color: '#1d4ed8',
      has_logo: false,
      published_by: 'Demo Admin',
      published_at: '2026-12-01T09:00:00+00:00',
    }
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /branding': () => json(200, { data: { ...changed, published_version: 1, versions: [version] } }),
      'POST /branding/draft/restore': () => json(409, { message: 'Someone else changed this draft.', code: 'branding_changed' }),
    })
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const user = userEvent.setup()
    renderAt('/admin/settings/branding')

    const restore = await screen.findByRole('button', { name: 'Copy version 1 to the draft' })
    await user.click(restore)
    expect(sent(fetchMock, 'POST', '/branding/draft/restore')).toHaveLength(0)
    await user.click(restore)
    expect(await screen.findByText('Someone else changed this draft.')).toBeInTheDocument()
    expect(JSON.parse(String(sent(fetchMock, 'POST', '/branding/draft/restore')[0]?.body))).toEqual({ revision: 5, version: 1 })
  })

  it('offers only what each grant allows', async () => {
    const data = { 'GET /branding': () => json(200, { data: changed }) }
    mockApi({ ...signInAs(subAdminUser({ 'branding.edit': 'school' })), ...data })
    const editor = renderAt('/admin/settings/branding')
    expect(await screen.findByLabelText('School name')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument()
    editor.unmount()

    mockApi({ ...signInAs(subAdminUser({ 'branding.publish': 'school' })), ...data })
    const publisher = renderAt('/admin/settings/branding')
    expect(await screen.findByRole('button', { name: 'Publish' })).toBeEnabled()
    expect(screen.queryByLabelText('School name')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reset draft to default' })).not.toBeInTheDocument()
    publisher.unmount()

    mockApi(signInAs(subAdminUser({ 'settings.language': 'school' })))
    renderAt('/admin/settings/branding')
    expect(await screen.findByText(/You do not have access to this page/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Branding' })).not.toBeInTheDocument()
  })
})
