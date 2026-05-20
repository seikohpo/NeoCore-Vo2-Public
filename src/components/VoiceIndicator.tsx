import { memo } from 'react'

export type VoiceStatus = 'idle' | 'listening' | 'active' | 'processing' | 'speaking' | 'disabled' | 'error' | 'tool'

interface Props {
  status: VoiceStatus
  detail?: string
  voiceEnabled: boolean
  onToggle: () => void
}

const LABELS: Record<VoiceStatus, string> = {
  idle:       'EN ESPERA',
  listening:  'ESCUCHANDO',
  active:     'JARVIS ACTIVO',
  processing: 'PROCESANDO',
  speaking:   'HABLANDO',
  disabled:   'VOZ DESACT.',
  error:      'ERROR VOZ',
  tool:       'EJECUTANDO',
}

const ICONS: Record<VoiceStatus, string> = {
  idle:       '🎤',
  listening:  '🎤',
  active:     '◈',
  processing: '⚙',
  speaking:   '🔊',
  disabled:   '🔇',
  error:      '⚠',
  tool:       '⚙',
}

const VoiceIndicator = memo(function VoiceIndicator({ status, detail, voiceEnabled, onToggle }: Props) {
  return (
    <div className="voice-status-panel glass-panel" style={{ cursor: 'default' }}>
      <div className={`voice-icon ${status}`}>
        {status === 'speaking' ? (
          <div className="voice-waveform">
            {[1,2,3,4,5].map(i => (
              <div key={i} className="voice-bar" style={{ animationDelay: `${i * 0.08}s` }} />
            ))}
          </div>
        ) : (
          <span style={{ fontSize: 13 }}>{ICONS[status]}</span>
        )}
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          fontSize: 9,
          letterSpacing: '2px',
          fontWeight: 700,
          color: status === 'listening' ? 'var(--blue-light)'
               : status === 'active'    ? 'var(--cyan)'
               : status === 'speaking'  ? 'var(--green)'
               : status === 'processing'|| status === 'tool' ? 'var(--gold)'
               : status === 'error'     ? 'var(--red)'
               : 'var(--text-dim)',
        }}>
          {LABELS[status]}
        </div>
        {detail && (
          <div style={{ fontSize: 9, color: 'var(--text-dim)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {detail}
          </div>
        )}
      </div>

      <button
        onClick={onToggle}
        title={voiceEnabled ? 'Desactivar voz' : 'Activar voz'}
        style={{
          background: 'none',
          border: `1px solid ${voiceEnabled ? 'var(--green)' : 'var(--border)'}`,
          borderRadius: 4,
          color: voiceEnabled ? 'var(--green)' : 'var(--text-dim)',
          fontSize: 9,
          padding: '3px 8px',
          cursor: 'pointer',
          fontFamily: 'var(--font-hud)',
          letterSpacing: '1px',
          flexShrink: 0,
          transition: 'all 0.15s',
        }}
      >
        {voiceEnabled ? 'ON' : 'OFF'}
      </button>
    </div>
  )
})

export default VoiceIndicator
