import { useEffect, useState } from 'react'
import { Building2, Store, Copy, Check, Search, Info } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { getTiendas } from '../utils/firebaseUtils'

const CopyIdButton = ({ value, label }) => {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = value
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      title={label ? `Copiar ${label}` : 'Copiar'}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors hover:bg-primary-50"
      style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
    >
      {copied ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
      {copied ? 'Copiado' : 'Copiar'}
    </button>
  )
}

/**
 * IDST = identificadores de tienda para vincular el CRM Bot (Apli Chat).
 */
const AdminIdstPanel = () => {
  const { companyId, company } = useAuth()
  const [tiendas, setTiendas] = useState([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const cid = companyId || company?.id || company?.companyId || ''

  useEffect(() => {
    if (!cid) {
      setTiendas([])
      setLoading(false)
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        setLoading(true)
        const list = await getTiendas(cid)
        if (!cancelled) setTiendas(list || [])
      } catch (err) {
        console.error('Error cargando tiendas para IDST:', err)
        if (!cancelled) setTiendas([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [cid])

  const filtered = tiendas.filter((t) => {
    const m = q.toLowerCase()
    if (!m) return true
    return (
      t.nombre?.toLowerCase().includes(m) ||
      t.id?.toLowerCase().includes(m) ||
      t.direccion?.toLowerCase().includes(m) ||
      t.responsable?.toLowerCase().includes(m)
    )
  })

  if (loading) {
    return (
      <div className="flex justify-center items-center py-16">
        <div className="w-8 h-8 border-4 border-primary-600 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold" style={{ color: 'var(--color-text)' }}>
          IDST — Identificadores de tiendas
        </h2>
        <p className="text-sm mt-1" style={{ color: 'var(--color-text-secondary)' }}>
          Copia el ID de cada tienda y pégalo en el campo <strong>ID de Empresa</strong> del CRM Bot (Apli Chat).
        </p>
      </div>

      <div
        className="flex gap-3 p-4 rounded-xl border text-sm"
        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-primary-50)' }}
      >
        <Info size={20} className="text-primary-600 shrink-0 mt-0.5" />
        <p style={{ color: 'var(--color-text-secondary)' }}>
          Cada punto de venta tiene un identificador único (UUID). En el bot de WhatsApp, usa ese ID para vincular
          las conversaciones con la tienda correcta. No confundir con la gestión de tiendas en Stock y Tiendas.
        </p>
      </div>

      <div className="p-5 rounded-xl border" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-blue-100">
              <Building2 className="text-blue-600" size={22} />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-gray-500">ID de empresa (Apli)</p>
              <p className="text-sm font-medium mt-0.5" style={{ color: 'var(--color-text)' }}>
                {company?.nombre || company?.name || 'Empresa actual'}
              </p>
              <code className="text-xs font-mono mt-2 block break-all text-primary-700 bg-primary-50 px-2 py-1 rounded">
                {cid || '—'}
              </code>
            </div>
          </div>
          {cid && <CopyIdButton value={cid} label="ID de empresa" />}
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
        <input
          type="text"
          placeholder="Buscar por nombre o ID..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="w-full pl-10 pr-4 py-2 border rounded-lg text-sm"
          style={{
            borderColor: 'var(--color-border)',
            backgroundColor: 'var(--color-surface)',
            color: 'var(--color-text)'
          }}
        />
      </div>

      <div className="border rounded-xl overflow-hidden" style={{ borderColor: 'var(--color-border)' }}>
        <table className="w-full text-sm">
          <thead className="bg-gray-100 border-b" style={{ borderColor: 'var(--color-border)' }}>
            <tr>
              <th className="px-4 py-3 text-left font-semibold text-gray-700">Tienda</th>
              <th className="px-4 py-3 text-left font-semibold text-gray-700">ID de tienda (CRM Bot)</th>
              <th className="px-4 py-3 text-left font-semibold text-gray-700 hidden md:table-cell">Responsable</th>
              <th className="px-4 py-3 text-center font-semibold text-gray-700">Estado</th>
              <th className="px-4 py-3 text-center font-semibold text-gray-700">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ backgroundColor: 'var(--color-surface)' }}>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-gray-500">
                  No hay tiendas registradas. Créalas desde Stock y Tiendas → Tiendas.
                </td>
              </tr>
            ) : (
              filtered.map((t) => (
                <tr key={t.id} className="hover:bg-gray-50/80">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Store size={16} className="text-purple-500 shrink-0" />
                      <span className="font-medium" style={{ color: 'var(--color-text)' }}>
                        {t.nombre || 'Sin nombre'}
                      </span>
                    </div>
                    {t.direccion && (
                      <p className="text-xs text-gray-500 mt-1 ml-6 truncate max-w-xs">{t.direccion}</p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <code className="text-xs font-mono break-all text-primary-700 bg-primary-50 px-2 py-1 rounded">
                      {t.id}
                    </code>
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell text-gray-600">
                    {t.responsable || '—'}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                        t.activa === false ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
                      }`}
                    >
                      {t.activa === false ? 'Inactiva' : 'Activa'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <CopyIdButton value={t.id} label="ID de tienda" />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default AdminIdstPanel
