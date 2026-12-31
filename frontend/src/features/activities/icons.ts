import { Mail, Phone, StickyNote, type LucideIcon } from 'lucide-react'
import type { ActivityType } from '../../api/types'

export const ACTIVITY_ICONS: Record<ActivityType, LucideIcon> = { Call: Phone, Note: StickyNote, Email: Mail }
