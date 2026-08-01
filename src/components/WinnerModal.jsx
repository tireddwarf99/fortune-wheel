import { useEffect } from "react"
import { GOLD, PINK, MUTED, SURFACE } from "../theme"

export default function WinnerModal({
  winner,
  onClose,
  onRemove,
  mode,
  emoji,
  label,
  countdown = null,
  dismissable = true,
}) {
  useEffect(() => {
    if (!dismissable) return
    function onKey(e) { if (e.key === "Escape") onClose() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose, dismissable])

  if (!winner) return null

  const displayEmoji = emoji ?? "🎉"
  const displayLabel = label ?? (mode === 2 ? "Последний выживший" : "Победитель")

  function handleBackdropClick() {
    if (dismissable) onClose()
  }

  return (
    <div
      onClick={handleBackdropClick}
      style={{
        position:       "fixed",
        inset:          0,
        background:     "rgba(0,0,0,0.72)",
        zIndex:         200,
        display:        "flex",
        alignItems:     "center",
        justifyContent: "center",
        backdropFilter: "blur(3px)",
        animation:      "fadeIn 0.2s ease",
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background:    SURFACE,
          border:        `2px solid ${GOLD}`,
          borderRadius:  24,
          padding:       "48px 56px",
          textAlign:     "center",
          maxWidth:      420,
          width:         "90%",
          boxShadow:     `0 0 60px rgba(245,197,66,0.25), 0 24px 80px rgba(0,0,0,0.6)`,
          animation:     "popIn 0.25s cubic-bezier(0.34,1.56,0.64,1)",
          position:      "relative",
        }}
      >
        {dismissable && (
          <button
            onClick={onClose}
            style={{
              position:   "absolute",
              top:        14,
              right:      18,
              background: "transparent",
              border:     "none",
              color:      MUTED,
              fontSize:   22,
              cursor:     "pointer",
              lineHeight: 1,
            }}
          >✕</button>
        )}

        <div style={{ fontSize: 52, marginBottom: 12 }}>{displayEmoji}</div>

        <div style={{ fontSize: 13, color: MUTED, letterSpacing: 2, textTransform: "uppercase", marginBottom: 10 }}>
          {displayLabel}
        </div>

        <div style={{
          fontSize:     28,
          fontWeight:   900,
          color:        GOLD,
          marginBottom: countdown !== null ? 16 : 28,
          wordBreak:    "break-word",
          lineHeight:   1.2,
        }}>
          {winner}
        </div>

        {countdown !== null && (
          <div style={{ marginBottom: 28, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
            <div style={{
              width: 34, height: 34, borderRadius: "50%",
              border: `3px solid ${PINK}`,
              display: "flex", alignItems: "center", justifyContent: "center",
              color: PINK, fontWeight: 700, fontSize: 17,
              animation: "pulse 1s infinite",
            }}>{countdown}</div>
            <span style={{ color: MUTED, fontSize: 13 }}>до удаления</span>
          </div>
        )}

        {dismissable && (
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <button
              onClick={onClose}
              style={{
                background:   "transparent",
                border:       `1px solid ${MUTED}`,
                borderRadius: 10,
                color:        MUTED,
                padding:      "10px 24px",
                cursor:       "pointer",
                fontSize:     14,
              }}
            >
              Закрыть
            </button>

            {onRemove && mode !== 2 && (
              <button
                onClick={() => { onRemove(); onClose() }}
                style={{
                  background:   "transparent",
                  border:       `1px solid ${PINK}`,
                  borderRadius: 10,
                  color:        PINK,
                  padding:      "10px 24px",
                  cursor:       "pointer",
                  fontSize:     14,
                }}
              >
                Удалить из списка
              </button>
            )}
          </div>
        )}
      </div>

      <style>{`
        @keyframes fadeIn { from { opacity:0 } to { opacity:1 } }
        @keyframes popIn  { from { transform:scale(0.7); opacity:0 } to { transform:scale(1); opacity:1 } }
      `}</style>
    </div>
  )
}
