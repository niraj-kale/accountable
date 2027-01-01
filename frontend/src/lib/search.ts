type Text = string | null | undefined

/** Ignores case and accents, so "cafe" finds "Café". */
export function simplify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

/** Every word typed has to be found somewhere in the texts, in any order. */
export function matcher(typed: string): (texts: Text[]) => boolean {
  const words = simplify(typed).split(/\s+/).filter(Boolean)
  return (texts) => {
    if (words.length === 0) return true
    const all = simplify(texts.filter(Boolean).join('\n'))
    return words.every((word) => all.includes(word))
  }
}
