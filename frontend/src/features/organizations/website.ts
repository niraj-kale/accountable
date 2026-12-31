/** An address without the parts nobody reads aloud: "https://harborfoods.example/" is "harborfoods.example". */
export function siteName(website: string): string {
  return website.replace(/^https?:\/\//i, '').replace(/\/$/, '')
}
