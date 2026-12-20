import React, { useEffect, useState } from 'react'

const APK_URL = '/APLI.apk?v=1.4.1'

function isNative() {
  try {
    const C = window.Capacitor
    if (C && typeof C.isNativePlatform === 'function') return !!C.isNativePlatform()
    if (C && C.isNativePlatform === true) return true
  } catch {
    /* ignore */
  }
  return false
}

function isMobileWeb() {
  if (isNative()) return false
  if (typeof window === 'undefined') return false
  if (window.innerWidth <= 900) return true
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '')
}

/**
 * Bloqueo en navegador móvil. La X cierra solo esta visita;
 * al recargar la página vuelve a aparecer.
 * (En producción también corre public/assets/mobile-apk-lock.js)
 */
const MobileAppPrompt = () => {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (document.getElementById('apli-mobile-apk-lock')) return undefined
    if (isNative() || !isMobileWeb()) return undefined
    setOpen(true)
    return undefined
  }, [])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-slate-900/70 p-5 backdrop-blur-sm">
      <div className="relative flex w-full max-w-sm flex-col items-center rounded-2xl bg-white px-6 pb-6 pt-10 text-center shadow-2xl">
        <button
          type="button"
          aria-label="Cerrar"
          onClick={() => setOpen(false)}
          className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 text-lg leading-none text-slate-600"
        >
          ×
        </button>
        <img src="/apli_logo.png" alt="APLI" className="mb-4 h-20 w-20 object-contain drop-shadow-md" />
        <h2 className="mb-2 text-2xl font-extrabold tracking-wide text-slate-900">APLI</h2>
        <p className="mb-6 text-sm leading-relaxed text-slate-500">
          Para usar Apli en el celular descarga la <strong>app Android</strong>.
        </p>
        <a
          href={APK_URL}
          download="APLI.apk"
          className="flex w-full items-center justify-center rounded-full bg-sky-600 px-4 py-3 text-sm font-bold text-white shadow-md transition-colors hover:bg-sky-700"
        >
          Descargar APLI (APK)
        </a>
      </div>
    </div>
  )
}

export default MobileAppPrompt
