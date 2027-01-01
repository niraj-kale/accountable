import { expect, it } from 'vitest'
import { aDeal } from '../../test-utils'
import { customerNews } from './news'

const saved = (new_customer: string | null) => ({ deal: aDeal(), stage_change_id: 1, new_customer })

it('says who has become a customer', () => {
  expect(customerNews(saved('Maria Lopez'))).toBe(' Maria Lopez is now a customer.')
})

it('says nothing when nobody has', () => {
  expect(customerNews(saved(null))).toBe('')
})
