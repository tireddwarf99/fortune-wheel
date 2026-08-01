import { useRef, useEffect } from "react"
import { COLORS } from "../theme"

export default function Confetti({ active }) {
  const canvasRef = useRef(null)
  const particles = useRef([])
  const rafRef    = useRef(null)

  useEffect(() => {
    if (!active) return
    const canvas = canvasRef.current
    const ctx    = canvas.getContext("2d")
    canvas.width  = canvas.offsetWidth
    canvas.height = canvas.offsetHeight

    particles.current = Array.from({ length: 120 }, () => ({
      x:      Math.random() * canvas.width,
      y:      -10,
      vx:     (Math.random() - 0.5) * 4,
      vy:     Math.random() * 4 + 2,
      color:  COLORS[Math.floor(Math.random() * COLORS.length)],
      size:   Math.random() * 8 + 4,
      rot:    Math.random() * 360,
      rspeed: (Math.random() - 0.5) * 10,
    }))

    let alive = true

    function draw() {
      if (!alive) return
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      particles.current.forEach(p => {
        p.x   += p.vx
        p.y   += p.vy
        p.vy  += 0.1
        p.rot += p.rspeed
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot * Math.PI / 180)
        ctx.fillStyle = p.color
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size)
        ctx.restore()
      })
      particles.current = particles.current.filter(p => p.y < canvas.height + 20)
      if (particles.current.length > 0)
        rafRef.current = requestAnimationFrame(draw)
    }

    draw()
    return () => {
      alive = false
      cancelAnimationFrame(rafRef.current)
    }
  }, [active])

  return (
    <canvas
      ref={canvasRef}
      style={{
        position:      "fixed",
        inset:         0,
        width:         "100%",
        height:        "100%",
        pointerEvents: "none",
        zIndex:        100,
        display:       active ? "block" : "none",
      }}
    />
  )
}
