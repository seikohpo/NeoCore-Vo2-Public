import { memo } from 'react'
import { SystemMetrics } from '../App'

interface Props {
  metrics: SystemMetrics
}

const NeuralCircle = memo(function NeuralCircle({ metrics }: Props) {
  const ring = (val: number, r: number, stroke: number) => {
    const c = 2 * Math.PI * r
    return { c, off: c - (val / 100) * c }
  }

  const cpu  = ring(metrics.cpu,  140, 7)
  const ram  = ring(metrics.ram,  105, 5)
  const disk = ring(metrics.disk,  70, 4)

  return (
    <div className="neural-circle">
      {/* Glow core background */}
      <div className="arc-reactor-core" />

      {/* Outer ring — CPU (blue) */}
      <svg className="circle-ring-svg" viewBox="0 0 400 400"
        style={{ animation: 'rotate 25s linear infinite', willChange: 'transform' }}>
        <circle cx="200" cy="200" r="140" className="progress-circle-bg"
          style={{ stroke: 'rgba(0, 100, 255, 0.1)', strokeWidth: 7 }} />
        <circle cx="200" cy="200" r="140" className="progress-circle"
          strokeDasharray={cpu.c} strokeDashoffset={cpu.off}
          style={{ stroke: 'var(--blue-light)', strokeWidth: 7,
                   transition: 'stroke-dashoffset 1s ease-out',
                   filter: 'drop-shadow(0 0 6px rgba(0, 170, 255, 0.6))' }} />
      </svg>

      {/* Middle ring — RAM (cyan) */}
      <svg className="circle-ring-svg" viewBox="0 0 280 280"
        style={{ width: '70%', height: '70%', top: '15%', left: '15%', position: 'absolute',
                 animation: 'rotate 18s linear infinite reverse' }}>
        <circle cx="140" cy="140" r="105" className="progress-circle-bg"
          style={{ stroke: 'rgba(0, 212, 255, 0.1)', strokeWidth: 5 }} />
        <circle cx="140" cy="140" r="105" className="progress-circle"
          strokeDasharray={ram.c} strokeDashoffset={ram.off}
          style={{ stroke: 'var(--cyan)', strokeWidth: 5,
                   transition: 'stroke-dashoffset 1s ease-out',
                   filter: 'drop-shadow(0 0 5px rgba(0, 212, 255, 0.5))' }} />
      </svg>

      {/* Inner ring — DISK (gold) */}
      <svg className="circle-ring-svg" viewBox="0 0 200 200"
        style={{ width: '43%', height: '43%', top: '28.5%', left: '28.5%', position: 'absolute',
                 animation: 'rotate 12s linear infinite' }}>
        <circle cx="100" cy="100" r="70" className="progress-circle-bg"
          style={{ stroke: 'rgba(255, 183, 0, 0.1)', strokeWidth: 4 }} />
        <circle cx="100" cy="100" r="70" className="progress-circle"
          strokeDasharray={disk.c} strokeDashoffset={disk.off}
          style={{ stroke: 'var(--gold)', strokeWidth: 4,
                   transition: 'stroke-dashoffset 1s ease-out',
                   filter: 'drop-shadow(0 0 4px rgba(255, 183, 0, 0.6))' }} />
      </svg>

      {/* Hexagonal inner frame */}
      <svg viewBox="0 0 100 100"
        style={{ position: 'absolute', width: '38%', height: '38%', top: '31%', left: '31%',
                 opacity: 0.35, animation: 'rotate 30s linear infinite' }}>
        <polygon points="50,5 95,27.5 95,72.5 50,95 5,72.5 5,27.5"
          fill="none" stroke="var(--cyan)" strokeWidth="1" />
      </svg>

      {/* Center Arc Reactor glow */}
      <div className="arc-reactor-inner" />

      {/* Center labels */}
      <div style={{
        position: 'absolute',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 2,
        zIndex: 2,
      }}>
        <div style={{ fontSize: 9, letterSpacing: '4px', color: 'var(--cyan)', fontWeight: 700, opacity: 0.8 }}>
          JARVIS
        </div>
        <div style={{ fontSize: 18, fontWeight: 900, color: 'var(--cyan)',
                      textShadow: '0 0 15px rgba(0, 212, 255, 0.8)', letterSpacing: 2 }}>
          {metrics.cpu.toFixed(0)}%
        </div>
        <div style={{ fontSize: 8, color: 'var(--text-dim)', letterSpacing: '2px' }}>
          CPU
        </div>
      </div>
    </div>
  )
})

export default NeuralCircle
