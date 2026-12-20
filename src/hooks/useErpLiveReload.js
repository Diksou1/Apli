import { useEffect, useRef } from 'react'

/**
 * Recarga datos en vivo cuando el puente ERP detecta cambios
 * o cuando la pestaña vuelve a primer plano.
 *
 * @param {Function} reloadFn - función async/sync de recarga
 * @param {Object} options
 * @param {string[]} [options.collections] - si se indica, solo reacciona a esas colecciones
 * @param {any[]} [options.deps] - deps extra (p.ej. companyId)
 */
export function useErpLiveReload(reloadFn, options = {}) {
  const { collections = null, deps = [] } = options
  const fnRef = useRef(reloadFn)
  fnRef.current = reloadFn
  const busyRef = useRef(false)

  useEffect(() => {
    const run = async () => {
      if (busyRef.current) return
      busyRef.current = true
      try {
        await fnRef.current?.()
      } catch (err) {
        console.warn('erp live reload:', err)
      } finally {
        busyRef.current = false
      }
    }

    const onData = (ev) => {
      const changed = ev?.detail?.collections || []
      if (Array.isArray(collections) && collections.length > 0) {
        if (!changed.some((c) => collections.includes(c))) return
      }
      run()
    }

    const onRefocus = () => run()

    window.addEventListener('erp-data-changed', onData)
    window.addEventListener('erp-refocus', onRefocus)
    return () => {
      window.removeEventListener('erp-data-changed', onData)
      window.removeEventListener('erp-refocus', onRefocus)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
