import { useState } from 'react'
import { messageOf, request } from '../api/client'
import { useDeletePreview, useRefresh, type Kind } from '../api/hooks'
import type { DeletePreview } from '../api/types'
import { plural } from '../lib/format'
import { Question } from './Dialog'
import { say } from './messages'

interface Props {
  kind: Kind
  record: { id: number; name: string }
  onClose: () => void
  /** For leaving a page whose record is gone. */
  onDeleted?: () => void
}

/** Asks first, and says exactly what will happen. */
export function ConfirmDelete({ kind, record, onClose, onDeleted }: Props) {
  const preview = useDeletePreview(kind, record.id)
  const refresh = useRefresh()
  const [deleting, setDeleting] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const remove = async () => {
    setDeleting(true)
    try {
      await request('DELETE', `/${kind}s/${record.id}`)
    } catch (error) {
      setProblem(messageOf(error))
      setDeleting(false)
      return
    }
    onClose()
    onDeleted?.()
    say(`${record.name} deleted.`)
    void refresh({ kind, id: record.id })
  }

  return (
    <Question
      title={`Delete ${record.name}?`}
      yes={`Delete ${kind}`}
      no="Cancel"
      onYes={() => void remove()}
      onNo={onClose}
      disabled={!preview.data || deleting}
    >
      {preview.data && <p>{whatHappens(kind, preview.data)}</p>}
      {(problem ?? preview.error) && (
        <p role="alert" className="mt-3 font-medium text-raspberry-deep">
          {problem ?? messageOf(preview.error)}
        </p>
      )}
    </Question>
  )
}

export function whatHappens(kind: Kind, { contacts, deals, entries, open_follow_ups }: DeletePreview): string {
  const linked = [contacts && plural(contacts, 'linked contact'), deals && plural(deals, 'linked deal')].filter(Boolean)
  const link = kind === 'organization' ? 'an organization' : 'a main contact'
  const sentences: string[] = []
  if (linked.length > 0) sentences.push(`${linked.join(' and ')} will stay, without ${link}.`)
  if (entries > 0) {
    const followUps = open_follow_ups > 0 ? `, including ${plural(open_follow_ups, 'open follow-up')}` : ''
    sentences.push(`${plural(entries, 'timeline entry', 'timeline entries')} will be deleted${followUps}.`)
  }
  return sentences.join(' ') || 'Nothing else will change.'
}
