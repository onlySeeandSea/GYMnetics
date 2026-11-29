/** GTIN barcode validation (EAN-8, UPC-A, EAN-13, GTIN-14). Mirrors backend app/modules/nutrition/barcode.py. */
export function normalizeGtin(raw: string): string | null {
  const code = raw.replace(/\s+/g, '')
  if (!/^\d+$/.test(code) || ![8, 12, 13, 14].includes(code.length)) return null
  const digits = code.split('').map(Number)
  const check = digits.pop()!
  const total = digits.reverse().reduce((sum, d, i) => sum + d * (i % 2 === 0 ? 3 : 1), 0)
  return (10 - (total % 10)) % 10 === check ? code : null
}
