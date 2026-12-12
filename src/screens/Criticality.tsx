import { useMemo } from 'react'
import { useData } from '../data/context'
import { useTable } from '../data/loader'
import { equipmentLinks, scoreCriticality, WEIGHTS, BANDS, type MaintRow } from '../data/criticality'
import { label } from '../data/format'
import { Page, Card, Tag, Badge, Tile, Grid, Skeleton, ErrorState, Note } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { DataTable } from '../components/DataTable'

const tone = (l: string) => (l === 'High' ? 'danger' : l === 'Medium' ? 'warning' : 'success')

export default function Criticality() {
  const { scoped } = useData()
  const mt = useTable<MaintRow>('maintenance.json')
  const rows = useMemo(() => (mt.data ? scoreCriticality(scoped, equipmentLinks(mt.data)) : []), [scoped, mt.data])
  const count = (l: string) => rows.filter((r) => r.level === l).length
  return (
    <Page title="Criticality score" subtitle="High, Medium or Low per material, from the material's own criticality AND the criticality of the equipment that uses it, with stockout risk, cover against lead time and shutdown use.">
      <FilterBar />
      {mt.status === 'loading' ? <Skeleton rows={6} /> : mt.error ? <ErrorState error={mt.error} retry={mt.retry} /> : (<>
        <Grid cols={4}>
          <Tile label="High" value={String(count('High'))} tone="danger" sub={`score ${BANDS.high} or more`} />
          <Tile label="Medium" value={String(count('Medium'))} tone="warning" sub={`score ${BANDS.medium} to ${BANDS.high - 1}`} />
          <Tile label="Low" value={String(count('Low'))} tone="success" sub={`score below ${BANDS.medium}`} />
          <Tile label="Without equipment link" value={String(rows.filter((r) => !r.equip).length)} sub="no maintenance order lists them" />
        </Grid>
        <Card title="Score by material" tags={<><Tag kind="Rule" /><Badge>Assumed* weights</Badge></>}>
          <DataTable name="criticality-score" rowKey={(r) => r.m.material_id} rows={rows} limit={50} cols={[
            { key: 'id', header: 'Material', value: (r) => r.m.material_id }, { key: 'd', header: 'Description', value: (r) => r.m.material_description },
            { key: 'l', header: 'Level', value: (r) => r.level, render: (r) => <Badge tone={tone(r.level)}>{r.level}</Badge> },
            { key: 's', header: 'Score (0-100)', num: true, value: (r) => r.score },
            { key: 'mc', header: 'Material criticality', value: (r) => r.m.criticality, render: (r) => label(r.m.criticality) },
            { key: 'ec', header: 'Equipment criticality (highest)', value: (r) => r.equip?.top ?? 'None', render: (r) => label(r.equip?.top ?? 'None') },
            { key: 'eq', header: 'Equipment', num: true, value: (r) => r.equip?.equipment ?? 0 },
            { key: 'st', header: 'Stock status (rule)', value: (r) => r.m.status_rule, render: (r) => label(r.m.status_rule) },
            { key: 'cv', header: 'Cover (days)', num: true, value: (r) => r.coverDays, render: (r) => (r.coverDays == null ? '-' : r.coverDays.toFixed(0)) },
            { key: 'lt', header: 'Lead time (days)', num: true, value: (r) => r.leadDays },
            { key: 'sd', header: 'Shutdown', value: (r) => r.m.shutdown_material_flag },
          ]} />
          <Note>Score = material criticality {WEIGHTS.material} + equipment criticality {WEIGHTS.equipment} + stockout risk {WEIGHTS.stockout} (critical shortage full, understock 60%) + cover {WEIGHTS.cover} (cover below lead time full, below 1.5 x lead time half) + shutdown material {WEIGHTS.shutdown}. Vital = 100%, Essential = 60%, Desirable = 20%. Weights and the {BANDS.high} / {BANDS.medium} cut-offs are assumed*, HZL to confirm. Equipment criticality comes from the maintenance orders that list the material (maintenance.json). Rule-based, not a prediction.</Note>
        </Card>
      </>)}
    </Page>
  )
}
