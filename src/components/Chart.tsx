import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { LineChart, BarChart, PieChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent, MarkAreaComponent, DataZoomComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
echarts.use([LineChart, BarChart, PieChart, GridComponent, TooltipComponent, LegendComponent, MarkAreaComponent, DataZoomComponent, CanvasRenderer])

const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim()
export const palette = () => [1, 2, 3, 4, 5, 6].map((i) => css(`--chart-${i}`))

/** ECharts wrapper. Colours are read from the design tokens at draw time, so it follows the theme. */
export function Chart({ option, height = 280, label }: { option: (c: { text: string; muted: string; grid: string; colors: string[]; shade: string }) => echarts.EChartsCoreOption; height?: number; label: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ref.current) return
    const chart = echarts.init(ref.current, undefined, { renderer: 'canvas' })
    const draw = () => {
      const c = { text: css('--text'), muted: css('--text-muted'), grid: css('--chart-grid'), colors: palette(), shade: css('--shutdown-shade') }
      chart.setOption({ color: c.colors, textStyle: { color: c.muted, fontFamily: css('--font-sans') }, animationDuration: 180, ...option(c) }, true)
    }
    draw()
    const ro = new ResizeObserver(() => chart.resize()); ro.observe(ref.current)
    const mo = new MutationObserver(draw); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => { ro.disconnect(); mo.disconnect(); chart.dispose() }
  }, [option])
  return <div ref={ref} role="img" aria-label={label} style={{ height, width: '100%' }} />
}

export const axisStyle = (c: { muted: string; grid: string }) => ({
  axisLabel: { color: c.muted }, axisLine: { lineStyle: { color: c.grid } }, splitLine: { lineStyle: { color: c.grid } },
})
