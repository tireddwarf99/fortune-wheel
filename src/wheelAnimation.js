import { t } from './i18n.js'

export const TWO_PI = Math.PI * 2
const PREFERRED_TURNS_PER_SECOND = 2.2

export function chooseIndex(count, random = globalThis.crypto) {
  const range = 2 ** 32
  if (!Number.isInteger(count) || count < 1 || count > range) {
    throw new RangeError(t('errInvalidItemCount'))
  }
  const limit = range - (range % count)
  const buffer = new Uint32Array(1)
  do {
    random.getRandomValues(buffer)
  } while (buffer[0] >= limit)
  return buffer[0] % count
}

export function normalizeAngle(angle) {
  return ((angle % TWO_PI) + TWO_PI) % TWO_PI
}

export function createSpin(rotation, count, index, seconds, random = Math.random) {
  const start = normalizeAngle(rotation)
  const slice = TWO_PI / count
  const jitter = (random() - 0.5) * slice * 0.9
  const target = normalizeAngle(-(index + 0.5) * slice + jitter)
  const remainingAngle = normalizeAngle(target - start)
  const ramp = Math.min(0.65, seconds * 0.28)
  const brake = Math.min(2.2, seconds * 0.52)
  // The acceleration and braking phases each average half of cruising speed.
  const fullSpeedSeconds = seconds - (ramp + brake) / 2
  const turns = Math.max(
    1,
    Math.round(PREFERRED_TURNS_PER_SECOND * fullSpeedSeconds - remainingAngle / TWO_PI),
  )
  const distance = turns * TWO_PI + remainingAngle

  return {
    start,
    target,
    end: start + distance,
    seconds,
    ramp,
    brake,
    speed: distance / fullSpeedSeconds,
  }
}

// Integrate the smoothstep speed curve, which has zero slope at both ends.
function rampTravel(progress) {
  return progress ** 3 * (1 - progress / 2)
}

export function spinAngle({ start, end, seconds, ramp, brake, speed }, elapsed) {
  if (elapsed <= 0) return start
  if (elapsed >= seconds) return end
  if (elapsed < ramp) {
    return start + speed * ramp * rampTravel(elapsed / ramp)
  }
  const remaining = seconds - elapsed
  if (remaining < brake) {
    return end - speed * brake * rampTravel(remaining / brake)
  }
  return start + speed * (elapsed - ramp / 2)
}
