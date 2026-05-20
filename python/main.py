"""
J.A.R.V.I.S — Python Backend (WebSocket + Voice + AI)
Runs as child process spawned by Electron.
Communicates via ws://127.0.0.1:8765/ws
"""
import sys
import os
import json
import asyncio
import logging
import threading
import time
import uuid
from pathlib import Path

# Resolve JARVIS root (two levels up from neocore-base/python/)
ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT))

import psutil
import websockets
from websockets.server import WebSocketServerProtocol

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(name)s] %(levelname)s: %(message)s",
    handlers=[
        logging.StreamHandler(sys.stdout),
        logging.FileHandler(ROOT / "memory" / "backend.log", encoding="utf-8"),
    ],
)
logger = logging.getLogger("jarvis.backend")

# ── Load config ─────────────────────────────────────────────────────────────

def load_config() -> dict:
    path = ROOT / "config.json"
    with open(path, encoding="utf-8") as f:
        return json.load(f)

CFG = load_config()
LANG = CFG.get("language", "es")

# ── Lazy-import JARVIS core ──────────────────────────────────────────────────

memory = None
computer = None
brain = None
speaker = None
listener = None

def init_core():
    global memory, computer, brain, speaker, listener
    logger.info("Initializing JARVIS core...")

    from core.brain.memory import JARVISMemory
    from core.control.computer import ComputerControl
    from core.brain.brain import JARVISBrain
    from core.voice.speaker import JARVISSpeaker
    from core.voice.listener import VoiceListener

    memory = JARVISMemory(str(ROOT / "memory"))
    computer = ComputerControl()
    brain = JARVISBrain(CFG, memory, computer)
    speaker = JARVISSpeaker(CFG)
    listener = VoiceListener(CFG)

    # Pre-seed user name
    if CFG.get("user", {}).get("name") and not memory.profile.get("name"):
        memory.set_name(CFG["user"]["name"])

    logger.info("JARVIS core ready.")

# ── Connected clients ────────────────────────────────────────────────────────

clients: set[WebSocketServerProtocol] = set()

async def broadcast(data: dict):
    if not clients:
        return
    msg = json.dumps(data, ensure_ascii=False)
    dead = set()
    for ws in list(clients):
        try:
            await ws.send(msg)
        except Exception:
            dead.add(ws)
    clients.difference_update(dead)

def broadcast_sync(data: dict):
    """Thread-safe broadcast from non-async threads."""
    loop = asyncio.get_event_loop()
    asyncio.run_coroutine_threadsafe(broadcast(data), loop)

# ── Voice state ───────────────────────────────────────────────────────────────

_voice_enabled = threading.Event()   # False = completely off
_standby       = threading.Event()   # True  = standby (paused but resumable)
_voice_thread: threading.Thread | None = None

def _set_voice_status(status: str, detail: str = ""):
    broadcast_sync({"type": "voice_status", "status": status, "detail": detail})

# ── Whisper preload (avoids freeze on first speech) ───────────────────────────

def _preload_whisper():
    try:
        logger.info("Preloading Whisper model in background…")
        listener._get_model()
        logger.info("Whisper model ready.")
        broadcast_sync({"type": "log", "message": "🎤 Modelo de voz cargado."})
    except Exception as e:
        logger.warning(f"Whisper preload error: {e}")

# ── Voice loop (with standby support + auto-restart) ─────────────────────────

def _voice_loop():
    logger.info("Voice loop started")
    listener.start_stream()
    try:
        while _voice_enabled.is_set():
            # ── STANDBY: mic alive but not processing ──
            if _standby.is_set():
                # drain audio queue so we don't process stale audio on resume
                listener._drain_queue()
                time.sleep(0.3)
                continue

            _set_voice_status("listening")
            command = listener.wait_for_wake_word()

            if not _voice_enabled.is_set():
                break
            if _standby.is_set() or command is None:
                continue

            # ── Wake word hit ──
            speaker.play_activation()
            _set_voice_status("active")

            user_text = command if command else None
            if not user_text:
                _set_voice_status("listening", "esperando orden…")
                user_text = listener.listen_once()

            if not user_text or not _voice_enabled.is_set() or _standby.is_set():
                _set_voice_status("listening")
                continue

            broadcast_sync({
                "type": "voice_user_message",
                "content": user_text,
                "id": str(uuid.uuid4()),
            })

            _set_voice_status("processing")

            def _on_tool(name, args):
                _set_voice_status("tool", f"{name}(…)")
                broadcast_sync({
                    "type": "log",
                    "message": f"⚙ {name}: {json.dumps(args, ensure_ascii=False)[:80]}",
                })

            try:
                response = brain.chat(user_text, on_tool_call=_on_tool)
            except Exception as e:
                logger.error(f"Brain error: {e}", exc_info=True)
                response = f"Disculpe, Cristian — error al procesar: {e}"

            broadcast_sync({
                "type": "ai_response",
                "content": response,
                "id": str(uuid.uuid4()),
            })

            _set_voice_status("speaking")
            speaker.speak(response)
            # back to listening immediately
            _set_voice_status("listening")

    except Exception as e:
        logger.error(f"Voice loop crash: {e}", exc_info=True)
        _set_voice_status("error", str(e)[:80])
        # auto-restart after 3 s
        if _voice_enabled.is_set():
            time.sleep(3)
            _restart_voice_loop()
    finally:
        try:
            listener.stop_stream()
        except Exception:
            pass
        logger.info("Voice loop stopped")

def _restart_voice_loop():
    global _voice_thread
    _voice_thread = threading.Thread(target=_voice_loop, daemon=True, name="jarvis-voice")
    _voice_thread.start()

def start_voice():
    if _voice_enabled.is_set() and _voice_thread and _voice_thread.is_alive():
        return
    _voice_enabled.set()
    _standby.clear()
    _restart_voice_loop()

def stop_voice():
    _voice_enabled.clear()
    _standby.clear()
    if listener:
        listener._stop.set()

def set_standby(on: bool):
    if on:
        _standby.set()
        _set_voice_status("standby")
        broadcast_sync({"type": "log", "message": "⏸ JARVIS en standby — micrófono en pausa."})
    else:
        _standby.clear()
        if _voice_enabled.is_set():
            # un-pause the drain loop
            if listener:
                listener._stop.clear()
            broadcast_sync({"type": "log", "message": "▶ JARVIS activo — escuchando."})

# ── Watchdog: restart voice thread if it dies unexpectedly ───────────────────

def _watchdog_loop():
    while True:
        time.sleep(8)
        if _voice_enabled.is_set() and not _standby.is_set():
            if _voice_thread is None or not _voice_thread.is_alive():
                logger.warning("Voice thread died — restarting…")
                _restart_voice_loop()

# ── System metrics ────────────────────────────────────────────────────────────

async def metrics_broadcaster():
    while True:
        await asyncio.sleep(2)
        try:
            cpu = psutil.cpu_percent(interval=None)
            ram = psutil.virtual_memory().percent
            disk = psutil.disk_usage("/").percent
            net = psutil.net_io_counters()
            net_mb = (net.bytes_sent + net.bytes_recv) / 1e6
            await broadcast({
                "type": "metrics",
                "cpu": cpu,
                "ram": ram,
                "disk": disk,
                "network": min(100, net_mb / 10),
            })
        except Exception:
            pass

# ── Message handler ───────────────────────────────────────────────────────────

async def handle_message(ws: WebSocketServerProtocol, data: dict):
    action = data.get("action", "")

    if action == "get_metrics":
        cpu = psutil.cpu_percent(interval=None)
        ram = psutil.virtual_memory().percent
        disk = psutil.disk_usage("/").percent
        await ws.send(json.dumps({
            "type": "metrics",
            "cpu": cpu, "ram": ram, "disk": disk, "network": 0
        }))

    elif action == "chat":
        message = data.get("message", "").strip()
        if not message:
            return

        msg_id = str(uuid.uuid4())

        async def _stream_chat():
            await broadcast({
                "type": "streaming_chunk",
                "id": msg_id,
                "content": "",
            })
            def _on_tool(name, args):
                broadcast_sync({
                    "type": "log",
                    "message": f"⚙ {name}({json.dumps(args, ensure_ascii=False)[:60]})",
                })
            response = await asyncio.get_event_loop().run_in_executor(
                None, lambda: brain.chat(message, on_tool_call=_on_tool)
            )
            await broadcast({"type": "ai_response", "content": response, "id": msg_id})
            # TTS for text chat too (optional - check config)
            if CFG.get("sounds", {}).get("tts_on_text_chat", False):
                threading.Thread(target=speaker.speak, args=(response,), daemon=True).start()

        asyncio.create_task(_stream_chat())

    elif action == "terminal_cmd":
        command = data.get("command", "").strip()
        if command:
            output = await asyncio.get_event_loop().run_in_executor(
                None, lambda: computer.run_command(command)
            )
            await broadcast({
                "type": "terminal_output",
                "command": command,
                "output": output,
            })

    elif action == "toggle_voice":
        if _voice_enabled.is_set():
            stop_voice()
            await broadcast({"type": "voice_status", "status": "disabled"})
            await broadcast({"type": "log", "message": "🔇 Voz desactivada."})
        else:
            start_voice()
            await broadcast({"type": "voice_status", "status": "listening"})
            await broadcast({"type": "log", "message": "🎤 Voz activada. Di 'Jarvis' para activar."})

    elif action == "standby":
        set_standby(True)

    elif action == "resume":
        set_standby(False)
        await broadcast({"type": "voice_status", "status": "listening"})

    elif action == "get_llm_settings":
        provider = CFG["brain"]["provider"]
        await ws.send(json.dumps({
            "type": "llm_settings",
            "provider": provider,
            "providers": ["ollama", "anthropic", "openai"],
            "offline_mode": False,
        }))

    elif action == "set_llm_settings":
        prov = data.get("provider")
        if prov in ("ollama", "anthropic", "openai"):
            CFG["brain"]["provider"] = prov
            # Reinit brain with new provider
            global brain
            from core.brain.brain import JARVISBrain
            brain = JARVISBrain(CFG, memory, computer)
            await broadcast({"type": "log", "message": f"Proveedor cambiado a: {prov}"})

    elif action == "action_approval_response":
        pass  # handled inline

# ── WebSocket server ──────────────────────────────────────────────────────────

async def ws_handler(ws: WebSocketServerProtocol):
    clients.add(ws)
    remote = ws.remote_address
    logger.info(f"Client connected: {remote}")

    # Send initial status
    provider = CFG["brain"]["provider"]
    voice_active = _voice_enabled.is_set()
    await ws.send(json.dumps({
        "type": "jarvis_init",
        "provider": provider,
        "voice_enabled": voice_active,
        "language": LANG,
        "user_name": memory.profile.get("name", "señor") if memory else "señor",
    }))
    await ws.send(json.dumps({
        "type": "llm_settings",
        "provider": provider,
        "providers": ["ollama", "anthropic", "openai"],
        "offline_mode": False,
    }))

    try:
        async for raw in ws:
            try:
                data = json.loads(raw)
                await handle_message(ws, data)
            except json.JSONDecodeError:
                pass
            except Exception as e:
                logger.error(f"Handler error: {e}", exc_info=True)
                await ws.send(json.dumps({
                    "type": "ai_response",
                    "content": f"Error interno: {e}",
                }))
    except websockets.exceptions.ConnectionClosedOK:
        pass
    except websockets.exceptions.ConnectionClosedError:
        pass
    finally:
        clients.discard(ws)
        logger.info(f"Client disconnected: {remote}")

# ── Main ──────────────────────────────────────────────────────────────────────

async def main():
    init_core()

    # Preload Whisper in background so first speech has no freeze
    threading.Thread(target=_preload_whisper, daemon=True, name="whisper-preload").start()

    # Auto-start voice
    if CFG.get("voice", {}).get("auto_start", True):
        start_voice()

    # Watchdog thread
    threading.Thread(target=_watchdog_loop, daemon=True, name="jarvis-watchdog").start()

    # Start metrics broadcaster
    asyncio.create_task(metrics_broadcaster())

    logger.info("Starting WebSocket server on ws://127.0.0.1:8765/ws")
    async with websockets.serve(ws_handler, "127.0.0.1", 8765):
        logger.info("JARVIS backend online.")
        await asyncio.Future()  # run forever

if __name__ == "__main__":
    asyncio.run(main())
