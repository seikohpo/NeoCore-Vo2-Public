interface AiStatusBoxProps {
  aiStatus: 'idle' | 'thinking' | 'executing'
}

const STATUS_LABELS = {
  idle:      'J.A.R.V.I.S — EN LÍNEA',
  thinking:  'J.A.R.V.I.S — PROCESANDO',
  executing: 'J.A.R.V.I.S — EJECUTANDO',
}

const STATUS_COLORS = {
  idle:      'var(--cyan)',
  thinking:  'var(--gold)',
  executing: 'var(--green)',
}

export default function AiStatusBox({ aiStatus }: AiStatusBoxProps) {
  return (
    <div className="ai-status-box">
      <div
        className={`status-indicator ${aiStatus !== 'idle' ? 'thinking' : ''}`}
        style={{ background: STATUS_COLORS[aiStatus], boxShadow: `0 0 6px ${STATUS_COLORS[aiStatus]}` }}
      />
      <span style={{ color: STATUS_COLORS[aiStatus] }}>
        {STATUS_LABELS[aiStatus]}
      </span>
    </div>
  )
}
