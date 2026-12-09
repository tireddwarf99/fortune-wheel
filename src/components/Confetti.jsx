import { useRef, useEffect } from "react"
import { COLORS } from "../theme"

const gravity = 360 // px/s^2 (matches 0.1 px/frame^2 at 60 fps)
const maxDeltaSeconds = 0.05

export default function Confetti({ active }) {
  const canvasRef = useRef(null)
  const particles = useRef([])
  const rafRef = useRef(null)

  useEffect(() => {
    if (!active || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const canvas = canvasRef.current
    const ctx = canvas.getContext("2d")
    let width = 0
    let height = 0
    let dpr = 1

    function resize() {
      dpr = window.devicePixelRatio || 1
      width = canvas.offsetWidth
      height = canvas.offsetHeight
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
    }

    resize()
    window.addEventListener("resize", resize)

    particles.current = Array.from({ length: 120 }, () => ({
      x: Math.random() * width,
      y: -10,
      vx: (Math.random() - 0.5) * 240,
      vy: (Math.random() * 4 + 2) * 60,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      size: Math.random() * 8 + 4,
      rot: Math.random() * Math.PI * 2,
      rspeed: (Math.random() - 0.5) * 10 * 60 * Math.PI / 180,
    }))

    let alive = true
    let lastTime = performance.now()

    function draw(now) {
      if (!alive) return
      const dt = Math.min(maxDeltaSeconds, Math.max(0, (now - lastTime) / 1000))
      lastTime = now

      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)

      const list = particles.current
      let write = 0
      for (let i = 0; i < list.length; i++) {
        const p = list[i]
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.vy += gravity * dt
        p.rot += p.rspeed * dt
        if (p.y >= height + 20) continue
        list[write++] = p

        const cos = Math.cos(p.rot) * dpr
        const sin = Math.sin(p.rot) * dpr
        ctx.setTransform(cos, sin, -sin, cos, p.x * dpr, p.y * dpr)
        ctx.fillStyle = p.color
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size)
      }
      list.length = write
      if (write > 0) rafRef.current = requestAnimationFrame(draw)
    }

    rafRef.current = requestAnimationFrame(draw)
    return () => {
      alive = false
      cancelAnimationFrame(rafRef.current)
      window.removeEventListener("resize", resize)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      particles.current = []
    }
  }, [active])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: 100,
        display: active ? "block" : "none",
      }}
    />
  )
}
