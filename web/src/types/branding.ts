export type BrandRole = 'primary' | 'accent'

/** Every shade of the two roles a school can change: { primary: { '50': '#f0fdfa', … }, accent: … }. */
export type BrandColors = Record<BrandRole, Record<string, string>>

/** `branding` in GET /school: what everyone sees. */
export interface PublishedBranding {
  /** 0 is the CareBridge default. */
  version: number
  name: string
  colors: BrandColors
  /** Path relative to the API, or null for the placeholder logo. */
  logo: string | null
}

export interface BrandingVersion {
  version: number
  name: string
  primary_color: string
  accent_color: string
  has_logo: boolean
  published_by: string | null
  published_at: string
}

/** GET /branding */
export interface BrandingSettings {
  draft: {
    /** Sent back with every step, so nobody overwrites or publishes a draft they have not seen. */
    revision: number
    /** Null means the CareBridge default, also for the colours. */
    name: string | null
    primary_color: string | null
    accent_color: string | null
    has_logo: boolean
    updated_by: string | null
    /** Different from what is published. */
    has_changes: boolean
    /** `logo` is a data: address here: a draft's logo has no public one. */
    preview: { name: string; colors: BrandColors; logo: string | null }
    /** What must be fixed before publishing, in the shape of a 422 response. */
    errors: Record<string, string[]>
    error_codes: Record<string, string[]>
  }
  published_version: number
  versions: BrandingVersion[]
}
