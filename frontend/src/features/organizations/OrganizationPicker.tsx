import { useOrganizations } from '../../api/hooks'
import { RecordPicker } from '../../components/RecordPicker'

export function OrganizationPicker() {
  const organizations = useOrganizations().data ?? []
  return (
    <RecordPicker
      name="organization"
      label="Organization"
      choices={organizations.map((o) => ({ id: o.id, name: o.name, detail: o.industry ?? o.website }))}
    />
  )
}
