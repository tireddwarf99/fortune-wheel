import { useState, useRef, useEffect } from "react"
import WheelCanvas, { drawWheel, useOffscreenWheel, setupHiDPICanvas } from "./WheelCanvas"
import Confetti    from "./Confetti"
import WinnerModal from "./WinnerModal"
import ConfirmModal from "./ConfirmModal"
import WinnersPanel from "./WinnersPanel"
import BacklogPanel  from "./BacklogPanel"
import TimeControl   from "./TimeControl"
import { COLORS, GOLD, PINK, MUTED, TEXT, PURPLE, BORDER, SURFACE } from "../theme"
import { KEY_MODE2, KEY_MODE2_WINNERS, KEY_MODE2_SPINSEC, KEY_MODE2_BACKLOG, loadItems, saveItems } from "../storage"
import { DEFAULT_ITEMS } from "../theme"
import {
  panelStyle, inputStyle, addBtnStyle, removeBtn,
  btnStyle, itemRow, resetBtnStyle, nextWheelBtnStyle,
} from "../styles"
import { calcSpin, easeWheel } from "../wheelAnimation"

export default function Mode2() {
  const [items,     setItems]     = useState(() => loadItems(KEY_MODE2, [...DEFAULT_ITEMS]))
  const [removed,   setRemoved]   = useState([])
  const [input,     setInput]     = useState("")
  const [bulkText,  setBulkText]  = useState("")
  const [showBulk,  setShowBulk]  = useState(false)
  const [timer,     setTimer]     = useState(3)
  const [spinSec,   setSpinSec]   = useState(() => {
    const saved = parseInt(loadItems(KEY_MODE2_SPINSEC, 7), 10)
    return isNaN(saved) ? 7 : Math.max(1, saved)
  })
  const [spinning,  setSpinning]  = useState(false)
  const [current,   setCurrent]   = useState(null)
  const [countdown, setCountdown] = useState(null)
  const [confetti,     setConfetti]     = useState(false)
  const [showModal,    setShowModal]    = useState(false)
  const [winners,      setWinners]      = useState(() => loadItems(KEY_MODE2_WINNERS, []))
  const [backlog,      setBacklog]      = useState(() => loadItems(KEY_MODE2_BACKLOG, []))
  const [confirmClear, setConfirmClear] = useState(false)
  const [inputError,   setInputError]   = useState("")

  const canvasRef = useRef(null)
  const rotRef    = useRef(0)
  const animRef   = useRef(null)
  const timerRef  = useRef(null)

  const active = items.filter(x => !removed.includes(x))
  const activeKey = active.join("|")

  // Offscreen double-buffer: строится один раз при смене active
  const offscreen = useOffscreenWheel(active)

  useEffect(() => { saveItems(KEY_MODE2, items) },   [items])
  useEffect(() => { saveItems(KEY_MODE2_WINNERS, winners) }, [winners])
  useEffect(() => { saveItems(KEY_MODE2_SPINSEC, spinSec) }, [spinSec])
  useEffect(() => { saveItems(KEY_MODE2_BACKLOG, backlog) }, [backlog])

  // Настройка HiDPI при монтировании
  useEffect(() => {
    if (canvasRef.current) setupHiDPICanvas(canvasRef.current)
  }, [])

  // Перерисовка при смене active / offscreen
  useEffect(() => {
    drawWheel(canvasRef.current, active, rotRef.current, null, offscreen)
  }, [activeKey, offscreen]) // eslint-disable-line

  function addItem() {
    const v = input.trim()
    if (!v) { setInputError("Введите название пункта"); return }
    if (items.includes(v)) { setInputError("Такой пункт уже есть"); return }
    setItems(p => [...p, v]); setInput(""); setInputError("")
  }

  function addBulk() {
    const newItems = bulkText.split("\n").map(s => s.trim())
      .filter(s => s.length > 0 && !items.includes(s))
    if (!newItems.length) return
    setItems(p => [...p, ...newItems]); setBulkText(""); setShowBulk(false)
  }

  function clearAll() { setConfirmClear(true) }

  function removeItemFromList(idx) {
    const item = items[idx]
    setItems(p => p.filter((_, i) => i !== idx))
    setRemoved(p => p.filter(x => x !== item))
    if (current === item) { setCurrent(null); clearCountdown() }
  }

  function clearCountdown() { clearInterval(timerRef.current); setCountdown(null) }

  function resetWheel() {
    setRemoved([]); setCurrent(null); clearCountdown(); setConfetti(false); setShowModal(false)
  }

  function nextWheel() {
    if (active.length !== 1 || removed.length === 0) return
    const champion = active[0]
    setItems(p => p.filter(x => x !== champion))
    setRemoved([])
    setShowModal(false)
    setConfetti(false)
    setCurrent(null)
    clearCountdown()
  }

  // ─── Backlog handlers ──────────────────────────────────────────────────────
  function moveWinnerToBacklog(idx) {
    const winner = winners[idx]
    setWinners(prev => prev.filter((_, i) => i !== idx))
    // avoid duplicates in backlog
    setBacklog(prev => prev.includes(winner.name) ? prev : [winner.name, ...prev])
  }

  function moveAllWinnersToBacklog() {
    const names = winners.map(w => w.name)
    setWinners([])
    setBacklog(prev => {
      const existing = new Set(prev)
      const fresh = names.filter(n => !existing.has(n))
      return [...fresh, ...prev]
    })
  }

  function moveBacklogItemToList(idx) {
    const name = backlog[idx]
    setBacklog(prev => prev.filter((_, i) => i !== idx))
    // add to items only if not already present
    setItems(prev => prev.includes(name) ? prev : [...prev, name])
  }

  function moveAllBacklogToList() {
    setItems(prev => {
      const existing = new Set(prev)
      const fresh = backlog.filter(n => !existing.has(n))
      return [...prev, ...fresh]
    })
    setBacklog([])
  }

  function clearBacklog() { setBacklog([]) }

  function spin() {
    if (spinning || active.length < 2 || current !== null) return
    setCurrent(null); clearCountdown(); setConfetti(false); setShowModal(false)

    const winIdx   = Math.floor(Math.random() * active.length)
    const finalRot = calcSpin(rotRef.current, active.length, winIdx, spinSec)
    const startRot = rotRef.current
    const startTime = performance.now()
    const dur = spinSec * 1000
    const snapActive    = active
    const snapOffscreen = offscreen

    setSpinning(true)

    function frame(now) {
      const elapsed = now - startTime
      const t = Math.min(elapsed / dur, 1)
      const curRot = startRot + (finalRot - startRot) * easeWheel(t)
      rotRef.current = curRot

      // O(1) независимо от числа пунктов
      drawWheel(canvasRef.current, snapActive, curRot, null, snapOffscreen)
      if (t < 1) {
        animRef.current = requestAnimationFrame(frame)
      } else {
        rotRef.current = finalRot
        setSpinning(false)

        const won = snapActive[winIdx]
        setCurrent(won)
        setConfetti(true)
        setTimeout(() => setConfetti(false), 2500)

        let left = timer
        setCountdown(left)
        timerRef.current = setInterval(() => {
          left--
          setCountdown(left)
          if (left <= 0) {
            clearInterval(timerRef.current)
            setCountdown(null)
            setRemoved(prev => [...prev, won])

            const remaining = snapActive.filter(x => x !== won)
            if (remaining.length === 1) {
              const entry = { name: remaining[0], date: new Date().toISOString() }
              setWinners(w => [entry, ...w])
              setShowModal(true)
            }
            setCurrent(null)
          }
        }, 1000)
      }
    }
    animRef.current = requestAnimationFrame(frame)
  }

  const allDone = items.length > 0 && active.length === 0
  const roundComplete = active.length === 1 && removed.length > 0
  const lastChampion = roundComplete ? active[0] : null

  return (
    <div style={{ display: "grid", gridTemplateColumns: "580px 1fr", gap: 32, alignItems: "start" }}>
      <div style={{ display: "contents" }}>
        <Confetti active={confetti} />

        {confirmClear && (
          <ConfirmModal
            message="Очистить весь список?"
            onConfirm={() => { setItems([]); setRemoved([]); setCurrent(null); clearCountdown(); setConfirmClear(false) }}
            onCancel={() => setConfirmClear(false)}
          />
        )}
        {current && (
          <WinnerModal
            winner={current}
            emoji="❌"
            label="Выбывает"
            countdown={countdown}
            dismissable={false}
            onClose={() => {}}
          />
        )}

        {showModal && lastChampion && (
          <WinnerModal
            winner={lastChampion}
            mode={2}
            onClose={() => setShowModal(false)}
            onRemove={null}
          />
        )}
      </div>

      {/* Колесо */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20, marginLeft: -16 }}>
        <div style={{ position: "relative" }}>
          <div style={{
            position: "absolute", top: "50%", right: -2,
            transform: "translateY(-50%)", zIndex: 10,
            fontSize: 36, lineHeight: 1, color: GOLD,
            filter: "drop-shadow(0 0 8px rgba(245,197,66,1)) drop-shadow(0 2px 4px rgba(0,0,0,0.8))",
          }}>&#9664;</div>
          <WheelCanvas ref={canvasRef} items={active} rotation={rotRef.current} />
        </div>

        {/* Кнопка "Следующее колесо" — под колесом, над таймерами */}
        {roundComplete && !spinning && !current && (
          <button onClick={nextWheel} style={nextWheelBtnStyle}>
            Следующее колесо →
          </button>
        )}

        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16, width: "100%", maxWidth: 240 }}>
          {/* Контрол таймера удаления */}
          <TimeControl
            label="Таймер удаления"
            value={timer}
            onChange={setTimer}
            min={1}
            max={9999}
            step={1}
          />

          {/* Контрол времени вращения */}
          <TimeControl
            label="Время вращения"
            value={spinSec}
            onChange={setSpinSec}
            min={1}
            max={9999}
            step={1}
          />
        </div>

        <button
          onClick={spin}
          disabled={spinning || active.length < 2 || current !== null}
          style={btnStyle(spinning || active.length < 2 || current !== null)}
        >
          {spinning ? "Вращается…" : "Крутить!"}
        </button>

        {allDone && !spinning && (
          <div style={{ background: SURFACE, border: `2px solid ${PURPLE}`, borderRadius: 16, padding: "20px 28px", textAlign: "center" }}>
            <div style={{ color: TEXT, marginBottom: 12 }}>Все пункты выбыли!</div>
            <button onClick={resetWheel} style={resetBtnStyle}>Начать заново</button>
          </div>
        )}
      </div>

      {/* Панели справа от колеса */}
      <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "flex-start" }}>
        <div style={panelStyle}>
          <h3 style={{ margin: "0 0 16px", color: TEXT, fontSize: 16, fontWeight: 700 }}>
            Список пунктов
          </h3>

          <div style={{ display: "flex", gap: 8, marginBottom: inputError ? 4 : 8 }}>
            <input
              value={input}
              onChange={e => { setInput(e.target.value); setInputError("") }}
              onKeyDown={e => e.key === "Enter" && addItem()}
              placeholder="Новый пункт…"
              style={{ ...inputStyle, borderColor: inputError ? "#e84393" : undefined }}
            />
            <button onClick={addItem} style={addBtnStyle}>+</button>
          </div>
          {inputError && (
            <div style={{ color: "#e84393", fontSize: 12, marginBottom: 6, paddingLeft: 4 }}>
              {inputError}
            </div>
          )}

          <button onClick={() => setShowBulk(p => !p)} style={{
            background: "transparent", border: `1px solid ${BORDER}`, borderRadius: 8,
            color: MUTED, fontSize: 12, padding: "5px 12px", cursor: "pointer",
            marginBottom: 8, width: "100%",
          }}>
            {showBulk ? "▲ Скрыть пакетный ввод" : "▼ Добавить список сразу"}
          </button>

          {showBulk && (
            <div style={{ marginBottom: 12 }}>
              <textarea value={bulkText} onChange={e => setBulkText(e.target.value)}
                placeholder={"Каждый пункт с новой строки:\nПункт А\nПункт Б"}
                rows={5}
                style={{ ...inputStyle, width: "100%", resize: "vertical", display: "block", marginBottom: 8, fontFamily: "inherit", lineHeight: 1.5 }} />
              <button onClick={addBulk} style={{ ...addBtnStyle, width: "100%", fontSize: 14, padding: "9px 0" }}>
                Добавить все пункты
              </button>
            </div>
          )}

          <div style={{ marginBottom: 8, color: MUTED, fontSize: 12, textTransform: "uppercase", letterSpacing: 1 }}>
            На колесе ({active.length})
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 180, overflowY: "auto", marginBottom: 14 }}>
            {active.length === 0 && <div style={{ color: MUTED, fontSize: 14, padding: 8 }}>Нет пунктов</div>}
            {active.map((item, i) => (
              <div key={i} style={itemRow(item === current)}>
                <span style={{ color: COLORS[items.indexOf(item) % COLORS.length], fontWeight: 700, marginRight: 8, fontSize: 12 }}>●</span>
                <span style={{ flex: 1, color: TEXT, fontSize: 14 }}>{item}</span>
                <button onClick={() => removeItemFromList(items.indexOf(item))} style={removeBtn}>✕</button>
              </div>
            ))}
          </div>

          {removed.length > 0 && (
            <>
              <div style={{ marginBottom: 8, color: MUTED, fontSize: 12, textTransform: "uppercase", letterSpacing: 1 }}>
                Выбывшие ({removed.length})
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 130, overflowY: "auto" }}>
                {removed.map((item, i) => (
                  <div key={i} style={{ ...itemRow(false), opacity: 0.45 }}>
                    <span style={{ color: MUTED, marginRight: 8 }}>✓</span>
                    <span style={{ flex: 1, color: MUTED, fontSize: 14, textDecoration: "line-through" }}>{item}</span>
                  </div>
                ))}
              </div>
            </>
          )}

          <div style={{ marginTop: 12, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ color: MUTED, fontSize: 12 }}>{items.length} пункт(ов) · сохраняется авто</span>
            {items.length > 0 && (
              <button onClick={clearAll} style={{
                background: "transparent", border: `1px solid ${PINK}`, borderRadius: 7,
                color: PINK, fontSize: 11, padding: "3px 10px", cursor: "pointer",
              }}>Очистить всё</button>
            )}
          </div>
        </div>

        <WinnersPanel
          winners={winners}
          onClear={() => setWinners([])}
          onMoveToBacklog={moveWinnerToBacklog}
          onMoveAllToBacklog={moveAllWinnersToBacklog}
        />
        <BacklogPanel
          backlog={backlog}
          onMoveToList={moveBacklogItemToList}
          onMoveAllToList={moveAllBacklogToList}
          onClear={clearBacklog}
        />
      </div>
    </div>
  )
}
