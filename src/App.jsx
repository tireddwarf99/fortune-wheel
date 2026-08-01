import { useState, useEffect } from "react"
import Mode1 from "./components/Mode1"
import Mode2 from "./components/Mode2"
import UpdateNotifier from "./components/UpdateNotifier"
import { BG, SURFACE, BORDER, GOLD, PURPLE, PINK, TEXT, MUTED } from "./theme"
import { initStorage } from "./storage"

export default function App() {
  const [mode,  setMode]  = useState(1)
  // storageReady: флаг того, что initStorage завершился и _cache заполнен.
  // Пока false — показываем заглушку, чтобы компоненты не инициализировались
  // раньше, чем данные загружены из файла.
  const [storageReady, setStorageReady] = useState(false)

  useEffect(() => {
    initStorage().then(result => {
      if (result.migrated) {
        console.log('[App] localStorage → файл: перенесены ключи:', result.keys)
      }
      setStorageReady(true)
    })
  }, [])

  return (
    <div style={{
      minHeight:  "100vh",
      background: BG,
      color:      TEXT,
      fontFamily: "Inter, system-ui, sans-serif",
      padding:    "32px 24px",
    }}>
      <UpdateNotifier />

      <div style={{ textAlign: "center", marginBottom: 36 }}>
        <h1 style={{
          margin:               0,
          fontSize:             "clamp(28px, 5vw, 48px)",
          fontWeight:           900,
          background:           `linear-gradient(135deg, ${GOLD}, ${PINK})`,
          WebkitBackgroundClip: "text",
          WebkitTextFillColor:  "transparent",
          letterSpacing:        -1,
        }}>
          🎡 Колесо Фортуны
        </h1>
        <p style={{ color: MUTED, margin: "8px 0 0", fontSize: 15 }}>
          Оставьте выбор на волю случая
        </p>
      </div>

      <div style={{ display: "flex", justifyContent: "center", gap: 8, marginBottom: 36 }}>
        {[
          { id: 1, label: "Режим 1 — Один выбор" },
          { id: 2, label: "Режим 2 — Выбывание"  },
        ].map(m => (
          <button
            key={m.id}
            onClick={() => setMode(m.id)}
            style={{
              background:   mode === m.id ? `linear-gradient(135deg, ${PURPLE}, ${PINK})` : SURFACE,
              border:       `1px solid ${mode === m.id ? "transparent" : BORDER}`,
              borderRadius: 12,
              color:        mode === m.id ? "#fff" : MUTED,
              fontWeight:   mode === m.id ? 700 : 400,
              fontSize:     14,
              padding:      "10px 22px",
              cursor:       "pointer",
              transition:   "all .2s",
            }}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div style={{
        textAlign: "center",
        color:     MUTED,
        fontSize:  13,
        maxWidth:  540,
        margin:    "0 auto 32px",
      }}>
        {mode === 1
          ? "Колесо один раз крутится и выбирает победителя. Можно удалить выбранный пункт из списка."
          : "Колесо крутится по кругу, удаляя каждый выбранный пункт через заданный таймер — пока все не выбудут."}
      </div>

      <div style={{ maxWidth: 1400, margin: "0 auto" }}>
        {/* Показываем компоненты только после загрузки данных из файла */}
        {storageReady
          ? (mode === 1 ? <Mode1 /> : <Mode2 />)
          : (
            <div style={{ textAlign: "center", color: MUTED, padding: 60, fontSize: 16 }}>
              Загрузка данных…
            </div>
          )
        }
      </div>
    </div>
  )
}
