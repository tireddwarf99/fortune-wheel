import { useState, useRef, useEffect } from "react"
import WheelCanvas, { drawWheel, useOffscreenWheel, setupHiDPICanvas } from "./WheelCanvas"
import Confetti    from "./Confetti"
import WinnerModal from "./WinnerModal"
import ConfirmModal from "./ConfirmModal"
import WinnersPanel from "./WinnersPanel"
import TimeControl  from "./TimeControl"
import { COLORS, GOLD, PINK, MUTED, TEXT, BORDER } from "../theme"
import { KEY_MODE1, KEY_MODE1_WINNERS, KEY_MODE1_SPINSEC, loadItems, saveItems } from "../storage"
import { DEFAULT_ITEMS } from "../theme"
import {
  panelStyle, inputStyle, addBtnStyle, removeBtn, btnStyle, itemRow,
} from "../styles"
import { calcSpin, easeWheel } from "../wheelAnimation"

export default function Mode1() {
  const [items,    setItems]    = useState(() => loadItems(KEY_MODE1, [...DEFAULT_ITEMS]))
  const [input,    setInput]    = useState("")
  const [bulkText, setBulkText] = useState("")
  const [showBulk, setShowBulk] = useState(false)
  const [spinning,    setSpinning]    = useState(false)
  const [winner,      setWinner]      = useState(null)
  const [showModal,   setShowModal]   = useState(false)
  const [confetti,    setConfetti]    = useState(false)
  const [confirmClear,setConfirmClear]= useState(false)
  const [inputError,  setInputError]  = useState("")
  const [winners,  setWinners]  = useState(() => loadItems(KEY_MODE1_WINNERS, []))
  const [spinSec,  setSpinSec]  = useState(() => {
    const saved = parseInt(loadItems(KEY_MODE1_SPINSEC, 7), 10)
    return isNaN(saved) ? 7 : Math.max(1, saved)
  })

  const canvasRef  = useRef(null)
  const rotRef     = useRef(0)
  const animRef    = useRef(null)

  // Offscreen double-buffer: строится один раз при смене items
  const offscreen  = useOffscreenWheel(items)

  useEffect(() => { saveItems(KEY_MODE1, items) }, [items])
  useEffect(() => { saveItems(KEY_MODE1_WINNERS, winners) }, [winners])
  useEffect(() => { saveItems(KEY_MODE1_SPINSEC, spinSec) }, [spinSec])

  // Настройка HiDPI при монтировании
  useEffect(() => {
    if (canvasRef.current) setupHiDPICanvas(canvasRef.current)
  }, [])

  // Перерисовка при смене items / offscreen
  useEffect(() => {
    drawWheel(canvasRef.current, items, rotRef.current, null, offscreen)
  }, [items, offscreen])

  function addItem() {
    const v = input.trim()
    if (!v) { setInputError("Введите название пункта"); return }
    if (items.includes(v)) { setInputError("Такой пункт уже есть"); return }
    setItems(p => [...p, v]); setInput(""); setWinner(null); setInputError("")
  }

  function addBulk() {
    const newItems = bulkText.split("\n").map(s => s.trim())
      .filter(s => s.length > 0 && !items.includes(s))
    if (!newItems.length) return
    setItems(p => [...p, ...newItems]); setBulkText(""); setShowBulk(false); setWinner(null)
  }

  function clearAll() { setConfirmClear(true) }

  function removeItem(idx) { setItems(p => p.filter((_, i) => i !== idx)); setWinner(null) }
  function removeWinner()  { if (!winner) return; setItems(p => p.filter(x => x !== winner)); setWinner(null) }

  function spin() {
    if (spinning || items.length < 2) return
    setWinner(null); setConfetti(false); setShowModal(false)

    const winIdx   = Math.floor(Math.random() * items.length)
    const finalRot = calcSpin(rotRef.current, items.length, winIdx, spinSec)
    const startRot = rotRef.current
    const startTime = performance.now()
    const dur = spinSec * 1000
    const snapItems   = items
    const snapOffscreen = offscreen

    setSpinning(true)

    function frame(now) {
      const elapsed = now - startTime
      const t = Math.min(elapsed / dur, 1)
      const curRot = startRot + (finalRot - startRot) * easeWheel(t)
      rotRef.current = curRot

      drawWheel(canvasRef.current, snapItems, curRot, null, snapOffscreen)

      if (t < 1) {
        animRef.current = requestAnimationFrame(frame)
      } else {
        rotRef.current = finalRot
        setSpinning(false)
        const won = snapItems[winIdx]
        setWinner(won)
        setWinners(w => [{ name: won, date: new Date().toISOString() }, ...w])
        setShowModal(true)
        setConfetti(true)
        setTimeout(() => setConfetti(false), 4000)
      }
    }
    animRef.current = requestAnimationFrame(frame)
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "580px 1fr", gap: 32, alignItems: "start" }}>
      <div style={{ display: "contents" }}>
        <Confetti active={confetti} />

        {confirmClear && (
          <ConfirmModal
            message="Очистить весь список?"
            onConfirm={() => { setItems([]); setWinner(null); setConfirmClear(false) }}
            onCancel={() => setConfirmClear(false)}
          />
        )}

        {showModal && (
          <WinnerModal
            winner={winner}
            mode={1}
            onClose={() => setShowModal(false)}
            onRemove={removeWinner}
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
          }}>◀</div>
          <WheelCanvas ref={canvasRef} items={items} rotation={rotRef.current} />
        </div>

        {/* Контрол времени вращения */}
        <div style={{ width: "100%", maxWidth: 200 }}>
          <TimeControl
            label="Время вращения"
            value={spinSec}
            onChange={setSpinSec}
            min={1}
            max={9999}
            step={1}
          />
        </div>

        <button onClick={spin} disabled={spinning || items.length < 2} style={btnStyle(spinning || items.length < 2)}>
          {spinning ? "Вращается…" : "Крутить!"}
        </button>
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

          <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 320, overflowY: "auto" }}>
            {items.length === 0 && (
              <div style={{ color: MUTED, fontSize: 14, textAlign: "center", padding: 20 }}>Список пуст</div>
            )}
            {items.map((item, i) => (
              <div key={i} style={itemRow(item === winner)}>
                <span style={{ color: COLORS[i % COLORS.length], fontWeight: 700, marginRight: 8, fontSize: 12 }}>●</span>
                <span style={{ flex: 1, color: TEXT, fontSize: 14 }}>{item}</span>
                <button onClick={() => removeItem(i)} style={removeBtn}>✕</button>
              </div>
            ))}
          </div>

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

        <WinnersPanel winners={winners} onClear={() => setWinners([])} />
      </div>
    </div>
  )
}
