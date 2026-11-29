import { describe, expect, it } from 'vitest'
import { normalizeGtin } from '../barcode'

describe('normalizeGtin', () => {
  it('accepts valid EAN-13, UPC-A and EAN-8 codes', () => {
    expect(normalizeGtin('4006381333931')).toBe('4006381333931')
    expect(normalizeGtin('036000291452')).toBe('036000291452')
    expect(normalizeGtin('96385074')).toBe('96385074')
    expect(normalizeGtin(' 4006 3813 33931 ')).toBe('4006381333931')
  })
  it('rejects bad check digits, wrong lengths and non-digits', () => {
    expect(normalizeGtin('4006381333932')).toBeNull()
    expect(normalizeGtin('12345')).toBeNull()
    expect(normalizeGtin('40063813339a1')).toBeNull()
  })
})
