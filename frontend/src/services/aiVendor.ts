/** Who receives data when the AI features are used. The server says which provider it runs (`/api/features`). */
export type AiVendor = 'google' | 'anthropic'

export interface VendorInfo {
  company: string
  model: string
  policyUrl: string
  policyLabel: string
  /** Extra warning shown before consent, when the provider's terms call for one. */
  caution: string | null
}

const VENDORS: Record<AiVendor, VendorInfo> = {
  google: {
    company: 'Google',
    model: 'Gemini',
    policyUrl: 'https://ai.google.dev/gemini-api/terms',
    policyLabel: "Google's Gemini API terms",
    caution: "On Gemini's free tier, Google may use what's sent to improve its products, and people at Google may read it. Don't turn this on if you're not comfortable with that.",
  },
  anthropic: {
    company: 'Anthropic',
    model: 'Claude',
    policyUrl: 'https://www.anthropic.com/legal/privacy',
    policyLabel: "Anthropic's privacy policy",
    caution: null,
  },
}

const UNKNOWN: VendorInfo = { company: 'the AI provider', model: 'AI', policyUrl: '', policyLabel: '', caution: null }

export function vendorInfo(v: string | null | undefined): VendorInfo {
  return v && v in VENDORS ? VENDORS[v as AiVendor] : UNKNOWN
}
