/** A single decimal separator, including the decimal comma from a localized keypad. */
export function practiceNumber(input: string) {
  const value = input.trim().replace(',', '.');
  return /^(?:\d+\.?\d*|\.\d+)$/.test(value) ? Number(value) : NaN;
}
