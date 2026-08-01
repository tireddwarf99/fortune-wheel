/**
 * Вычисляет итоговый угол вращения колеса.
 * @param {number} rot — текущий угол колеса (в радианах)
 * @param {number} itemCount — количество пунктов на колесе
 * @param {number} winIdx — индекс победившего пункта
 * @param {number} [spinSec=7] — время вращения в секундах
 * @returns {number} итоговый угол целевого состояния
 */
export function calcSpin(rot, itemCount, winIdx, spinSec = 7) {
  const TWO_PI = Math.PI * 2
  const slice  = TWO_PI / itemCount
  // jitter по всей ширине сектора с отступом 5% от каждого края
  const jitter = (Math.random() - 0.5) * slice * 0.90
  const target = -(winIdx * slice + slice / 2) + jitter

  // Коэффициент оборотов подобран так, чтобы колесо катилось динамично,
  // но без избыточной скорости при длительных таймерах.
  const baseRounds = Math.max(4, Math.floor(spinSec * 0.55))
  const extraRounds = TWO_PI * (baseRounds + Math.floor(Math.random() * 2))

  const diff = ((target - rot) % TWO_PI + TWO_PI) % TWO_PI
  return rot + extraRounds + diff
}

// ─── Кривая вращения ──────────────────────────────────────────────────────────
// t ∈ [0, 1] — нормализованное время от 0 до 1 (elapsed / duration).
//
// TA = 0.18 (18% времени на кубический разгон)
// YA = 0.13 (13% пути за время разгона)
// Q ≈ 2.042 — благодаря этой степени фаза замедления представляет собой
// мягкий квадратичный easeOut. Колесо ощутимо движется каждый кадр
// (за последнюю секунду поворачивается на ~10-15°), и момент его визуальной
// остановки В ТОЧНОСТИ совпадает с окончанием таймера (t = 1.0).

const TA = 0.18
const YA = 0.13
const Q  = (3 * YA * (1 - TA)) / (TA * (1 - YA)) // ~2.042

export function easeWheel(t) {
  if (t <= 0) return 0
  if (t >= 1) return 1

  if (t < TA) {
    const p = t / TA
    return YA * p * p * p
  }

  const tau = (t - TA) / (1 - TA)
  return YA + (1 - YA) * (1 - Math.pow(1 - tau, Q))
}