import { useState, useRef, useEffect, useMemo, memo } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { ChatMessage } from '../App'
import type { VoiceStatus } from './VoiceIndicator'

interface Props {
  messages: ChatMessage[]
  onSendMessage: (message: string) => void
  aiStatus: 'idle' | 'thinking' | 'executing'
  voiceEnabled: boolean
  voiceStatus: VoiceStatus
  onToggleVoice: () => void
  ttsEnabled: boolean
  onToggleTts: () => void
}

const ChatPanel = memo(function ChatPanel({
  messages, onSendMessage, aiStatus,
  voiceEnabled, voiceStatus, onToggleVoice,
  ttsEnabled, onToggleTts,
}: Props) {
  const [input, setInput] = useState('')
  const endRef = useRef<HTMLDivElement>(null)
  const plugins = useMemo(() => [remarkGfm], [])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, aiStatus])

  const send = (e: React.FormEvent) => {
    e.preventDefault()
    if (input.trim()) {
      onSendMessage(input.trim())
      setInput('')
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (input.trim()) {
        onSendMessage(input.trim())
        setInput('')
      }
    }
  }

  return (
    <div className="chat-panel glass-panel">
      {/* Header */}
      <div className="chat-header">
        <div className="chat-header-title">
          <div className="chat-header-dot" />
          <span>◈ J.A.R.V.I.S — INTERFAZ NEURAL</span>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <button
            className={`tts-toggle ${ttsEnabled ? 'on' : ''}`}
            onClick={onToggleTts}
          >
            TTS {ttsEnabled ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="chat-messages">
        {messages.length === 0 && aiStatus === 'idle' && (
          <div className="chat-message ai">
            Todos los sistemas en línea. Buenos días, señor. ¿En qué puedo asistirle?
          </div>
        )}

        {messages.slice(-80).map((msg) => (
          <div
            key={msg.id}
            className={`chat-message ${msg.role}`}
            style={msg.role === 'council' && msg.modelColor ? {
              borderLeft: `2px solid ${msg.modelColor === 'blood_red' ? '#ff4444' : '#44ff44'}`,
              background: msg.modelColor === 'blood_red' ? 'rgba(255,68,68,0.07)' : 'rgba(68,255,68,0.07)',
            } : undefined}
          >
            {msg.role === 'council' && msg.memberName && (
              <div className="council-tag" style={{
                color: msg.modelColor === 'blood_red' ? '#ff4444' : '#44ff44',
              }}>
                @{msg.memberName.toUpperCase()}
              </div>
            )}
            {msg.role === 'ai' || msg.role === 'council' ? (
              <ReactMarkdown remarkPlugins={plugins}>
                {msg.content}
              </ReactMarkdown>
            ) : (
              msg.content
            )}
          </div>
        ))}

        {aiStatus !== 'idle' && (
          <div className="chat-thinking">
            <div className="thinking-dot" />
            <div className="thinking-dot" />
            <div className="thinking-dot" />
            <span style={{ marginLeft: 6, fontSize: 10, letterSpacing: '1px' }}>
              {aiStatus === 'thinking' ? 'PROCESANDO...' : 'EJECUTANDO...'}
            </span>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Input */}
      <form className="chat-input-container" onSubmit={send}>
        <button
          type="button"
          className={`mic-button ${voiceEnabled ? 'voice-on' : ''}`}
          onClick={onToggleVoice}
          title={voiceEnabled ? 'Desactivar voz' : 'Activar voz'}
        >
          {voiceEnabled ? '🔊' : '🎤'}
        </button>
        <input
          type="text"
          className="chat-input"
          placeholder={voiceEnabled && voiceStatus === 'listening'
            ? 'Escuchando... di "Jarvis" para activar'
            : 'Mensaje para JARVIS...'}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
        />
        <button type="submit" className="send-button">ENVIAR</button>
      </form>
    </div>
  )
})

export default ChatPanel
