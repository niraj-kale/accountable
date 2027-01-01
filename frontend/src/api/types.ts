export type StageName = 'New' | 'Qualified' | 'Proposal' | 'Negotiation' | 'Won' | 'Lost'

export interface Stage {
  name: StageName
  probability: number
  open: boolean
}

/** Who added a record and who last changed it: a name, or an email. Empty for sample records. */
export interface Attributed {
  added_by: string | null
  changed_by: string | null
}

export interface Meta {
  /** The backend's date. The browser's own date is never used. */
  today: string
  stages: Stage[]
}

/** Dates are written as 2026-12-31, without a time. */
export interface Deal extends Attributed {
  id: number
  name: string
  organization_id: number | null
  organization_name: string | null
  main_contact_id: number | null
  main_contact_name: string | null
  stage: StageName
  value: number | null
  probability: number
  close_date: string | null
  /** Its place in its column: lower is higher on the board. */
  position: number
  late: boolean
}

/** What the backend replies when a deal is moved, added or edited. */
export interface SavedDeal {
  deal: Deal
  stage_change_id: number | null
  /** The main contact's name, if this win made them a customer. */
  new_customer: string | null
}

export type Status = 'Lead' | 'Qualified' | 'Customer'

export interface Contact extends Attributed {
  id: number
  name: string
  email: string | null
  phone: string | null
  job_title: string | null
  organization_id: number | null
  organization_name: string | null
  status: Status
  /** The date of the latest note, call or email on them or on a deal where they're the main contact. */
  last_activity: string | null
}

export interface ContactPage extends Contact {
  deals: Deal[]
}

export interface Organization extends Attributed {
  id: number
  name: string
  website: string | null
  industry: string | null
  notes: string | null
  contact_count: number
  deal_count: number
  open_value: number
}

export interface OrganizationPage extends Organization {
  contacts: Contact[]
  deals: Deal[]
}

/** What deleting a record unlinks (contacts and deals) and what it deletes (timeline entries). */
export interface DeletePreview {
  contacts: number
  deals: number
  entries: number
  open_follow_ups: number
}

export type ActivityType = 'Call' | 'Note' | 'Email'

/** One line of a timeline: an activity, or a change of stage. */
export interface Entry {
  kind: 'activity' | 'stage'
  id: number
  /** The date it happened. */
  on: string
  type: ActivityType | null
  description: string | null
  follow_up_on: string | null
  next_step: string | null
  done: boolean
  overdue: boolean
  from_stage: StageName | null
  to_stage: StageName | null
  deal_id: number | null
  /** Only on a contact's timeline. */
  deal_name: string | null
  added_by: string | null
}

/** The contact or deal something is about, and their organization. */
interface About {
  contact_id: number | null
  deal_id: number | null
  name: string
  organization_name: string | null
}

export type FollowUpGroup = 'Overdue' | 'Today' | 'This week' | 'Next week' | 'Later'

export interface FollowUp extends About {
  /** The activity's. */
  id: number
  on: string
  group: FollowUpGroup
  /** Its next step, or the activity's description. */
  what: string
}

export interface Recent extends About {
  kind: 'activity' | 'stage'
  id: number
  on: string
  type: ActivityType | null
  description: string | null
  from_stage: StageName | null
  to_stage: StageName | null
}

/** Deals won in one month. `month` is its first day. */
export interface Month {
  month: string
  value: number
  count: number
}

export interface OpenStage {
  stage: StageName
  value: number
  expected: number
  count: number
}

export interface FunnelStage {
  stage: StageName
  value: number
  /** The percentage of the stage before, unless there was nothing in it. */
  carried_on: number | null
}

export interface Dashboard {
  /** Nothing has been added yet. */
  empty: boolean
  won_this_month: number
  won_last_month: number
  open_value: number
  open_count: number
  late_count: number
  expected_revenue: number
  /** Over the last 12 months. Empty if nothing was won or lost. */
  win_rate: number | null
  won_count: number
  closed_count: number
  months: Month[]
  open_stages: OpenStage[]
  funnel: FunnelStage[]
  follow_ups: FollowUp[]
  recent: Recent[]
}
