import { Plus, type LucideIcon } from 'lucide-react'
import { Button } from './Button'

interface Props {
  Icon: LucideIcon
  title: string
  /** What will appear here. */
  text: string
  action: string
  onAdd: () => void
}

/** What a section shows before it has any records. */
export function EmptyState({ Icon, title, text, action, onAdd }: Props) {
  return (
    <div className="grid justify-items-center rounded-panel bg-panel px-6 py-20 text-center">
      <span className="mb-5 grid size-14 place-items-center rounded-panel bg-well text-quiet">
        <Icon size={26} aria-hidden />
      </span>
      <h2 className="text-large">{title}</h2>
      <p className="mt-1.5 mb-6 max-w-sm text-quiet">{text}</p>
      <Button look="main" onClick={onAdd}>
        <Plus size={16} aria-hidden />
        {action}
      </Button>
    </div>
  )
}
