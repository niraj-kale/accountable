import { expect, it } from 'vitest'
import { siteName } from './website'

it.each([
  ['https://harborfoods.example/', 'harborfoods.example'],
  ['http://harborfoods.example', 'harborfoods.example'],
  ['HTTPS://harborfoods.example', 'harborfoods.example'],
  ['https://harborfoods.example/shop/', 'harborfoods.example/shop'],
  ['harborfoods.example', 'harborfoods.example'],
])('shows %s as %s', (website, shown) => {
  expect(siteName(website)).toBe(shown)
})
