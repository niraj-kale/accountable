import { useState } from 'react'
import { request } from '../../api/client'
import { useRefresh } from '../../api/hooks'

/** Shows a follow-up as done, or not done, from the moment it's pressed. Goes back if saving fails. */
export function useMarkDone(followUp: { id: number; done: boolean }) {
  const refresh = useRefresh()
  const [saving, setSaving] = useState<boolean | null>(null)

  const markDone = async (done: boolean) => {
    setSaving(done)
    try {
      await request('PATCH', `/activities/${followUp.id}`, { done })
      await refresh()
    } finally {
      setSaving(null)
    }
  }
  return { done: saving ?? followUp.done, markDone }
}
