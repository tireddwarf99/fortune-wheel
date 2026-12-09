import { useEffect, useRef } from 'react'
import { COLORS } from '../theme.js'

const GRAVITY = 360 // px/s^2 (matches 0.1 px/frame^2 at 60 fps)
const MAX_DELTA_SECONDS = 0.05
const PARTICLE_COUNT = 120

export default function Confetti() {
  const canvasRef = useRef(null)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!ctx) return undefined
    let width = 0
    let height = 0
    let dpr = 1
    let rafId = null

    function resize() {
      dpr = window.devicePixelRatio || 1
      width = canvas.offsetWidth
      height = canvas.offsetHeight
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
    }

    resize()
    window.addEventListener('resize', resize)

    const particles = Array.from({ length: PARTICLE_COUNT }, () => ({
      x: Math.random() * width,
      y: -10,
      vx: (Math.random() - 0.5) * 240,
      vy: (Math.random() * 4 + 2) * 60,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      size: Math.random() * 8 + 4,
      rot: Math.random() * Math.PI * 2,
      rspeed: ((Math.random() - 0.5) * 10 * 60 * Math.PI) / 180,
    }))

    let alive = true
    let lastTime = performance.now()

    function draw(now) {
      if (!alive) return
      const dt = Math.min(MAX_DELTA_SECONDS, Math.max(0, (now - lastTime) / 1000))
      lastTime = now

      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)

      let write = 0
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i]
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.vy += GRAVITY * dt
        p.rot += p.rspeed * dt
        if (p.y >= height + 20) continue
        particles[write++] = p

        const cos = Math.cos(p.rot) * dpr
        const sin = Math.sin(p.rot) * dpr
        ctx.setTransform(cos, sin, -sin, cos, p.x * dpr, p.y * dpr)
        ctx.fillStyle = p.color
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size)
      }
      particles.length = write
      if (write > 0) {
        rafId = requestAnimationFrame(draw)
      } else {
        rafId = null
      }
    }

    rafId = requestAnimationFrame(draw)
    return () => {
      alive = false
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
    }
  }, [])

  return <canvas ref={canvasRef} className="confetti-canvas" aria-hidden="true" />
}
