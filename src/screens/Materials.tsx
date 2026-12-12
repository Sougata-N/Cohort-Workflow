import { useData } from '../data/context'
import { inr, num, label } from '../data/format'
import { Page, Card, Badge, Note } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { DataTable } from '../components/DataTable'

const tone = (s: string) => (s === 'CRITICAL_SHORTAGE' ? 'danger' : s === 'UNDERSTOCK' ? 'warning' : s === 'OVERSTOCK' ? 'info' : '')

export default function Materials() {
  const { scoped } = useData()
  return (
    <Page title="All materials" subtitle="Material master with stock, rule-based band and status, and plant parameters. Follows every filter. Quantities are per unit of measure.">
      <FilterBar />
      <Card title="Materials in scope">
        <DataTable name="materials" rowKey={(m) => m.material_id} rows={scoped} limit={100} cols={[
          { key: 'i', header: 'Material', value: (m) => m.material_id }, { key: 'd', header: 'Description', value: (m) => m.material_description }, { key: 't', header: 'Type', value: (m) => m.material_type }, { key: 'g', header: 'Group', value: (m) => m.material_group, render: (m) => label(m.material_group) },
          { key: 'c', header: 'Criticality', value: (m) => m.criticality, render: (m) => label(m.criticality) }, { key: 'u', header: 'UoM', value: (m) => m.uom }, { key: 'q', header: 'Available', num: true, value: (m) => m.available_qty, render: (m) => num(m.available_qty) },
          { key: 'v', header: 'Value (INR)', num: true, value: (m) => m.inventory_value_inr, render: (m) => <span title={String(m.inventory_value_inr)}>{inr(m.inventory_value_inr)}</span> },
          { key: 'b', header: 'Band (rule)', value: (m) => m.idle_band_rule, render: (m) => <Badge>{label(m.idle_band_rule)}</Badge> }, { key: 's', header: 'Status (rule)', value: (m) => m.status_rule, render: (m) => <Badge tone={tone(m.status_rule)}>{label(m.status_rule)}</Badge> },
          { key: 'ss', header: 'Safety stock', num: true, value: (m) => m.safety_stock_plant, render: (m) => num(m.safety_stock_plant) }, { key: 'r', header: 'ROP', num: true, value: (m) => m.reorder_point_plant, render: (m) => num(m.reorder_point_plant) }, { key: 'x', header: 'Max', num: true, value: (m) => m.max_stock_plant, render: (m) => num(m.max_stock_plant) },
          { key: 'o', header: 'DOH', num: true, value: (m) => m.days_on_hand, render: (m) => num(m.days_on_hand, 1) }, { key: 'sd', header: 'Shutdown', value: (m) => m.shutdown_material_flag }]} />
        <Note>Safety stock, ROP and max are plant-level values from the reorder recommendation or derived* (see SCHEMA.md caveats). No-stock codes are excluded; see Data quality.</Note>
      </Card>
    </Page>
  )
}
