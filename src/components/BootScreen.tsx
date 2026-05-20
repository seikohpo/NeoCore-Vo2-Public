import { useEffect, useState } from 'react'

interface Props {
  onComplete: () => void
}

const BOOT_LINES = [
  'Iniciando J.A.R.V.I.S v2.0...',
  'Cargando módulos de voz...',
  'Conectando con IA local...',
  'Inicializando control del sistema...',
  'Cargando memoria de usuario...',
  'Todos los sistemas en línea.',
]

export default function BootScreen({ onComplete }: Props) {
  const [lineIndex, setLineIndex] = useState(0)
  const [progress, setProgress] = useState(0)
  const [fading, setFading] = useState(false)
  const [gone, setGone] = useState(false)

  useEffect(() => {
    // Advance boot lines
    const step = 320
    const timers: ReturnType<typeof setTimeout>[] = []

    BOOT_LINES.forEach((_, i) => {
      timers.push(setTimeout(() => {
        setLineIndex(i)
        setProgress(Math.round(((i + 1) / BOOT_LINES.length) * 100))
      }, i * step + 400))
    })

    // Start fade-out after all lines shown
    const fadeDelay = BOOT_LINES.length * step + 700
    timers.push(setTimeout(() => setFading(true), fadeDelay))
    timers.push(setTimeout(() => { setGone(true); onComplete() }, fadeDelay + 650))

    return () => timers.forEach(clearTimeout)
  }, [onComplete])

  if (gone) return null

  return (
    <div className={`boot-screen${fading ? ' fade-out' : ''}`}>
      {/* Arc reactor */}
      <div className="boot-reactor">
        <div className="boot-reactor-ring" />
        <div className="boot-reactor-ring" />
        <div className="boot-reactor-ring" />
        <div className="boot-reactor-core" />
      </div>

      {/* Title */}
      <div className="boot-text-block">
        <div className="boot-title">J.A.R.V.I.S</div>
        <div className="boot-subtitle">JUST A RATHER VERY INTELLIGENT SYSTEM</div>
      </div>

      {/* Progress */}
      <div className="boot-progress">
        <div className="boot-progress-fill" style={{ width: `${progress}%` }} />
      </div>

      {/* Status lines */}
      <div className="boot-text-block" style={{ minHeight: 28 }}>
        {BOOT_LINES.slice(0, lineIndex + 1).map((line, i) => (
          <div
            key={i}
            className="boot-status-line visible"
            style={{
              color: i === lineIndex ? 'var(--green)' : 'var(--text-dim)',
              fontSize: i === lineIndex ? 11 : 9,
              opacity: i === lineIndex ? 1 : 0.4,
            }}
          >
            {i < lineIndex ? '✓' : '▶'} {line}
          </div>
        ))}
      </div>
    </div>
  )
}
