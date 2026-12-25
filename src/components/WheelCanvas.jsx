import { forwardRef, memo, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import useI18n from '../useI18n.js'
import { BORDER, COLORS, GOLD, MUTED, SURFACE } from '../theme.js'
import { TWO_PI } from '../wheelAnimation.js'

const CANVAS_SIZE = 560
const CENTER = CANVAS_SIZE / 2
const RADIUS = CENTER - 8
const MINIMUM_LABEL_WIDTH = 300
const MINIMUM_FONT_SIZE = 7
const SEGMENTER = new Intl.Segmenter()

const LABEL_COLORS = COLORS.map((color) => {
  const linear = [1, 3, 5].map((offset) => {
    const channel = parseInt(color.slice(offset, offset + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
  return luminance > 0.18 ? '#080A13' : '#fff'
})

function fitLabel(ctx, label, maxWidth) {
  if (ctx.measureText(label).width <= maxWidth) return label
  const graphemes = Array.from(SEGMENTER.segment(label), (part) => part.index)
  let left = 0
  let right = graphemes.length - 1
  while (left < right) {
    const mid = Math.ceil((left + right) / 2)
    if (ctx.measureText(`${label.slice(0, graphemes[mid])}…`).width <= maxWidth) {
      left = mid
    } else {
      right = mid - 1
    }
  }
  return `${label.slice(0, graphemes[left])}…`
}

function drawCircle(ctx, x, y, r, fill, border, width) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TWO_PI)
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  ctx.strokeStyle = border
  ctx.lineWidth = width
  ctx.stroke()
}

function renderWheel(canvas, items, width, emptyLabel) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const scale = canvas.width / CANVAS_SIZE
  const showLabels = width >= MINIMUM_LABEL_WIDTH
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE)

  if (!items.length) {
    drawCircle(ctx, CENTER, CENTER, RADIUS, SURFACE, BORDER, 4)
    if (showLabels) {
      ctx.fillStyle = MUTED
      ctx.font = '18px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(emptyLabel, CENTER, CENTER)
    }
    return
  }

  const count = items.length
  const slice = TWO_PI / count
  if (count === 1) {
    ctx.beginPath()
    ctx.arc(CENTER, CENTER, RADIUS, 0, TWO_PI)
    ctx.fillStyle = COLORS[0]
    ctx.fill()
  } else {
    const strokeWidth = count > 80 ? 0 : count > 40 ? 0.4 : count > 20 ? 0.8 : 1.5
    if (strokeWidth) {
      ctx.strokeStyle = 'rgba(0,0,0,0.22)'
      ctx.lineWidth = strokeWidth
    }
    for (let i = 0; i < count; i++) {
      ctx.beginPath()
      ctx.moveTo(CENTER, CENTER)
      ctx.arc(CENTER, CENTER, RADIUS, i * slice, (i + 1) * slice)
      ctx.closePath()
      ctx.fillStyle = COLORS[i % COLORS.length]
      ctx.fill()
      if (strokeWidth) ctx.stroke()
    }
  }

  if (showLabels) {
    const textRadius = RADIUS - 10
    const labelWidth = RADIUS * Math.max(0.32, Math.min(0.72, 0.78 - count / 230))
    const innerArc = (textRadius - labelWidth) * slice
    const fontSize = Math.min(20, Math.max(13, (11 * CANVAS_SIZE) / width), innerArc * 0.92)
    if (fontSize >= MINIMUM_FONT_SIZE) {
      ctx.font = `bold ${fontSize}px system-ui, sans-serif`
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      for (let i = 0; i < count; i++) {
        ctx.fillStyle = LABEL_COLORS[i % LABEL_COLORS.length]
        const label = fitLabel(ctx, items[i], labelWidth)
        const mid = (i + 0.5) * slice
        const cos = Math.cos(mid)
        const sin = Math.sin(mid)
        ctx.setTransform(
          scale * cos,
          scale * sin,
          -scale * sin,
          scale * cos,
          scale * (CENTER + textRadius * cos),
          scale * (CENTER + textRadius * sin),
        )
        ctx.fillText(label, 0, 0)
      }
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
    }
  }

  drawCircle(ctx, CENTER, CENTER, RADIUS, null, GOLD, 5)
  const hub = ctx.createRadialGradient(CENTER - 5, CENTER - 5, 2, CENTER, CENTER, 20)
  hub.addColorStop(0, '#fff')
  hub.addColorStop(1, GOLD)
  drawCircle(ctx, CENTER, CENTER, 20, hub, '#333', 2)
}

const WheelCanvas = memo(
  forwardRef(function WheelCanvas({ items }, ref) {
    const { t } = useI18n()
    const emptyLabel = t('wheelEmpty')
    const canvasRef = useRef(null)
    const rotationRef = useRef(0)
    const itemsRef = useRef(items)
    const emptyLabelRef = useRef(emptyLabel)
    const renderedWidthRef = useRef(0)

    function draw(angle) {
      rotationRef.current = angle
      const target = canvasRef.current
      if (!target) return
      target.style.transform = `rotate(${angle}rad)`
    }

    useImperativeHandle(ref, () => ({ draw }), [])

    useLayoutEffect(() => {
      itemsRef.current = items
      emptyLabelRef.current = emptyLabel
      const target = canvasRef.current
      const width = renderedWidthRef.current
      if (!target || !target.width || !width) return
      renderWheel(target, items, width, emptyLabel)
    }, [items, emptyLabel])

    useLayoutEffect(() => {
      const target = canvasRef.current
      let resolution

      function resize() {
        const width = target.clientWidth
        const pixels = Math.round(width * window.devicePixelRatio)
        if (!pixels || (target.width === pixels && renderedWidthRef.current === width)) return
        renderedWidthRef.current = width
        target.width = pixels
        target.height = pixels
        renderWheel(target, itemsRef.current, width, emptyLabelRef.current)
        draw(rotationRef.current)
      }

      function watchResolution() {
        resolution?.removeEventListener('change', watchResolution)
        resolution = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
        resolution.addEventListener('change', watchResolution)
        resize()
      }

      const observer = new ResizeObserver(resize)
      observer.observe(target)
      watchResolution()
      return () => {
        observer.disconnect()
        resolution?.removeEventListener('change', watchResolution)
        renderedWidthRef.current = 0
      }
    }, [])

    return (
      <div className="wheel-display">
        <canvas ref={canvasRef} aria-hidden="true" />
        <span className="wheel-pointer" aria-hidden="true" />
      </div>
    )
  }),
)

export default WheelCanvas
