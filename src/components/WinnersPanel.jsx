import { useState } from "react"
import ConfirmModal from "./ConfirmModal"
import { panelStyle } from "../styles"
import { GOLD, TEXT, MUTED, BORDER, PURPLE, PINK } from "../theme"

function formatDate(iso) {
  const d = new Date(iso)
  return d.toLocaleString("ru-RU", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  })
}

export default function WinnersPanel({ winners, onClear, onMoveToBacklog, onMoveAllToBacklog }) {
  const [confirmClear, setConfirmClear] = useState(false)
  const [confirmMoveAll, setConfirmMoveAll] = useState(false)
  const [hoveredIdx, setHoveredIdx] = useState(null)

  return (
    <>
      {confirmClear && (
        <ConfirmModal
          message="Очистить историю победителей?"
          onConfirm={() => { onClear(); setConfirmClear(false) }}
          onCancel={() => setConfirmClear(false)}
        />
      )}
      {confirmMoveAll && onMoveAllToBacklog && (
        <ConfirmModal
          message="Перенести всех победителей в бэклог?"
          onConfirm={() => { onMoveAllToBacklog(); setConfirmMoveAll(false) }}
          onCancel={() => setConfirmMoveAll(false)}
        />
      )}

      <div style={{ ...panelStyle, minWidth: 240, maxWidth: 280 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <h3 style={{ margin: 0, color: TEXT, fontSize: 16, fontWeight: 700 }}>🏆 Победители</h3>
          <div style={{ display: "flex", gap: 6 }}>
            {winners.length > 0 && (
              <>
                {onMoveAllToBacklog && (
                  <button
                    onClick={() => setConfirmMoveAll(true)}
                    title="Перенести всех в бэклог"
                    style={{
                      background: "transparent", border: `1px solid ${PURPLE}`,
                      borderRadius: 6, color: PURPLE, fontSize: 11,
                      padding: "3px 8px", cursor: "pointer",
                      transition: "all 0.2s",
                    }}
                    onMouseEnter={e => { e.currentTarget.style.background = `rgba(108,63,197,0.15)` }}
                    onMouseLeave={e => { e.currentTarget.style.background = "transparent" }}
                  >
                    Все → 📋
                  </button>
                )}
                <button
                  onClick={() => setConfirmClear(true)}
                  style={{ background: "transparent", border: "none", color: MUTED, fontSize: 12, cursor: "pointer" }}
                >Очистить</button>
              </>
            )}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 420, overflowY: "auto" }}>
          {winners.length === 0 && (
            <div style={{ color: MUTED, fontSize: 13, textAlign: "center", padding: "20px 0" }}>
              Пока нет победителей
            </div>
          )}
          {winners.map((w, i) => (
            <div
              key={i}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              style={{
                background:   hoveredIdx === i
                  ? `rgba(108,63,197,0.07)`
                  : i === 0 ? `rgba(245,197,66,0.08)` : "transparent",
                border:       `1px solid ${
                  hoveredIdx === i ? PURPLE : i === 0 ? "rgba(245,197,66,0.3)" : BORDER
                }`,
                borderRadius: 10,
                padding:      "10px 14px",
                transition:   "all 0.2s",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                <span style={{ fontSize: 14 }}>{i === 0 ? "🥇" : "🏅"}</span>
                <span style={{ color: i === 0 ? GOLD : TEXT, fontWeight: 700, fontSize: 14, wordBreak: "break-word", flex: 1 }}>
                  {w.name}
                </span>
                {onMoveToBacklog && (
                  <button
                    onClick={() => onMoveToBacklog(i)}
                    title="Перенести в бэклог"
                    style={{
                      background: "transparent",
                      border: `1px solid ${PURPLE}`,
                      borderRadius: 6,
                      color: PURPLE,
                      fontSize: 11,
                      padding: "2px 7px",
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                      opacity: hoveredIdx === i ? 1 : 0.5,
                      transition: "opacity 0.2s, background 0.2s",
                    }}
                    onMouseEnter={e => { e.currentTarget.style.background = `rgba(108,63,197,0.2)`; e.currentTarget.style.opacity = "1" }}
                    onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.opacity = hoveredIdx === i ? "1" : "0.5" }}
                  >
                    → 📋
                  </button>
                )}
              </div>
              <div style={{ color: MUTED, fontSize: 11 }}>{formatDate(w.date)}</div>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
