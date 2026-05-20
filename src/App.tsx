import { useCallback, useEffect, useRef, useState } from 'react'
import TimerWindow from '@features/timer/TimerWindow'
import StopwatchWindow from '@features/stopwatch/StopwatchWindow'
import {
  NeuralCircle, ChatPanel, CommandLog, TacticalTerminal,
  DynamicWidget, HudMetricCallouts, AiStatusBox, type WidgetData
} from '@features/index'
import VoiceIndicator, { type VoiceStatus } from './components/VoiceIndicator'
import BootScreen from './components/BootScreen'

declare global {
  interface Window {
    electronAPI: {
      hideWindow: () => Promise<void>
      showWindow: () => Promise<void>
      sendToBackend: (data: any) => Promise<any>
      onBackendMessage: (callback: (data: any) => void) => () => void
      onSystemMetrics: (callback: (data: any) => void) => () => void
    }
  }
}

export interface SystemMetrics { cpu: number; ram: number; disk: number; network: number }
export interface ChatMessage {
  id: string; role: 'user' | 'ai' | 'council'
  content: string; memberName?: string; modelColor?: string
}
export interface LogEntry { id: string; message: string; timestamp: Date }

type BootPhase = 'booting' | 'entering' | 'online'

function App() {
  const [bootPhase, setBootPhase]           = useState<BootPhase>('booting')
  const [metrics, setMetrics]               = useState<SystemMetrics>({ cpu: 0, ram: 0, disk: 0, network: 0 })
  const [aiStatus, setAiStatus]             = useState<'idle' | 'thinking' | 'executing'>('idle')
  const [messages, setMessages]             = useState<ChatMessage[]>([])
  const [logs, setLogs]                     = useState<LogEntry[]>([])
  const [terminalOutput, setTerminalOutput] = useState<string[]>([])
  const [widgets, setWidgets]               = useState<WidgetData[]>([])
  const [showSettings, setShowSettings]     = useState(false)
  const [llmProvider, setLlmProvider]       = useState('ollama')
  const [availableProviders, setAvailableProviders] = useState(['ollama', 'anthropic', 'openai'])
  const [offlineMode, setOfflineMode]       = useState(false)
  const [pendingApproval, setPendingApproval] = useState<{ id: string; type: string; description: string } | null>(null)
  const [timerState, setTimerState]         = useState({ visible: false, minimized: false })
  const [stopwatchState, setStopwatchState] = useState({ visible: false, minimized: false })
  const [ttsEnabled, setTtsEnabled]         = useState(false)
  const [voiceEnabled, setVoiceEnabled]     = useState(false)
  const [voiceStatus, setVoiceStatus]       = useState<VoiceStatus>('idle')
  const [voiceDetail, setVoiceDetail]       = useState('')
  const [standby, setStandby]               = useState(false)

  const messagesRef = useRef<ChatMessage[]>([])
  useEffect(() => { messagesRef.current = messages }, [messages])

  // ── Boot sequence ─────────────────────────────────────────────
  const handleBootComplete = useCallback(() => {
    setBootPhase('entering')
    setTimeout(() => setBootPhase('online'), 50)
  }, [])

  // ── Backend messages ──────────────────────────────────────────
  useEffect(() => {
    if (!window.electronAPI) return

    const rmMetrics = window.electronAPI.onSystemMetrics((data: SystemMetrics) => {
      setMetrics(data)
    })

    const rmBackend = window.electronAPI.onBackendMessage((data: any) => {
      if (data.type === 'voice_status') {
        const s = data.status as VoiceStatus
        setVoiceStatus(s)
        setVoiceDetail(data.detail || '')
        if (s === 'standby') setStandby(true)
        else if (s === 'listening' || s === 'active') { setStandby(false); setVoiceEnabled(true) }
        else if (s === 'disabled') { setVoiceEnabled(false); setStandby(false) }
        return
      }
      if (data.type === 'voice_user_message') {
        setMessages(prev => [...prev, { id: data.id || Date.now().toString(), role: 'user', content: data.content }])
        setAiStatus('thinking')
        return
      }
      if (data.type === 'jarvis_init') {
        setVoiceEnabled(data.voice_enabled ?? false)
        setLlmProvider(data.provider || 'ollama')
        if (data.voice_enabled) setVoiceStatus('listening')
        return
      }
      if (data.type === 'ai_response') {
        setMessages(prev => [...prev, { id: data.id || Date.now().toString(), role: 'ai', content: data.content || '' }])
        setAiStatus('idle')
      } else if (data.type === 'streaming_chunk') {
        setAiStatus('executing')
        setMessages(prev => {
          const last = prev[prev.length - 1]
          if (last?.id === data.id) {
            const u = [...prev]; u[u.length - 1] = { ...last, content: (last.content || '') + (data.content || '') }; return u
          }
          return [...prev, { id: data.id, role: 'ai', content: data.content || '' }]
        })
      } else if (data.type === 'streaming_end') {
        setAiStatus('idle')
      } else if (data.type === 'terminal_output') {
        setTerminalOutput(prev => [...prev.slice(-49), `> ${data.command}`, data.output])
        setAiStatus('idle')
      } else if (data.type === 'create_widget') {
        setWidgets(prev => [...prev.filter(w => w.id !== data.id), {
          id: data.id || Date.now().toString(), title: data.title || 'JARVIS MODULE',
          type: data.widget_type || 'text', content: data.content || '',
          x: data.x || 400, y: data.y || 100,
          animated: data.animated, theme: data.theme || 'default', alwaysOnTop: !!data.always_on_top,
        }]); setAiStatus('idle')
      } else if (data.type === 'update_widget') {
        setWidgets(prev => prev.map(w => w.id === data.id
          ? { ...w, content: typeof data.content === 'string' ? data.content.slice(0, 1500) : w.content,
              animated: data.animated ?? w.animated, theme: data.theme ?? w.theme,
              alwaysOnTop: data.always_on_top ?? w.alwaysOnTop }
          : w)); setAiStatus('idle')
      } else if (data.type === 'log') {
        setLogs(prev => [...prev, { id: Date.now().toString(), message: data.message, timestamp: new Date() }])
      } else if (data.type === 'llm_settings') {
        if (data.provider) setLlmProvider(data.provider)
        if (Array.isArray(data.providers)) setAvailableProviders(data.providers)
        if (typeof data.offline_mode === 'boolean') setOfflineMode(data.offline_mode)
      } else if (data.type === 'action_approval_request') {
        setPendingApproval({ id: data.id, type: data.approval_type, description: data.description })
      }
    })

    window.electronAPI.sendToBackend({ action: 'get_llm_settings' })

    const poll = setInterval(() => {
      window.electronAPI?.sendToBackend({ action: 'get_metrics' }).catch(() => {})
    }, 2000)

    return () => { clearInterval(poll); rmMetrics?.(); rmBackend?.() }
  }, [])

  // ── Actions ───────────────────────────────────────────────────
  const handleSendMessage = useCallback(async (message: string) => {
    setMessages(prev => [...prev, { id: Date.now().toString(), role: 'user', content: message }])
    setAiStatus('thinking')
    try {
      const res = await window.electronAPI?.sendToBackend({ action: 'chat', message, history: messagesRef.current })
      if (res?.error) { setLogs(prev => [...prev, { id: Date.now().toString(), message: `Error: ${res.error}`, timestamp: new Date() }]); setAiStatus('idle') }
    } catch { setAiStatus('idle') }
  }, [])

  const handleToggleVoice = useCallback(() => {
    window.electronAPI?.sendToBackend({ action: 'toggle_voice' })
    setVoiceEnabled(v => !v)
  }, [])

  const handleToggleStandby = useCallback(() => {
    if (standby) {
      window.electronAPI?.sendToBackend({ action: 'resume' })
      setStandby(false)
      setVoiceStatus('listening')
    } else {
      window.electronAPI?.sendToBackend({ action: 'standby' })
      setStandby(true)
      setVoiceStatus('standby' as VoiceStatus)
    }
  }, [standby])

  const handleExecuteCommand = useCallback(async (cmd: string) => {
    await window.electronAPI?.sendToBackend({ action: 'terminal_cmd', command: cmd }).catch(() => {})
  }, [])

  const closeWidget = useCallback((id: string) => {
    setWidgets(prev => prev.filter(w => w.id !== id))
  }, [])

  const saveSettings = useCallback(() => {
    window.electronAPI?.sendToBackend({ action: 'set_llm_settings', provider: llmProvider, offline_mode: offlineMode })
    setShowSettings(false)
  }, [llmProvider, offlineMode])

  // ── Render ────────────────────────────────────────────────────
  const hudClass = bootPhase === 'entering' ? 'hud-entering'
                 : bootPhase === 'online'   ? 'hud-online'
                 : 'hud-entering'

  return (
    <>
      {/* BOOT SCREEN */}
      {bootPhase === 'booting' && <BootScreen onComplete={handleBootComplete} />}

      {/* STANDBY overlay + badge */}
      {standby && (
        <>
          <div className="standby-overlay" />
          <div className="standby-badge" onClick={handleToggleStandby} style={{ cursor: 'pointer' }}>
            <div className="standby-pulse" />
            <span>J.A.R.V.I.S — STANDBY</span>
            <span style={{ fontSize: 9, color: 'var(--text-dim)', letterSpacing: 1 }}>clic para reactivar</span>
          </div>
        </>
      )}

      <div className={`hud-container ${hudClass}`}>
        {/* LEFT PANEL */}
        <div className="left-panel">
          <div className="neural-circle-container">
            <NeuralCircle metrics={metrics} />
            <HudMetricCallouts metrics={metrics} />
          </div>
          <AiStatusBox aiStatus={standby ? 'idle' : aiStatus} />
          <VoiceIndicator
            status={voiceStatus}
            detail={voiceDetail}
            voiceEnabled={voiceEnabled}
            onToggle={handleToggleVoice}
          />
        </div>

        {/* RIGHT PANEL */}
        <div className="right-panel">
          <ChatPanel
            messages={messages}
            onSendMessage={handleSendMessage}
            aiStatus={aiStatus}
            voiceEnabled={voiceEnabled}
            voiceStatus={voiceStatus}
            onToggleVoice={handleToggleVoice}
            ttsEnabled={ttsEnabled}
            onToggleTts={() => setTtsEnabled(v => !v)}
          />
          <CommandLog logs={logs} />
        </div>

        {/* SETTINGS */}
        {showSettings && (
          <div className="settings-overlay glass-panel">
            <div className="settings-header">
              <h3 style={{ margin: 0, fontSize: 11 }}>JARVIS — CONFIGURACIÓN</h3>
              <button className="close-btn" onClick={() => setShowSettings(false)}>✕</button>
            </div>
            <div className="settings-body">
              <div className="setting-row">
                <label>PROVEEDOR IA</label>
                <select value={llmProvider} onChange={e => setLlmProvider(e.target.value)} className="hud-select">
                  {availableProviders.map(p => <option key={p} value={p}>{p.toUpperCase()}</option>)}
                </select>
              </div>
              <div className="setting-row">
                <label>MODO OFFLINE</label>
                <button className={`control-btn ${offlineMode ? 'active' : ''}`}
                  onClick={() => setOfflineMode(v => !v)} style={{ width: 60 }}>
                  {offlineMode ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
            <div className="settings-footer">
              <button className="control-btn" onClick={saveSettings}>APLICAR</button>
            </div>
          </div>
        )}
      </div>

      <TacticalTerminal onExecute={handleExecuteCommand} terminalOutput={terminalOutput} />
      {widgets.map(w => <DynamicWidget key={w.id} widget={w} onClose={closeWidget} />)}

      {timerState.visible && (
        <TimerWindow visible={timerState.visible} minimized={timerState.minimized}
          onClose={() => setTimerState({ visible: false, minimized: false })}
          onMinimize={() => setTimerState(p => ({ ...p, minimized: true }))}
          onAction={(action, payload = {}) => window.electronAPI?.sendToBackend({ action, ...payload })} />
      )}
      {stopwatchState.visible && (
        <StopwatchWindow visible={stopwatchState.visible} minimized={stopwatchState.minimized}
          onClose={() => setStopwatchState({ visible: false, minimized: false })}
          onMinimize={() => setStopwatchState(p => ({ ...p, minimized: true }))} />
      )}

      {/* DOCK */}
      <div className="neo-dock">
        <div className="neo-dock-inner">

          {/* ── STANDBY / ACTIVE button — main action, always visible ── */}
          <button
            className={`dock-standby-btn ${standby ? 'is-standby' : 'is-active'}`}
            onClick={handleToggleStandby}
            title={standby ? 'Reactivar JARVIS (escucha)' : 'Poner JARVIS en standby'}
          >
            <div className="standby-icon">
              {standby ? '▶' : '⏸'}
            </div>
            <span className="dock-standby-label">{standby ? 'REACTIVAR' : 'STANDBY'}</span>
          </button>

          <div className="dock-separator" />

          <button className={`dock-icon ${timerState.minimized ? 'dock-icon-active' : ''}`}
            onClick={() => timerState.minimized ? setTimerState(p => ({ ...p, minimized: false })) : setTimerState({ visible: true, minimized: false })}>
            <div className="dock-icon-bg">
              <svg viewBox="0 0 28 28" fill="none">
                <circle cx="14" cy="14" r="11" stroke="currentColor" strokeWidth="1.5" />
                <line x1="14" y1="14" x2="14" y2="6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                <line x1="14" y1="14" x2="20" y2="17" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                <circle cx="14" cy="14" r="1.5" fill="currentColor" />
              </svg>
            </div>
            <span className="dock-label">Timer</span>
            {timerState.minimized && <div className="dock-dot" />}
          </button>

          <button className={`dock-icon ${stopwatchState.minimized ? 'dock-icon-active' : ''}`}
            onClick={() => stopwatchState.minimized ? setStopwatchState(p => ({ ...p, minimized: false })) : setStopwatchState({ visible: true, minimized: false })}>
            <div className="dock-icon-bg">
              <svg viewBox="0 0 28 28" fill="none">
                <circle cx="14" cy="16" r="10" stroke="currentColor" strokeWidth="1.5" />
                <line x1="14" y1="16" x2="14" y2="9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                <line x1="11" y1="3" x2="17" y2="3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                <line x1="14" y1="3" x2="14" y2="6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </div>
            <span className="dock-label">Watch</span>
            {stopwatchState.minimized && <div className="dock-dot" />}
          </button>

          <div className="dock-separator" />

          <button className="dock-icon dock-icon-action" onClick={() => setShowSettings(true)}>
            <div className="dock-icon-bg">
              <svg viewBox="0 0 28 28" fill="none">
                <path d="M14 3.5L15.6 5.8L18.4 5.2L19.4 7.8L22 8.6L21.6 11.4L23.8 13L22.4 15.6L23.8 18L21.2 19L20.8 21.8L18 21.6L16.4 23.8L14 22.6L11.6 23.8L10 21.6L7.2 21.8L6.8 19L4.2 18L5.6 15.6L4.2 13L6.4 11.4L6 8.6L8.6 7.8L9.6 5.2L12.4 5.8Z"
                  stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                <circle cx="14" cy="14" r="3.5" stroke="currentColor" strokeWidth="1.4" />
              </svg>
            </div>
            <span className="dock-label">Config</span>
          </button>

          <button className="dock-icon dock-icon-action" onClick={() => window.electronAPI?.hideWindow()}>
            <div className="dock-icon-bg">
              <svg viewBox="0 0 28 28" fill="none">
                <path d="M5 14C5 14 8.5 8 14 8C19.5 8 23 14 23 14C23 14 19.5 20 14 20C8.5 20 5 14 5 14Z" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="14" cy="14" r="3" stroke="currentColor" strokeWidth="1.5" />
                <line x1="5" y1="5" x2="23" y2="23" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </div>
            <span className="dock-label">Ocultar</span>
          </button>
        </div>
      </div>

      {/* APPROVAL MODAL */}
      {pendingApproval && (
        <div className="approval-overlay">
          <div className="approval-modal glass-panel">
            <div className="approval-header">⚠ ACCIÓN REQUIERE AUTORIZACIÓN</div>
            <div className="approval-body">
              <div className="approval-type">TIPO: {pendingApproval.type.toUpperCase()}</div>
              <div className="approval-desc">{pendingApproval.description}</div>
            </div>
            <div className="approval-footer">
              <button className="control-btn reject-btn"
                onClick={() => { window.electronAPI?.sendToBackend({ action: 'action_approval_response', id: pendingApproval.id, approved: false }); setPendingApproval(null) }}>
                RECHAZAR
              </button>
              <button className="control-btn approve-btn"
                onClick={() => { window.electronAPI?.sendToBackend({ action: 'action_approval_response', id: pendingApproval.id, approved: true }); setPendingApproval(null) }}>
                APROBAR
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default App
