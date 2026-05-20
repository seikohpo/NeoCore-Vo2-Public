import type { SystemMetrics } from '@/App'

interface HudMetricCalloutsProps {
  metrics: SystemMetrics
}

const METRICS = [
  { key: 'cpu',     label: 'CPU',  color: 'var(--blue-light)' },
  { key: 'ram',     label: 'RAM',  color: 'var(--cyan)' },
  { key: 'disk',    label: 'DISK', color: 'var(--gold)' },
  { key: 'network', label: 'NET',  color: 'var(--green)' },
] as const

export default function HudMetricCallouts({ metrics }: HudMetricCalloutsProps) {
  return (
    <div className="hud-metric-callouts">
      {METRICS.map(({ key, label, color }) => {
        const val = metrics[key]
        return (
          <div className="metric-callout" key={key}>
            <span className="metric-label">{label}</span>
            <div className="metric-bar">
              <div
                className="metric-bar-fill"
                style={{ width: `${Math.min(100, val)}%`, background: color }}
              />
            </div>
            <span className="metric-value" style={{ color }}>{val.toFixed(0)}%</span>
          </div>
        )
      })}
    </div>
  )
}
