import { useMemo } from 'react'
import { useData } from '../data/context'
import { useTable } from '../data/loader'
import type { Mismatch, Initiative } from '../data/types'
import { duplicates } from '../data/insights'
import { inr, label } from '../data/format'
import { Page, Card, Badge, Tag, Skeleton, Note, Tile, Grid } from '../components/ui'
import { FilterBar } from '../components/FilterBar'
import { DataTable } from '../components/DataTable'

/** Data quality: source flags that disagree with rules (rules win), duplicate candidates, refresh status. */
export default function Quality() {
  const { manifest, scoped, materials } = useData()
  const mm = useTable<Mismatch>('mismatches.json')
  const ini = useTable<Initiative>('initiatives.json')
  const dups = useMemo(() => duplicates(scoped), [scoped])
  const noStock = materials.filter((m) => !m.in_totals)
  return (
    <Page title="Data quality" subtitle="Where source flags disagree with the rules (rules win), duplicate candidates, no-stock codes and refresh status.">
      <FilterBar />
      <Grid cols={4}>
        <Tile label="Flag vs rule mismatches" value={String(mm.data?.length ?? '-')} sub="rules decide; flags shown for comparison" tone="warning" />
        <Tile label="Duplicate candidates" value={String(dups.length)} sub="Needs review (same group, similar text)" />
        <Tile label="No-stock codes" value={String(noStock.length)} sub="kept in master, left out of every total" />
        <Tile label="Materials in scope" value={String(scoped.length)} sub={`of ${materials.filter((m) => m.in_totals).length} stocked`} />
      </Grid>
      <Card title="Source flag vs rule or fact" tags={<Tag kind="Rule" />}>
        {mm.status === 'loading' ? <Skeleton /> : <DataTable name="mismatches" rowKey={(r) => r.kind + r.key} rows={mm.data ?? []} cols={[
          { key: 'k', header: 'Kind', value: (r) => r.kind }, { key: 'm', header: 'Key', value: (r) => r.key }, { key: 'f', header: 'Flag / source', value: (r) => r.flag_or_source_value }, { key: 'r', header: 'Rule / fact (wins)', value: (r) => r.rule_or_fact_value }]} />}
      </Card>
      <Card title="Possible duplicates within a material group" tags={<><Tag kind="Rule" /><Badge tone="warning">Needs review</Badge></>}>
        <DataTable name="duplicate-candidates" rowKey={(r) => r.a.material_id + r.b.material_id} rows={dups} empty="No duplicate candidates in scope" cols={[
          { key: 'g', header: 'Group', value: (r) => r.a.material_group, render: (r) => label(r.a.material_group) }, { key: 'a', header: 'Material A', value: (r) => `${r.a.material_id} ${r.a.material_description}` },
          { key: 'b', header: 'Material B', value: (r) => `${r.b.material_id} ${r.b.material_description}` }, { key: 's', header: 'Score', num: true, value: (r) => r.score }, { key: 'f', header: 'Flag', value: (r) => r.flag, render: (r) => <Badge tone="warning">{r.flag}</Badge> }]} />
        <Note>Text similarity ignores case and word order and tolerates small typos; numeric tokens (sizes) must match exactly. Candidates are not scored against the labelled test cases here: scoring uses the T3 output, which is not in public/data/.</Note>
      </Card>
      <Card title="No-stock codes" tags={<Badge>Not in totals</Badge>}>
        <DataTable name="no-stock-codes" rowKey={(r) => r.material_id} rows={noStock} cols={[{ key: 'i', header: 'Material', value: (r) => r.material_id }, { key: 'd', header: 'Description', value: (r) => r.material_description }, { key: 'b', header: 'Rule band', value: (r) => r.idle_band_rule }, { key: 'f', header: 'Source flag', value: (r) => r.idle_band_flag }]} />
      </Card>
      <Card title="Refresh and scheduling">
        <p className="text-sm">{manifest.refresh.scheduling}</p>
        <p className="caption mt-2">Source: {manifest.source}. Generated {manifest.generatedAt}. Listed initiatives total {inr((ini.data ?? []).reduce((s, i) => s + (i.effect === 'DECREASE' ? -1 : 1) * i.inventory_value_impact_inr, 0))} net (simulated).</p>
      </Card>
    </Page>
  )
}
