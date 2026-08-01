import { useState } from "react"
import ConfirmModal from "./ConfirmModal"
import { panelStyle } from "../styles"
import { TEXT, MUTED, BORDER, PURPLE, GOLD, PINK } from "../theme"

export default function BacklogPanel({ backlog, onMoveToList, onMoveAllToList, onClear }) {
  const [confirmMoveAll, setConfirmMoveAll] = useState(false)
  const [confirmClear,   setConfirmClear]   = useState(false)
  const [hoveredIdx,     setHoveredIdx]     = useState(null)

  return (
    <>
      {confirmMoveAll && (
        <ConfirmModal
          message="Перенести весь бэклог в список пунктов?"
          onConfirm={() => { onMoveAllToList(); setConfirmMoveAll(false) }}
          onCancel={() => setConfirmMoveAll(false)}
        />
      )}
      {confirmClear && (
        <ConfirmModal
          message="Очистить бэклог?"
          onConfirm={() => { onClear(); setConfirmClear(false) }}
          onCancel={() => setConfirmClear(false)}
        />
      )}

      <div style={{ ...panelStyle, minWidth: 240, maxWidth: 280 }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <h3 style={{ margin: 0, color: TEXT, fontSize: 16, fontWeight: 700 }}>
            📋 Бэклог
          </h3>
          <div style={{ display: "flex", gap: 6 }}>
            {backlog.length > 0 && (
              <>
                <button
                  onClick={() => setConfirmMoveAll(true)}
                  title="Перенести весь бэклог в список"
                  style={{
                    background: "transparent",
                    border: `1px solid ${GOLD}`,
                    borderRadius: 6,
                    color: GOLD,
                    fontSize: 11,
                    padding: "3px 8px",
                    cursor: "pointer",
                    transition: "all 0.2s",
                  }}
                  onMouseEnter={e => { e.currentTarget.style.background = `rgba(245,197,66,0.15)` }}
                  onMouseLeave={e => { e.currentTarget.style.background = "transparent" }}
                >
                  Все → 🎡
                </button>
                <button
                  onClick={() => setConfirmClear(true)}
                  style={{
                    background: "transparent", border: "none",
                    color: MUTED, fontSize: 12, cursor: "pointer",
                  }}
                >Очистить</button>
              </>
            )}
          </div>
        </div>

        {/* Subtitle */}
        <div style={{ color: MUTED, fontSize: 11, marginBottom: 12, lineHeight: 1.4 }}>
          Игры ожидают следующего круга.
          <br />Перенесите обратно в список, чтобы участвовали в колесе.
        </div>

        {/* List */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 360, overflowY: "auto" }}>
          {backlog.length === 0 && (
            <div style={{ color: MUTED, fontSize: 13, textAlign: "center", padding: "20px 0" }}>
              Бэклог пуст
            </div>
          )}
          {backlog.map((name, i) => (
            <div
              key={i}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              style={{
                display:      "flex",
                alignItems:   "center",
                gap:          8,
                background:   hoveredIdx === i ? `rgba(108,63,197,0.07)` : "transparent",
                border:       `1px solid ${hoveredIdx === i ? PURPLE : BORDER}`,
                borderRadius: 10,
                padding:      "10px 14px",
                transition:   "all 0.2s",
              }}
            >
              <span style={{ fontSize: 14 }}>📌</span>
              <span style={{ flex: 1, color: TEXT, fontWeight: 600, fontSize: 14, wordBreak: "break-word" }}>
                {name}
              </span>
              <button
                onClick={() => onMoveToList(i)}
                title="Перенести в список пунктов"
                style={{
                  background: "transparent",
                  border: `1px solid ${GOLD}`,
                  borderRadius: 6,
                  color: GOLD,
                  fontSize: 11,
                  padding: "2px 7px",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  opacity: hoveredIdx === i ? 1 : 0.5,
                  transition: "opacity 0.2s, background 0.2s",
                }}
                onMouseEnter={e => { e.currentTarget.style.background = `rgba(245,197,66,0.2)`; e.currentTarget.style.opacity = "1" }}
                onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.opacity = hoveredIdx === i ? "1" : "0.5" }}
              >
                → 🎡
              </button>
            </div>
          ))}
        </div>

        {/* Footer */}
        {backlog.length > 0 && (
          <div style={{ marginTop: 12, color: MUTED, fontSize: 11 }}>
            {backlog.length} игр(а) в бэклоге
          </div>
        )}
      </div>
    </>
  )
}
