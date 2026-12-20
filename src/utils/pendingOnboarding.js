/** Borrador de onboarding: sin quest completo no se crea nada en Neon/Firebase. */
export const PENDING_ONBOARDING_KEY = 'apli_pending_onboarding'

export function savePendingOnboarding(form) {
  const payload = {
    ...form,
    savedAt: Date.now()
  }
  sessionStorage.setItem(PENDING_ONBOARDING_KEY, JSON.stringify(payload))
  return payload
}

export function readPendingOnboarding() {
  try {
    const raw = sessionStorage.getItem(PENDING_ONBOARDING_KEY)
    if (!raw) return null
    const data = JSON.parse(raw)
    // Caduca a las 2h por seguridad
    if (data?.savedAt && Date.now() - data.savedAt > 2 * 60 * 60 * 1000) {
      clearPendingOnboarding()
      return null
    }
    return data
  } catch {
    return null
  }
}

export function clearPendingOnboarding() {
  try {
    sessionStorage.removeItem(PENDING_ONBOARDING_KEY)
  } catch { /* ignore */ }
}

export function toRegisterApiPayload(pending) {
  return {
    email: pending.ownerEmail || pending.email,
    password: pending.ownerPassword || pending.password,
    name: pending.ownerName || pending.name,
    companyName: pending.companyName,
    storeName: pending.storeName,
    ruc: pending.ruc || '',
    taxRegime: pending.taxRegime || ''
  }
}
