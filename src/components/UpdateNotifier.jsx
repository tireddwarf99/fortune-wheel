import { useState, useEffect } from "react"
import { SURFACE, BORDER, GOLD, PURPLE, PINK, TEXT, MUTED } from "../theme"

export default function UpdateNotifier() {
  const [version, setVersion] = useState("v1.3.0")
  const [status, setStatus] = useState({ state: "idle" }) // idle, checking, available, downloading, downloaded, not-available, error, dev
  const isElectron = typeof window !== "undefined" && !!window.electronUpdater

  useEffect(() => {
    if (!isElectron) return

    // Получаем текущую версию
    window.electronUpdater.getVersion().then(v => {
      if (v) setVersion(`v${v}`)
    })

    // Подписываемся на события обновлений
    const unsubscribe = window.electronUpdater.onStatus(data => {
      setStatus(data)
    })

    return () => unsubscribe()
  }, [isElectron])

  const handleCheck = async () => {
    if (!isElectron) {
      alert("Автообновление доступно только в выстроенной версии Electron приложения.")
      return
    }
    setStatus({ state: "checking" })
    const res = await window.electronUpdater.check()
    if (res?.status === "dev") {
      setStatus({ state: "dev", message: res.message })
    } else if (res?.status === "error") {
      setStatus({ state: "error", message: res.message })
    }
  }

  const handleQuitAndInstall = () => {
    if (isElectron) {
      window.electronUpdater.quitAndInstall()
    }
  }

  return (
    <div style={{
      position: "fixed",
      bottom: 16,
      right: 16,
      zIndex: 1000,
      background: SURFACE,
      border: `1px solid ${BORDER}`,
      borderRadius: 12,
      padding: "10px 16px",
      display: "flex",
      alignItems: "center",
      gap: 12,
      boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
      fontSize: 13,
      color: TEXT,
      backdropFilter: "blur(8px)",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ color: GOLD, fontWeight: 700 }}>{version}</span>
        {status.state === "downloaded" && (
          <span style={{
            background: "#2ecc71",
            color: "#fff",
            borderRadius: 4,
            padding: "2px 6px",
            fontSize: 10,
            fontWeight: 800,
          }}>
            ОБНОВЛЕНИЕ ГОТОВО
          </span>
        )}
      </div>

      {status.state === "checking" && (
        <span style={{ color: MUTED }}>Проверка обновлений…</span>
      )}

      {status.state === "downloading" && (
        <span style={{ color: GOLD }}>
          Загрузка: {status.percent || 0}%
        </span>
      )}

      {status.state === "available" && (
        <span style={{ color: PINK }}>
          Найдена новая версия {status.version}! Загрузка…
        </span>
      )}

      {status.state === "not-available" && (
        <span style={{ color: MUTED }}>У вас свежая версия</span>
      )}

      {status.state === "dev" && (
        <span style={{ color: MUTED }} title={status.message}>
          (Dev режим)
        </span>
      )}

      {status.state === "error" && (
        <span style={{ color: PINK, maxWidth: 220, wordBreak: "break-word", fontSize: 12 }}>
          ⚠ {status.message || "Ошибка проверки"}
        </span>
      )}

      {status.state === "downloaded" ? (
        <button
          onClick={handleQuitAndInstall}
          style={{
            background: `linear-gradient(135deg, #2ecc71, #27ae60)`,
            border: "none",
            borderRadius: 8,
            color: "#fff",
            fontWeight: 700,
            padding: "5px 12px",
            cursor: "pointer",
            fontSize: 12,
          }}
        >
          Обновить и перезапустить 🚀
        </button>
      ) : (
        <button
          onClick={handleCheck}
          disabled={status.state === "checking" || status.state === "downloading"}
          style={{
            background: "transparent",
            border: `1px solid ${PURPLE}`,
            borderRadius: 8,
            color: PURPLE,
            padding: "4px 10px",
            cursor: status.state === "checking" ? "wait" : "pointer",
            fontSize: 12,
            transition: "all 0.2s",
            opacity: status.state === "checking" ? 0.6 : 1,
          }}
          onMouseEnter={e => e.currentTarget.style.background = "rgba(108,63,197,0.15)"}
          onMouseLeave={e => e.currentTarget.style.background = "transparent"}
        >
          {status.state === "checking" ? "Проверка…" : "Проверить обновления"}
        </button>
      )}
    </div>
  )
}
