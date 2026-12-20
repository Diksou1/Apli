import { useEffect, useState } from 'react'
import { Clock } from 'lucide-react'
import {
  DEFAULT_SCHEDULE_BLOCKS,
  formatBusinessHoursText,
  parseBusinessHoursText,
} from '../utils/businessHoursUtils'

/**
 * Selector visual de horarios (sin escribir texto libre).
 * value/onChange usan el string multilínea guardado en Firestore.
 */
export default function BusinessHoursPicker({ value = '', onChange, disabled = false }) {
  const [blocks, setBlocks] = useState(() => parseBusinessHoursText(value))

  useEffect(() => {
    setBlocks(parseBusinessHoursText(value))
  }, [value])

  const updateBlock = (key, patch) => {
    const next = blocks.map((b) => (b.key === key ? { ...b, ...patch } : b))
    setBlocks(next)
    onChange?.(formatBusinessHoursText(next))
  }

  const applyPreset = (preset) => {
    let next = DEFAULT_SCHEDULE_BLOCKS()
    if (preset === 'restaurant') {
      next = [
        { key: 'weekdays', label: 'Lun - Vie', enabled: true, open: '09:00', close: '22:00' },
        { key: 'saturday', label: 'Sábado', enabled: true, open: '10:00', close: '23:00' },
        { key: 'sunday', label: 'Domingo', enabled: true, open: '10:00', close: '23:00' },
      ]
    } else if (preset === 'retail') {
      next = [
        { key: 'weekdays', label: 'Lun - Vie', enabled: true, open: '10:00', close: '20:00' },
        { key: 'saturday', label: 'Sábado', enabled: true, open: '10:00', close: '21:00' },
        { key: 'sunday', label: 'Domingo', enabled: false, open: '10:00', close: '18:00' },
      ]
    } else if (preset === '24h') {
      next = blocks.map((b) => ({ ...b, enabled: true, open: '00:00', close: '23:59' }))
    }
    setBlocks(next)
    onChange?.(formatBusinessHoursText(next))
  }

  return (
    <div className="space-y-3">
      {!disabled && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => applyPreset('restaurant')}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-100"
          >
            Restaurante
          </button>
          <button
            type="button"
            onClick={() => applyPreset('retail')}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-gray-50 text-gray-700 border border-gray-200"
          >
            Tienda
          </button>
          <button
            type="button"
            onClick={() => applyPreset('24h')}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-gray-50 text-gray-700 border border-gray-200"
          >
            24 horas
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-gray-200 overflow-hidden divide-y divide-gray-100">
        {blocks.map((block) => (
          <div
            key={block.key}
            className={`px-4 py-3 ${block.enabled ? 'bg-white' : 'bg-gray-50/80'}`}
          >
            <div className="flex items-center justify-between gap-3 mb-2">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={block.enabled}
                  disabled={disabled}
                  onChange={(e) => updateBlock(block.key, { enabled: e.target.checked })}
                  className="w-4 h-4 rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                />
                <span className="text-sm font-bold text-gray-800">{block.label}</span>
              </label>
              {!block.enabled && (
                <span className="text-xs font-semibold text-gray-400 uppercase">Cerrado</span>
              )}
            </div>

            {block.enabled && (
              <div className="grid grid-cols-2 gap-3 pl-6">
                <label className="block">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-gray-400 mb-1 flex items-center gap-1">
                    <Clock size={10} />
                    Apertura
                  </span>
                  <input
                    type="time"
                    value={block.open}
                    disabled={disabled}
                    onChange={(e) => updateBlock(block.key, { open: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-gray-900 font-semibold text-sm disabled:bg-gray-50"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-gray-400 mb-1 flex items-center gap-1">
                    <Clock size={10} />
                    Cierre
                  </span>
                  <input
                    type="time"
                    value={block.close}
                    disabled={disabled}
                    onChange={(e) => updateBlock(block.key, { close: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-gray-900 font-semibold text-sm disabled:bg-gray-50"
                  />
                </label>
              </div>
            )}
          </div>
        ))}
      </div>

      {value?.trim() && (
        <p className="text-xs text-gray-500 bg-gray-50 rounded-xl px-3 py-2 whitespace-pre-line">
          Vista previa: {value.trim()}
        </p>
      )}
    </div>
  )
}
