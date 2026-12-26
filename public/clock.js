// A visual clock for the field. Expiration, feeding and deliveries use server time.
export function createClock(frozen) {
  let held =
    Number.isFinite(frozen?.minute) && Number.isFinite(frozen?.t) ? { minute: frozen.minute, t: frozen.t } : null
  let t = held?.t ?? 0
  return {
    sample(local, dt, speed, offset) {
      const minute =
        local.getHours() * 60 + local.getMinutes() + local.getSeconds() / 60 + local.getMilliseconds() / 60000
      if (speed === 0) held ??= { minute, t }
      else {
        held = null
        t += dt * speed
      }
      return { t, minute: (held?.minute ?? minute) + offset * 60 }
    },
    snapshot() {
      return held
    },
  }
}
