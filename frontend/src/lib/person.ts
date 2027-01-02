/** The first letters of the first and last words of a name, or of the parts of an email (AUTH-4). */
export function initials(name: string | null, email: string): string {
  const named = wordsOf(name ?? '', /\s+/)
  const words = named.length > 0 ? named : wordsOf(email.split('@')[0] ?? '', /\./)
  const ends = words.length > 1 ? [words[0], words.at(-1)] : words
  return ends.map(firstLetter).join('').toUpperCase()
}

const wordsOf = (text: string, between: RegExp) => text.split(between).filter(Boolean)

/** Whole, even when it takes more than one code point. */
const firstLetter = (word = '') => [...word.normalize('NFC')][0] ?? ''
