import { useEffect } from "react"
import { GOLD, PINK, MUTED, SURFACE, TEXT, BORDER } from "../theme"

export default function ConfirmModal({ message, onConfirm, onCancel }) {
  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") onCancel()
      if (e.key === "Enter")  onConfirm()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onConfirm, onCancel])

  return (
    <div
      onClick={onCancel}
      style={{
        position:       "fixed",
        inset:          0,
        background:     "rgba(0,0,0,0.72)",
        zIndex:         300,
        display:        "flex",
        alignItems:     "center",
        justifyContent: "center",
        backdropFilter: "blur(4px)",
        animation:      "fadeIn 0.15s ease",
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background:   SURFACE,
          border:       `1px solid ${BORDER}`,
          borderRadius: 20,
          padding:      "36px 44px",
          textAlign:    "center",
          maxWidth:     380,
          width:        "90%",
          boxShadow:    "0 24px 80px rgba(0,0,0,0.6)",
          animation:    "popIn 0.2s cubic-bezier(0.34,1.56,0.64,1)",
        }}
      >
        {/* Иконка */}
        <div style={{
          width: 52, height: 52, borderRadius: "50%",
          background: `rgba(232,67,147,0.12)`,
          border: `2px solid ${PINK}`,
          display: "flex", alignItems: "center", justifyContent: "center",
          margin: "0 auto 20px",
          fontSize: 22,
        }}>🗑️</div>

        <div style={{
          fontSize: 17, fontWeight: 700, color: TEXT,
          marginBottom: 10, lineHeight: 1.4,
        }}>
          {message}
        </div>

        <div style={{ fontSize: 13, color: MUTED, marginBottom: 28 }}>
          Это действие нельзя отменить
        </div>

        <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
          <button
            onClick={onCancel}
            style={{
              background:   "transparent",
              border:       `1px solid ${BORDER}`,
              borderRadius: 10,
              color:        MUTED,
              padding:      "10px 28px",
              cursor:       "pointer",
              fontSize:     14,
              fontWeight:   600,
              transition:   "all .15s",
            }}
            onMouseEnter={e => e.currentTarget.style.borderColor = GOLD}
            onMouseLeave={e => e.currentTarget.style.borderColor = BORDER}
          >
            Отмена
          </button>
          <button
            onClick={onConfirm}
            style={{
              background:   `linear-gradient(135deg, #c0392b, ${PINK})`,
              border:       "none",
              borderRadius: 10,
              color:        "#fff",
              padding:      "10px 28px",
              cursor:       "pointer",
              fontSize:     14,
              fontWeight:   700,
              boxShadow:    "0 4px 18px rgba(232,67,147,0.35)",
              transition:   "all .15s",
            }}
            onMouseEnter={e => e.currentTarget.style.transform = "translateY(-1px)"}
            onMouseLeave={e => e.currentTarget.style.transform = "translateY(0)"}
          >
            Очистить
          </button>
        </div>
      </div>

      <style>{`
        @keyframes fadeIn { from { opacity:0 } to { opacity:1 } }
        @keyframes popIn  { from { transform:scale(0.8); opacity:0 } to { transform:scale(1); opacity:1 } }
      `}</style>
    </div>
  )
}
