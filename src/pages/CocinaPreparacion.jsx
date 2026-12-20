import { useEffect, useMemo, useState } from 'react'
import { ChefHat, Clock, CheckCircle2, UtensilsCrossed, Loader2, Bell } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useAppLocation } from '../contexts/LocationContext'
import { listenToMesas, updateMesasState } from '../utils/firebaseUtils'
import { useCurrency } from '../contexts/CurrencyContext'

const CocinaPreparacion = () => {
  const { companyId } = useAuth()
  const { currentLocation } = useAppLocation()
  const { formatCurrency } = useCurrency()
  const [mesas, setMesas] = useState([])
  const [loading, setLoading] = useState(true)
  const [filtro, setFiltro] = useState('pendientes')

  const locationId = currentLocation?.id === 'all' ? null : currentLocation?.id

  useEffect(() => {
    if (!companyId) return undefined
    setLoading(true)
    const unsub = listenToMesas(companyId, locationId, (data) => {
      setMesas(Array.isArray(data) ? data : [])
      setLoading(false)
    })
    return () => unsub && unsub()
  }, [companyId, locationId])

  const comandas = useMemo(() => {
    return mesas
      .filter((m) => m.estado === 'ocupada' && Array.isArray(m.items) && m.items.length > 0)
      .map((mesa) => {
        const items = mesa.items || []
        const pendientes = items.filter((i) => (i.estadoPrep || 'pendiente') === 'pendiente')
        const listos = items.filter((i) => i.estadoPrep === 'listo')
        return { mesa, items, pendientes, listos }
      })
      .filter((c) => {
        if (filtro === 'pendientes') return c.pendientes.length > 0
        if (filtro === 'listos') return c.listos.length > 0
        return true
      })
      .sort((a, b) => Number(a.mesa.numero) - Number(b.mesa.numero))
  }, [mesas, filtro])

  const stats = useMemo(() => {
    const occupied = mesas.filter((m) => m.estado === 'ocupada' && m.items?.length)
    let pendientes = 0
    let listos = 0
    occupied.forEach((m) => {
      ;(m.items || []).forEach((i) => {
        if ((i.estadoPrep || 'pendiente') === 'pendiente') pendientes += i.cantidad || 1
        if (i.estadoPrep === 'listo') listos += i.cantidad || 1
      })
    })
    return { mesas: occupied.length, pendientes, listos }
  }, [mesas])

  const persistMesas = async (next) => {
    setMesas(next)
    await updateMesasState(companyId, locationId, next)
  }

  const marcarItem = async (mesaId, productoId, estadoPrep) => {
    const next = mesas.map((m) => {
      if (m.id !== mesaId) return m
      return {
        ...m,
        items: (m.items || []).map((item) =>
          item.id === productoId
            ? { ...item, estadoPrep, prepAt: new Date().toISOString() }
            : item
        )
      }
    })
    await persistMesas(next)
  }

  const marcarTodaLaMesa = async (mesaId, estadoPrep) => {
    const next = mesas.map((m) => {
      if (m.id !== mesaId) return m
      return {
        ...m,
        items: (m.items || []).map((item) => ({
          ...item,
          estadoPrep,
          prepAt: new Date().toISOString()
        }))
      }
    })
    await persistMesas(next)
  }

  return (
    <div className="p-3 sm:p-6 max-w-full min-w-0">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2" style={{ color: 'var(--color-text)' }}>
            <ChefHat className="text-orange-500" />
            Cocina / Preparación
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--color-text-secondary)' }}>
            Aquí llegan los pedidos de mesa. Se preparan primero y el cobro se hace al final en Mesas.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        <div className="p-4 rounded-xl border" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
          <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Mesas con pedido</p>
          <p className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>{stats.mesas}</p>
        </div>
        <div className="p-4 rounded-xl border" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
          <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Ítems pendientes</p>
          <p className="text-2xl font-bold text-orange-600">{stats.pendientes}</p>
        </div>
        <div className="p-4 rounded-xl border" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
          <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Ítems listos</p>
          <p className="text-2xl font-bold text-emerald-600">{stats.listos}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        {[
          { id: 'pendientes', label: 'Pendientes' },
          { id: 'listos', label: 'Listos' },
          { id: 'todas', label: 'Todas' }
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFiltro(f.id)}
            className={`px-3 py-1.5 text-sm border rounded-full ${filtro === f.id ? 'bg-orange-100 border-orange-300 text-orange-800' : ''}`}
            style={{ borderColor: 'var(--color-border)', color: filtro === f.id ? undefined : 'var(--color-text)' }}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-16 text-center" style={{ color: 'var(--color-text-secondary)' }}>
          <Loader2 className="animate-spin mx-auto mb-3" />
          Cargando comandas...
        </div>
      ) : comandas.length === 0 ? (
        <div className="py-16 text-center border rounded-xl" style={{ borderColor: 'var(--color-border)', color: 'var(--color-text-secondary)' }}>
          <UtensilsCrossed className="mx-auto mb-3 opacity-40" size={40} />
          <p className="font-medium">No hay pedidos en preparación</p>
          <p className="text-sm mt-1">Desde Mesas, agrega productos y pulsa “Enviar a Cocina”.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {comandas.map(({ mesa, pendientes, listos, items }) => (
            <div
              key={mesa.id}
              className="rounded-2xl border overflow-hidden"
              style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}
            >
              <div className="px-4 py-3 bg-orange-50 border-b border-orange-100 flex items-center justify-between gap-2">
                <div>
                  <p className="font-black text-lg text-orange-900">Mesa {mesa.numero}</p>
                  <p className="text-xs text-orange-700 flex items-center gap-1">
                    <Clock size={12} />
                    {mesa.tiempo || 'En curso'} · {formatCurrency(mesa.total || 0)}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white text-orange-700 border border-orange-200">
                    <Bell size={12} />
                    {pendientes.length} pend.
                  </span>
                </div>
              </div>

              <div className="p-3 space-y-2">
                {items.map((item) => {
                  const estado = item.estadoPrep || 'pendiente'
                  const isListo = estado === 'listo'
                  return (
                    <div
                      key={`${mesa.id}-${item.id}`}
                      className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${isListo ? 'bg-emerald-50 border-emerald-100' : 'bg-white border-slate-100'}`}
                    >
                      <div className="min-w-0">
                        <p className="font-semibold truncate" style={{ color: 'var(--color-text)' }}>
                          {item.cantidad}× {item.nombre}
                        </p>
                        <p className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>
                          {isListo ? 'Listo para servir' : 'En preparación'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => marcarItem(mesa.id, item.id, isListo ? 'pendiente' : 'listo')}
                        className={`shrink-0 px-3 py-2 rounded-lg text-xs font-bold ${
                          isListo
                            ? 'bg-slate-100 text-slate-700'
                            : 'bg-emerald-600 text-white hover:bg-emerald-700'
                        }`}
                      >
                        {isListo ? 'Reabrir' : 'Listo'}
                      </button>
                    </div>
                  )
                })}
              </div>

              <div className="p-3 border-t flex gap-2" style={{ borderColor: 'var(--color-border)' }}>
                {pendientes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => marcarTodaLaMesa(mesa.id, 'listo')}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 flex items-center justify-center gap-2"
                  >
                    <CheckCircle2 size={16} />
                    Todo listo
                  </button>
                )}
                {listos.length > 0 && pendientes.length === 0 && (
                  <div className="flex-1 py-2.5 rounded-xl bg-emerald-50 text-emerald-700 text-sm font-bold text-center border border-emerald-100">
                    Listo · Cobrar en Mesas
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default CocinaPreparacion
