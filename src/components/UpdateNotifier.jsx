import { useState, useEffect, useRef } from "react"
import { SURFACE, BORDER, GOLD, PURPLE, PINK, TEXT, MUTED } from "../theme"

// ─── Стили кнопки ────────────────────────────────────────────────────────────
const BTN_BASE = {
  border: "none",
  borderRadius: 8,
  fontWeight: 700,
  cursor: "pointer",
  fontSize: 12,
  transition: "all 0.2s",
}

export default function UpdateNotifier() {
  const [version, setVersion] = useState("v?")
  // idle | checking | available | downloading | downloaded | not-available | error | dev
  const [status, setStatus] = useState({ state: "idle" })
  const [expanded, setExpanded] = useState(false)
  const isElectron = typeof window !== "undefined" && !!window.electronUpdater
  const hideTimerRef = useRef(null)

  // Авто-скрытие текста "свежая версия" через 3 секунды
  useEffect(() => {
    if (status.state === "not-available") {
      hideTimerRef.current = setTimeout(() => {
        setStatus({ state: "idle" })
        setExpanded(false)
      }, 3000)
    }
    return () => clearTimeout(hideTimerRef.current)
  }, [status.state])

  useEffect(() => {
    if (!isElectron) return
    window.electronUpdater.getVersion().then(v => {
      if (v) setVersion(`v${v}`)
    })
    const unsubscribe = window.electronUpdater.onStatus(data => {
      setStatus(data)
    })
    return () => unsubscribe()
  }, [isElectron])

  const handleCheck = async () => {
    if (!isElectron) {
      alert("Автообновление доступно только в собранной версии Electron-приложения.")
      return
    }
    setStatus({ state: "checking" })
    const res = await window.electronUpdater.check()
    if (res?.status === "dev") setStatus({ state: "dev", message: res.message })
    else if (res?.status === "error") setStatus({ state: "error", message: res.message })
  }

  const handleDownload = async () => {
    setStatus(prev => ({ ...prev, state: "downloading", percent: 0 }))
    await window.electronUpdater.download()
  }

  const handleQuitAndInstall = () => {
    if (isElectron) window.electronUpdater.quitAndInstall()
  }

  // Есть ли «активное» событие, требующее внимания
  const isActive = ["available", "downloading", "downloaded", "error"].includes(status.state)

  // ── Индикатор на маленькой кнопке ──────────────────────────────────────────
  const dotColor = status.state === "downloaded"
    ? "#2ecc71"
    : status.state === "available"
      ? PINK
      : status.state === "error"
        ? PINK
        : status.state === "downloading"
          ? GOLD
          : "transparent"

  const showDot = dotColor !== "transparent"

  // ── Основной рендер ─────────────────────────────────────────────────────────
  return (
    <div
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => {
        // Не сворачиваем, если идёт скачивание или требуется действие
        if (!["downloading", "available", "downloaded"].includes(status.state)) {
          setExpanded(false)
        }
      }}
      style={{
        position: "fixed",
        bottom: 16,
        right: 16,
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-end",
      }}
    >
      {/* ── Развёрнутая панель ─────────────────────────────────────────────── */}
      <div
        style={{
          overflow: "hidden",
          maxWidth: expanded ? 400 : 0,
          opacity: expanded ? 1 : 0,
          transition: "max-width 0.35s cubic-bezier(.4,0,.2,1), opacity 0.25s ease",
          pointerEvents: expanded ? "auto" : "none",
          marginRight: expanded ? 8 : 0,
          display: "flex",
          alignItems: "center",
          gap: 10,
          background: SURFACE,
          border: `1px solid ${BORDER}`,
          borderRadius: 12,
          padding: expanded ? "8px 14px" : "8px 0",
          boxShadow: "0 8px 28px rgba(0,0,0,0.55)",
          backdropFilter: "blur(10px)",
          whiteSpace: "nowrap",
          fontSize: 13,
          color: TEXT,
        }}
      >
        {/* Версия */}
        <span style={{ color: GOLD, fontWeight: 700 }}>{version}</span>

        {/* Состояния */}
        {status.state === "idle" && (
          <span style={{ color: MUTED }}>Проверить обновления</span>
        )}
        {status.state === "checking" && (
          <span style={{ color: MUTED }}>Проверка…</span>
        )}
        {status.state === "not-available" && (
          <span style={{ color: MUTED }}>✓ У вас свежая версия</span>
        )}
        {status.state === "dev" && (
          <span style={{ color: MUTED }} title={status.message}>Dev-режим</span>
        )}
        {status.state === "error" && (
          <span style={{ color: PINK, maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis" }}
            title={status.message}>
            ⚠ {status.message || "Ошибка проверки"}
          </span>
        )}
        {status.state === "downloading" && (
          <span style={{ color: GOLD }}>Загрузка: {status.percent ?? 0}%</span>
        )}

        {/* Найдено обновление — предлагаем выбор */}
        {status.state === "available" && (
          <>
            <span style={{ color: PINK, fontWeight: 600 }}>
              🎉 Версия {status.version}
            </span>
            <button
              onClick={handleDownload}
              style={{
                ...BTN_BASE,
                background: `linear-gradient(135deg, ${PURPLE}, #9b59b6)`,
                color: "#fff",
                padding: "4px 12px",
              }}
              onMouseEnter={e => e.currentTarget.style.opacity = "0.85"}
              onMouseLeave={e => e.currentTarget.style.opacity = "1"}
            >
              Обновить
            </button>
            <button
              onClick={() => { setStatus({ state: "idle" }); setExpanded(false) }}
              style={{
                ...BTN_BASE,
                background: "transparent",
                border: `1px solid ${BORDER}`,
                color: MUTED,
                padding: "4px 10px",
              }}
              onMouseEnter={e => e.currentTarget.style.color = TEXT}
              onMouseLeave={e => e.currentTarget.style.color = MUTED}
            >
              Позже
            </button>
          </>
        )}

        {/* Обновление скачано — предлагаем установить */}
        {status.state === "downloaded" && (
          <>
            <span style={{
              background: "#2ecc71", color: "#fff",
              borderRadius: 4, padding: "2px 6px", fontSize: 10, fontWeight: 800,
            }}>ГОТОВО</span>
            <button
              onClick={handleQuitAndInstall}
              style={{
                ...BTN_BASE,
                background: "linear-gradient(135deg, #2ecc71, #27ae60)",
                color: "#fff",
                padding: "4px 12px",
              }}
              onMouseEnter={e => e.currentTarget.style.opacity = "0.85"}
              onMouseLeave={e => e.currentTarget.style.opacity = "1"}
            >
              Установить и перезапустить 🚀
            </button>
            <button
              onClick={() => setExpanded(false)}
              style={{
                ...BTN_BASE,
                background: "transparent",
                border: `1px solid ${BORDER}`,
                color: MUTED,
                padding: "4px 10px",
              }}
            >
              Позже
            </button>
          </>
        )}

        {/* Кнопка «Проверить» — только когда нет активного события */}
        {["idle", "not-available", "error", "dev"].includes(status.state) && (
          <button
            onClick={handleCheck}
            disabled={status.state === "checking"}
            style={{
              ...BTN_BASE,
              background: "transparent",
              border: `1px solid ${PURPLE}`,
              color: PURPLE,
              padding: "4px 10px",
              opacity: status.state === "checking" ? 0.5 : 1,
              cursor: status.state === "checking" ? "wait" : "pointer",
            }}
            onMouseEnter={e => { if (status.state !== "checking") e.currentTarget.style.background = "rgba(108,63,197,0.15)" }}
            onMouseLeave={e => e.currentTarget.style.background = "transparent"}
          >
            {status.state === "checking" ? "Проверка…" : "Проверить"}
          </button>
        )}
      </div>

      {/* ── Компактная кнопка-иконка ────────────────────────────────────────── */}
      <button
        onClick={() => {
          if (!expanded) {
            setExpanded(true)
          } else if (["idle", "not-available", "dev"].includes(status.state)) {
            handleCheck()
          }
        }}
        title={`${version} — проверить обновления`}
        style={{
          width: 36,
          height: 36,
          borderRadius: "50%",
          background: SURFACE,
          border: `1px solid ${isActive ? dotColor : BORDER}`,
          boxShadow: isActive
            ? `0 0 10px ${dotColor}55, 0 4px 14px rgba(0,0,0,0.45)`
            : "0 4px 14px rgba(0,0,0,0.45)",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          flexShrink: 0,
          transition: "border-color 0.3s, box-shadow 0.3s",
        }}
        onMouseEnter={e => e.currentTarget.style.borderColor = PURPLE}
        onMouseLeave={e => e.currentTarget.style.borderColor = isActive ? dotColor : BORDER}
      >
        {/* Иконка — стрелка обновления */}
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none"
          stroke={isActive ? dotColor : MUTED}
          strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="23 4 23 10 17 10" />
          <polyline points="1 20 1 14 7 14" />
          <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
        </svg>

        {/* Цветная точка-индикатор */}
        {showDot && (
          <span style={{
            position: "absolute",
            top: 3,
            right: 3,
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: dotColor,
            boxShadow: `0 0 6px ${dotColor}`,
            border: "1.5px solid #1a1a2e",
          }} />
        )}
      </button>
    </div>
  )
}
