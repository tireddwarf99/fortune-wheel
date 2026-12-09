import { forwardRef, memo, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import { COLORS, SURFACE, BORDER, GOLD, MUTED } from '../theme'
import { TWO_PI } from '../wheelAnimation'

const size = 560
const center = size / 2
const radius = center - 8
const minimumLabelWidth = 300
const minimumFontSize = 7
const segmenter = new Intl.Segmenter()
const labelColors = COLORS.map(color => {
  const linear = [1, 3, 5].map(offset => {
    const channel = parseInt(color.slice(offset, offset + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
  return luminance > 0.18 ? '#080A13' : '#fff'
})

function fitLabel(ctx, label, maxWidth) {
  if (ctx.measureText(label).width <= maxWidth) return label
  const graphemes = Array.from(segmenter.segment(label), part => part.index)
  let left = 0
  let right = graphemes.length - 1
  while (left < right) {
    const mid = Math.ceil((left + right) / 2)
    if (ctx.measureText(`${label.slice(0, graphemes[mid])}…`).width <= maxWidth) left = mid
    else right = mid - 1
  }
  return `${label.slice(0, graphemes[left])}…`
}

function circle(ctx, x, y, r, fill, border, width) {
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

function renderWheel(canvas, items, width) {
  const scale = canvas.width / size
  const ctx = canvas.getContext('2d')
  const showLabels = width >= minimumLabelWidth
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, size, size)
  if (!items.length) {
    circle(ctx, center, center, radius, SURFACE, BORDER, 4)
    if (showLabels) {
      ctx.fillStyle = MUTED
      ctx.font = '18px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('Добавьте пункты', center, center)
    }
    return
  }

  const count = items.length
  const slice = TWO_PI / count
  if (count === 1) {
    ctx.beginPath()
    ctx.arc(center, center, radius, 0, TWO_PI)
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
      ctx.moveTo(center, center)
      ctx.arc(center, center, radius, i * slice, (i + 1) * slice)
      ctx.closePath()
      ctx.fillStyle = COLORS[i % COLORS.length]
      ctx.fill()
      if (strokeWidth) ctx.stroke()
    }
  }

  if (showLabels) {
    const textRadius = radius - 10
    const labelWidth = radius * Math.max(0.32, Math.min(0.72, 0.78 - count / 230))
    const innerArc = (textRadius - labelWidth) * slice
    const fontSize = Math.min(20, Math.max(13, 11 * size / width), innerArc * 0.92)
    if (fontSize >= minimumFontSize) {
      ctx.font = `bold ${fontSize}px system-ui, sans-serif`
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      for (let i = 0; i < count; i++) {
        ctx.fillStyle = labelColors[i % labelColors.length]
        const label = fitLabel(ctx, items[i], labelWidth)
        const mid = (i + 0.5) * slice
        const cos = Math.cos(mid)
        const sin = Math.sin(mid)
        ctx.setTransform(scale * cos, scale * sin, -scale * sin, scale * cos,
          scale * (center + textRadius * cos), scale * (center + textRadius * sin))
        ctx.fillText(label, 0, 0)
      }
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
    }
  }

  circle(ctx, center, center, radius, null, GOLD, 5)
  const hub = ctx.createRadialGradient(center - 5, center - 5, 2, center, center, 20)
  hub.addColorStop(0, '#fff')
  hub.addColorStop(1, GOLD)
  circle(ctx, center, center, 20, hub, '#333', 2)
}

const WheelCanvas = memo(forwardRef(function WheelCanvas({ items }, ref) {
  const canvas = useRef(null)
  const rotation = useRef(0)
  const itemsRef = useRef(items)
  const renderedWidthRef = useRef(0)
  itemsRef.current = items

  function draw(angle) {
    rotation.current = angle
    const target = canvas.current
    if (!target) return
    target.style.transform = `rotate(${angle}rad)`
  }

  useImperativeHandle(ref, () => ({ draw }), [])

  useLayoutEffect(() => {
    const target = canvas.current
    let resolution

    function resize() {
      const width = target.getBoundingClientRect().width
      const pixels = Math.round(width * window.devicePixelRatio)
      if (!pixels || target.width === pixels && renderedWidthRef.current === width) return
      renderedWidthRef.current = width
      target.width = target.height = pixels
      renderWheel(target, itemsRef.current, width)
      draw(rotation.current)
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

  useLayoutEffect(() => {
    const target = canvas.current
    const width = renderedWidthRef.current
    if (!target || !target.width || !width) return
    renderWheel(target, items, width)
  }, [items])

  return (
    <div className="wheel-display">
      <canvas ref={canvas} aria-hidden="true" />
      <span className="wheel-pointer" aria-hidden="true" />
    </div>
  )
}))

export default WheelCanvas
