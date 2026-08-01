import { useRef, useEffect, useImperativeHandle, forwardRef, useMemo } from "react"
import { COLORS, SURFACE, BORDER, GOLD, MUTED } from "../theme"

const SIZE        = 560
const TWO_PI      = Math.PI * 2

// ─── Вычисление размера шрифта ─────────────────────────────────────────────
function calcFontSize(count) {
  if (count <= 0) return 15
  // Масштабированная формула под SIZE=560 (радиус ~272)
  return Math.max(6, Math.min(17, Math.round(200 / count + 6)))
}

// ─── Обрезка текста по ширине ──────────────────────────────────────────────
function buildLabels(ctx, items, maxW, fs) {
  ctx.font = `bold ${fs}px Inter, sans-serif`
  return items.map(item => {
    let label = item
    while (ctx.measureText(label).width > maxW && label.length > 3)
      label = label.slice(0, -4) + "…"
    return label
  })
}

// ─── Построить OffscreenCanvas со статичным колесом (без поворота) ─────────
// Возвращает { oc, radius, cx, cy } — bitmap готов к drawImage+rotate
function buildOffscreenWheel(items, dpr) {
  const px  = Math.round(SIZE * dpr)   // физические пиксели
  const oc  = new OffscreenCanvas(px, px)
  const ctx = oc.getContext("2d")
  ctx.scale(dpr, dpr)

  const cx = SIZE / 2
  const cy = SIZE / 2
  const r  = SIZE / 2 - 8

  if (items.length === 0) {
    // Пустое колесо
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, TWO_PI)
    ctx.fillStyle = SURFACE
    ctx.fill()
    ctx.strokeStyle = BORDER
    ctx.lineWidth   = 4
    ctx.stroke()

    ctx.fillStyle    = MUTED
    ctx.font         = "18px Inter, sans-serif"
    ctx.textAlign    = "center"
    ctx.textBaseline = "middle"
    ctx.fillText("Добавьте пункты", cx, cy)
    return { oc, radius: r, cx, cy }
  }

  const n     = items.length
  const slice = TWO_PI / n
  const fs    = calcFontSize(n)
  const maxW  = r * 0.72

  // Строим метки на отдельном tmp-контексте (не засоряем oc состояние)
  const tmp = new OffscreenCanvas(4, 4)
  const tc  = tmp.getContext("2d")
  const labels = buildLabels(tc, items, maxW, fs)

  // ── 1. Сектора ──────────────────────────────────────────────────────────────────────────
  // При очень большом числе секторов граница почти не видна — рисуем тонко
  const strokeW = n > 80 ? 0 : n > 40 ? 0.4 : n > 20 ? 0.8 : 1.5

  for (let i = 0; i < n; i++) {
    const start = i * slice
    const end   = start + slice

    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, r, start, end)
    ctx.closePath()
    ctx.fillStyle = COLORS[i % COLORS.length]
    ctx.fill()

    if (strokeW > 0) {
      ctx.strokeStyle = "rgba(0,0,0,0.22)"
      ctx.lineWidth   = strokeW
      ctx.stroke()
    }
  }

  // ── 2. Метки ──────────────────────────────────────────────────────────────
  // Рисуем все метки через setTransform — без save/restore на каждую итерацию
  ctx.shadowColor  = "rgba(0,0,0,0.6)"
  ctx.shadowBlur   = n > 60 ? 2 : 3
  ctx.fillStyle    = "#fff"
  ctx.font         = `bold ${fs}px Inter, sans-serif`
  ctx.textAlign    = "right"
  ctx.textBaseline = "middle"

  // Радиус до конца текста: не выходим за пределы сектора
  const textR = r - 10

  for (let i = 0; i < n; i++) {
    const mid  = i * slice + slice / 2
    const cos  = Math.cos(mid)
    const sin  = Math.sin(mid)
    // Прямое задание матрицы без save/restore
    ctx.setTransform(dpr * cos, dpr * sin, -dpr * sin, dpr * cos, dpr * (cx + textR * cos), dpr * (cy + textR * sin))
    ctx.fillText(labels[i], 0, 0)
  }

  // Сброс трансформации
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.shadowBlur = 0

  // ── 3. Обод ───────────────────────────────────────────────────────────────
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, TWO_PI)
  ctx.strokeStyle = GOLD
  ctx.lineWidth   = 5
  ctx.stroke()

  // ── 4. Центральная втулка ─────────────────────────────────────────────────
  ctx.beginPath()
  ctx.arc(cx, cy, 20, 0, TWO_PI)
  const hub = ctx.createRadialGradient(cx - 5, cy - 5, 2, cx, cy, 20)
  hub.addColorStop(0, "#fff")
  hub.addColorStop(1, GOLD)
  ctx.fillStyle   = hub
  ctx.fill()
  ctx.strokeStyle = "#333"
  ctx.lineWidth   = 2
  ctx.stroke()

  return { oc, radius: r, cx, cy }
}

// ─── Рисует колесо с заданным углом поворота ───────────────────────────────
// Экспортируется в Mode1/Mode2 для анимации.
// offscreenRef — { oc, radius, cx, cy } | null
export function drawWheel(canvas, items, rotation, _labelCache, offscreenRef) {
  if (!canvas) return
  const dpr = window.devicePixelRatio || 1
  const ctx = canvas.getContext("2d")

  // Если есть offscreen bitmap — просто вращаем его (O(1))
  if (offscreenRef && offscreenRef.oc) {
    const { oc, cx, cy } = offscreenRef
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    // Переходим в физические пиксели
    ctx.save()
    ctx.scale(dpr, dpr)
    ctx.translate(cx, cy)
    ctx.rotate(rotation)
    ctx.translate(-cx, -cy)
    ctx.drawImage(oc, 0, 0, SIZE, SIZE)
    ctx.restore()
    return
  }

  // Fallback: рисуем «по-старому» (без offscreen), масштабируя под dpr
  const cx = SIZE / 2
  const cy = SIZE / 2
  const r  = SIZE / 2 - 8

  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.save()
  ctx.scale(dpr, dpr)

  if (items.length === 0) {
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, TWO_PI)
    ctx.fillStyle = SURFACE
    ctx.fill()
    ctx.strokeStyle = BORDER
    ctx.lineWidth   = 4
    ctx.stroke()
    ctx.fillStyle    = MUTED
    ctx.font         = "18px Inter, sans-serif"
    ctx.textAlign    = "center"
    ctx.textBaseline = "middle"
    ctx.fillText("Добавьте пункты", cx, cy)
    ctx.restore()
    return
  }

  const n     = items.length
  const slice = TWO_PI / n
  const fs    = calcFontSize(n)
  const maxW  = r * 0.72
  const tmp   = document.createElement("canvas")
  const tc    = tmp.getContext("2d")
  const labels = buildLabels(tc, items, maxW, fs)
  const strokeW = n > 80 ? 0 : n > 40 ? 0.5 : n > 20 ? 1 : 1.5

  for (let i = 0; i < n; i++) {
    const start = rotation + i * slice
    const end   = start + slice
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, r, start, end)
    ctx.closePath()
    ctx.fillStyle = COLORS[i % COLORS.length]
    ctx.fill()
    if (strokeW > 0) {
      ctx.strokeStyle = "rgba(0,0,0,0.22)"
      ctx.lineWidth   = strokeW
      ctx.stroke()
    }
  }

  ctx.shadowColor  = "rgba(0,0,0,0.6)"
  ctx.shadowBlur   = 3
  ctx.fillStyle    = "#fff"
  ctx.font         = `bold ${fs}px Inter, sans-serif`
  ctx.textAlign    = "right"
  ctx.textBaseline = "middle"
  const textR = r - 10
  for (let i = 0; i < n; i++) {
    const mid = rotation + i * slice + slice / 2
    const cos = Math.cos(mid)
    const sin = Math.sin(mid)
    ctx.setTransform(dpr * cos, dpr * sin, -dpr * sin, dpr * cos, dpr * (cx + textR * cos), dpr * (cy + textR * sin))
    ctx.fillText(labels[i], 0, 0)
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.shadowBlur = 0

  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, TWO_PI)
  ctx.strokeStyle = GOLD
  ctx.lineWidth   = 5
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(cx, cy, 20, 0, TWO_PI)
  const hub = ctx.createRadialGradient(cx - 5, cy - 5, 2, cx, cy, 20)
  hub.addColorStop(0, "#fff")
  hub.addColorStop(1, GOLD)
  ctx.fillStyle   = hub
  ctx.fill()
  ctx.strokeStyle = "#333"
  ctx.lineWidth   = 2
  ctx.stroke()

  ctx.restore()
}

// ─── Хук: создаём offscreen wheel при смене items ──────────────────────────
export function useOffscreenWheel(items) {
  return useMemo(() => {
    if (typeof OffscreenCanvas === "undefined") return null
    const dpr = window.devicePixelRatio || 1
    return buildOffscreenWheel(items, dpr)
  }, [items]) // eslint-disable-line react-hooks/exhaustive-deps
}

// ─── Настройка canvas под devicePixelRatio ─────────────────────────────────
export function setupHiDPICanvas(canvas) {
  const dpr = window.devicePixelRatio || 1
  canvas.width  = Math.round(SIZE * dpr)
  canvas.height = Math.round(SIZE * dpr)
  canvas.style.width  = SIZE + "px"
  canvas.style.height = SIZE + "px"
}

// ─── Компонент WheelCanvas ─────────────────────────────────────────────────
const WheelCanvas = forwardRef(function WheelCanvas({ items, rotation }, ref) {
  const canvasRef    = useRef(null)
  const offscreen    = useOffscreenWheel(items)

  // Пробрасываем ref наружу чтобы Mode мог рисовать напрямую
  useImperativeHandle(ref, () => canvasRef.current)

  // Настройка HiDPI один раз при монтировании
  useEffect(() => {
    if (canvasRef.current) setupHiDPICanvas(canvasRef.current)
  }, [])

  // Перенастройка при изменении dpr (например, перетащили окно на другой экран)
  useEffect(() => {
    const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
    const handler = () => {
      if (canvasRef.current) {
        setupHiDPICanvas(canvasRef.current)
        drawWheel(canvasRef.current, items, rotation, null, offscreen)
      }
    }
    mq.addEventListener("change", handler)
    return () => mq.removeEventListener("change", handler)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Рисуем при смене items / rotation / offscreen
  useEffect(() => {
    drawWheel(canvasRef.current, items, rotation, null, offscreen)
  }, [items, rotation, offscreen])

  return (
    <canvas
      ref={canvasRef}
      style={{ display: "block", maxWidth: "100%", imageRendering: "pixelated" }}
    />
  )
})

export default WheelCanvas
