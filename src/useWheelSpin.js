import { useCallback, useEffect, useRef } from 'react'
import { chooseIndex, createSpin, spinAngle } from './wheelAnimation.js'

const MAX_TIMEOUT_MS = 2 ** 31 - 1

export default function useWheelSpin() {
  const wheelRef = useRef(null)
  const frameRef = useRef(null)
  const deadlineRef = useRef(null)
  const rotationRef = useRef(0)

  useEffect(
    () => () => {
      cancelAnimationFrame(frameRef.current)
      clearTimeout(deadlineRef.current)
    },
    [],
  )

  const startSpin = useCallback((items, seconds, onFinish) => {
    cancelAnimationFrame(frameRef.current)
    clearTimeout(deadlineRef.current)
    frameRef.current = null
    deadlineRef.current = null

    const index = chooseIndex(items.length)
    const winner = items[index]
    const spin = createSpin(rotationRef.current, items.length, index, seconds)
    const startTime = performance.now()
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const effectiveSeconds = reducedMotion ? Math.min(seconds, 0.35) : seconds
    let finished = false

    function finish() {
      if (finished) return
      finished = true
      cancelAnimationFrame(frameRef.current)
      clearTimeout(deadlineRef.current)
      frameRef.current = null
      deadlineRef.current = null
      rotationRef.current = spin.target
      wheelRef.current?.draw(rotationRef.current)
      onFinish(winner)
    }

    function frame(now) {
      const elapsed = (now - startTime) / 1000
      if (elapsed < effectiveSeconds) {
        wheelRef.current?.draw(spinAngle(spin, elapsed))
        frameRef.current = requestAnimationFrame(frame)
      } else {
        finish()
      }
    }

    function checkDeadline() {
      const remainingSeconds = effectiveSeconds - (performance.now() - startTime) / 1000
      if (remainingSeconds <= 0) {
        finish()
      } else {
        const delay = Math.min(MAX_TIMEOUT_MS, Math.ceil(remainingSeconds * 1000))
        deadlineRef.current = setTimeout(checkDeadline, delay)
      }
    }

    if (!reducedMotion) {
      frameRef.current = requestAnimationFrame(frame)
    }
    checkDeadline()
  }, [])

  return { wheelRef, startSpin }
}
