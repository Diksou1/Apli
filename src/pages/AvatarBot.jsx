import { useEffect, useMemo, useState } from 'react'
import { Building2, Store, Save, Copy, Check } from 'lucide-react'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { db } from '../config/firebase'
import { useAuth } from '../contexts/AuthContext'
import { useAppLocation } from '../contexts/LocationContext'

const ROLES = ['Anfitrión/a', 'Asesor/a de ventas', 'Atención al cliente', 'Mesero/a', 'Host de reservas', 'Community']
const TONES = [
  { id: 'cercano', label: 'Cercano' },
  { id: 'formal', label: 'Formal' },
  { id: 'calido', label: 'Cálido' },
  { id: 'directo', label: 'Directo' },
  { id: 'elegante', label: 'Elegante' },
  { id: 'entusiasta', label: 'Entusiasta' },
  { id: 'serio', label: 'Serio' },
]
const LENGTHS = [
  { id: 'breve', label: 'Breve' },
  { id: 'equilibrado', label: 'Equilibrado' },
  { id: 'detallado', label: 'Detallado' },
]

function CopyId({ value }) {
  const [ok, setOk] = useState(false)
  const copy = async () => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      setOk(true)
      setTimeout(() => setOk(false), 1600)
    } catch {
      /* ignore */
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
    >
      {ok ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
      {ok ? 'Copiado' : 'Copiar ID'}
    </button>
  )
}

function Chip({ on, children, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
        on ? 'bg-violet-50 border-violet-600 text-violet-800' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
      }`}
    >
      {children}
    </button>
  )
}

function emptyForm() {
  return {
    name: '',
    role: 'Anfitrión/a',
    treatment: 'usted',
    tones: ['cercano', 'calido'],
    length: 'equilibrado',
    speakingStyle: '',
    avoid: '',
  }
}

function parseForm(data) {
  const base = emptyForm()
  if (!data) return base
  let tones = data.tones
  if (typeof tones === 'string') tones = tones.split(',').map((x) => x.trim()).filter(Boolean)
  if (!Array.isArray(tones) || !tones.length) tones = base.tones
  return {
    name: String(data.name || ''),
    role: String(data.role || base.role),
    treatment: data.treatment === 'tu' ? 'tu' : 'usted',
    tones,
    length: data.length === 'breve' || data.length === 'detallado' ? data.length : 'equilibrado',
    speakingStyle: String(data.speakingStyle || data.personality || ''),
    avoid: String(data.avoid || ''),
  }
}

function compilePersonality(form, scope) {
  const name = String(form.name || '').trim() || 'el asistente'
  const role = String(form.role || '').trim() || 'atención al cliente'
  const tones = (form.tones || []).join(', ') || 'profesional'
  const lengthLabel =
    form.length === 'breve' ? 'respuestas cortas' : form.length === 'detallado' ? 'respuestas completas' : 'respuestas claras y equilibradas'
  const treat = form.treatment === 'tu' ? 'tutea al cliente' : 'habla de usted'
  const lines = [
    `Eres ${name}, ${role} de ${scope.label || 'la empresa'}.`,
    `Tratamiento: ${treat}. Tono: ${tones}. Extensión: ${lengthLabel}.`,
  ]
  if (String(form.speakingStyle || '').trim()) lines.push(`Estilo de habla: ${String(form.speakingStyle).trim()}`)
  if (String(form.avoid || '').trim()) lines.push(`Nunca hagas esto: ${String(form.avoid).trim()}`)
  lines.push(`Si preguntan tu nombre o quién eres, responde que te llamas ${name}.`)
  return lines.join('\n')
}

function isCompanyView(loc) {
  const id = String(loc?.id || '')
  const type = String(loc?.type || '').toLowerCase()
  return !id || id === 'all' || type === 'all' || type === 'company'
}

function initials(name) {
  const p = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (!p.length) return 'A'
  if (p.length === 1) return p[0].slice(0, 2).toUpperCase()
  return (p[0][0] + p[1][0]).toUpperCase()
}

function pickText(...vals) {
  for (const v of vals) {
    const s = String(v == null ? '' : v).trim()
    if (s && s !== 'total' && !/^tienda principal creada al registrar/i.test(s)) return s
  }
  return ''
}

function hourBlockLine(h) {
  if (!h) return ''
  if (typeof h === 'string') return h.trim()
  if (h.enabled === false) return ''
  const label = h.label || h.days || h.dias || ''
  const open = h.open || h.inicio || h.start || h.from
  const close = h.close || h.fin || h.end || h.to
  if (open && close) return (label ? label + ': ' : '') + open + ' - ' + close
  if (h.label) return String(h.label).trim()
  return ''
}

function hoursBlob(v) {
  if (!v) return ''
  if (typeof v === 'string') return v.trim()
  if (Array.isArray(v)) return v.map(hourBlockLine).filter(Boolean).join('\n')
  if (typeof v !== 'object') return String(v).trim()
  if (v.texto) {
    const txt = String(v.texto).trim()
    if (txt) return txt
  }
  const rows = v.rows || v.blocks || v.horarios || v.hours
  if (Array.isArray(rows)) {
    const fromRows = hoursBlob(rows)
    if (fromRows) return fromRows
  }
  if (v.label) return String(v.label).trim()
  const start = v.start || v.inicio || v.from || v.open
  const end = v.end || v.fin || v.to || v.close
  return start && end ? start + '-' + end : ''
}

function readFicha() {
  try {
    return JSON.parse(localStorage.getItem('apli_negocio_ficha') || sessionStorage.getItem('apli_quest_extra') || 'null') || {}
  } catch {
    return {}
  }
}

async function negocioDesdeApli(scope, company, currentLocation) {
  const bx = company?.ai_business_context || {}
  const quest = company?.ai_quest?.answers || {}
  const resolved = company?.ai_quest?.resolved || {}
  let store = {}
  if (scope.scopeType === 'store' && scope.scopeId) {
    for (const col of ['tiendas', 'almacenes']) {
      try {
        const snap = await getDoc(doc(db, col, scope.scopeId))
        if (snap.exists()) {
          store = snap.data() || {}
          break
        }
      } catch {
        /* siguiente */
      }
    }
  }
  const ficha = readFicha()
  const q2 = quest.q2_vende || quest.q2_productos || quest.q2_servicios || quest.q2_comida || {}
  return {
    nombre: pickText(store.nombre, scope.label, currentLocation?.name, company?.nombre, company?.name),
    rubro: pickText(
      bx.businessTypeLabel,
      bx.dedicacion,
      resolved.label,
      store.tipo_negocio,
      store.categoria,
      currentLocation?.tipo_negocio,
      company?.businessType,
      company?.categoria
    ),
    queVende: pickText(bx.what_they_sell, q2.label || q2.text, store.informacion_tienda),
    atencion: pickText(bx.salesChannelLabel, bx.salesChannel, ficha.canalLabel, ficha.canal, store.informacion_tienda),
    horarios: pickText(
      hoursBlob(store.horario_atencion || store.horarios),
      hoursBlob(currentLocation?.horario_atencion),
      hoursBlob(bx.businessHours),
      hoursBlob(quest.hours || quest.q4_horarios),
      hoursBlob(ficha.hours),
      ficha.hoursLabel,
      hoursBlob(company?.horario_atencion),
      hoursBlob(company?.horarios)
    ),
    direccion: pickText(store.direccion, currentLocation?.direccion, company?.direccion),
  }
}

const AvatarBot = () => {
  const { company, companyId } = useAuth()
  const { currentLocation } = useAppLocation()
  const cid = companyId || company?.id || company?.companyId || ''
  const companyName = company?.nombre || company?.name || company?.razonSocial || 'Empresa'

  const scope = useMemo(() => {
    if (isCompanyView(currentLocation)) {
      return {
        scopeId: String(cid),
        scopeType: 'company',
        label: companyName,
        hint: 'Vista empresa. Esta identidad es la del bot general.',
      }
    }
    return {
      scopeId: String(currentLocation.id),
      scopeType: 'store',
      label: currentLocation.name || currentLocation.nombre || 'Tienda',
      hint: 'Vista tienda. Esta identidad queda atada solo a este local.',
    }
  }, [cid, companyName, currentLocation])

  const [form, setForm] = useState(emptyForm())
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (!scope.scopeId) {
        setLoading(false)
        return
      }
      try {
        setLoading(true)
        setError('')
        try {
          const res = await fetch(
            'https://cerebro-brain.onrender.com/logica/razon?negocioId=' + encodeURIComponent(scope.scopeId)
          )
          if (res.ok) {
            const data = await res.json()
            const avatar = data?.avatar || {}
            if (avatar.nombre) {
              if (cancelled) return
              setForm(
                parseForm({
                  name: avatar.nombre,
                  role: avatar.rol,
                  treatment: avatar.tratamiento,
                  tones: avatar.tonos,
                  length: avatar.extension,
                  speakingStyle: avatar.comoHabla,
                  avoid: avatar.limites,
                })
              )
              return
            }
          }
        } catch {
          /* Firestore de respaldo */
        }
        const snap = await getDoc(doc(db, 'bot_avatars', scope.scopeId))
        if (cancelled) return
        setForm(parseForm(snap.exists() ? snap.data() : null))
      } catch (err) {
        console.error(err)
        if (!cancelled) setError('No se pudo cargar la identidad.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [scope.scopeId])

  const toggleTone = (id) => {
    setForm((prev) => {
      const next = prev.tones.includes(id) ? prev.tones.filter((t) => t !== id) : [...prev.tones, id]
      return { ...prev, tones: next.length ? next : [id] }
    })
  }

  const preview =
    (form.treatment === 'tu' ? 'Hola' : 'Buenas tardes') +
    ', soy ' +
    (form.name.trim() || '—') +
    ', ' +
    String(form.role || 'atención').toLowerCase() +
    ' de ' +
    (scope.label || 'aquí') +
    '. ¿En qué le puedo ayudar?'

  const saveScope = async () => {
    const name = String(form.name || '').trim()
    if (!name) {
      setError('El nombre del bot es obligatorio.')
      return
    }
    setError('')
    setSaving(true)
    try {
      const payload = {
        name,
        role: form.role,
        treatment: form.treatment,
        tones: (form.tones || []).join(','),
        length: form.length,
        speakingStyle: String(form.speakingStyle || '').trim(),
        avoid: String(form.avoid || '').trim(),
        personality: compilePersonality({ ...form, name }, scope),
        scopeType: scope.scopeType,
        scopeId: scope.scopeId,
        scopeLabel: scope.label,
        erpCompanyId: String(cid),
        updatedAt: new Date().toISOString(),
      }
      const renderBody = {
        negocioId: scope.scopeId,
        companyId: String(cid),
        scopeId: scope.scopeId,
        tiendaId: scope.scopeType === 'store' ? scope.scopeId : '',
        erpCompanyId: String(cid),
        guardar: true,
        negocio: await negocioDesdeApli(scope, company, currentLocation),
        avatar: {
          nombre: name,
          rol: form.role,
          tratamiento: form.treatment,
          tonos: form.tones,
          extension: form.length,
          comoHabla: payload.speakingStyle,
          limites: payload.avoid,
        },
      }
      const renderUrls = [
        'https://cerebro-brain.onrender.com/logica/razon',
        'https://cerebro-brain.onrender.com/logica',
      ]
      let stored = false
      for (const url of renderUrls) {
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(renderBody),
          })
          if (res.ok) {
            stored = true
            break
          }
        } catch {
          /* siguiente */
        }
      }
      if (!stored) throw new Error('render')
      const extraIds = [
        ...new Set(
          [cid, company?.id, company?.companyId, company?.firestore_company_id, company?.erp_company_id, company?.iconos_company_id]
            .filter(Boolean)
            .map((id) => String(id))
        ),
      ]
      for (const extra of extraIds) {
        if (extra === renderBody.negocioId) continue
        try {
          await fetch('https://cerebro-brain.onrender.com/logica', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...renderBody,
              negocioId: extra,
              companyId: extra,
              scopeId: extra,
              tiendaId: '',
              scopeType: 'company',
            }),
          })
        } catch {
          /* empresa alias */
        }
      }
      try {
        await setDoc(doc(db, 'bot_avatars', scope.scopeId), payload, { merge: true })
        if (cid) {
          await setDoc(doc(db, 'companies', cid, 'bot_avatars', scope.scopeId), payload, { merge: true })
        }
      } catch {
        /* Render ya guardó la identidad */
      }
      setSaved(true)
      setTimeout(() => setSaved(false), 2200)
    } catch (err) {
      console.error(err)
      setError('No se pudo guardar la identidad.')
    } finally {
      setSaving(false)
    }
  }

  const Icon = scope.scopeType === 'company' ? Building2 : Store

  if (loading) {
    return (
      <div className="flex justify-center items-center py-24">
        <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent animate-spin rounded-full" />
      </div>
    )
  }

  return (
    <div className="p-4 lg:p-8 max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-13 h-13 w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center font-extrabold tracking-wide">
          {initials(form.name)}
        </div>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-violet-600">Identidad del canal</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Avatar / bot</h1>
          <p className="text-sm text-slate-500">{scope.hint}</p>
        </div>
      </div>

      {error ? (
        <div className="text-sm text-rose-700 bg-rose-50 border border-rose-100 rounded-xl px-4 py-3">{error}</div>
      ) : null}

      <div className="bg-white rounded-[22px] border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-xl ${scope.scopeType === 'company' ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-700'}`}>
              <Icon size={16} />
            </div>
            <div>
              <p className="font-extrabold text-slate-900">{scope.label}</p>
              <p className="text-xs text-slate-500">
                {scope.scopeType === 'company' ? 'Empresa' : 'Tienda'} · ID {scope.scopeId}
              </p>
            </div>
          </div>
          <CopyId value={scope.scopeId} />
        </div>

        <div className="p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
            <label className="sm:col-span-3 block">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Nombre</span>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ana, Raúl, Lucía…"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </label>
            <label className="sm:col-span-2 block">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Rol</span>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </label>
          </div>

          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">Tratamiento</p>
            <div className="flex flex-wrap gap-2">
              <Chip on={form.treatment !== 'tu'} onClick={() => setForm({ ...form, treatment: 'usted' })}>De usted</Chip>
              <Chip on={form.treatment === 'tu'} onClick={() => setForm({ ...form, treatment: 'tu' })}>De tú</Chip>
            </div>
          </div>

          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">Tono</p>
            <div className="flex flex-wrap gap-2">
              {TONES.map((t) => (
                <Chip key={t.id} on={form.tones.includes(t.id)} onClick={() => toggleTone(t.id)}>
                  {t.label}
                </Chip>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">Extensión de las respuestas</p>
            <div className="flex flex-wrap gap-2">
              {LENGTHS.map((t) => (
                <Chip key={t.id} on={form.length === t.id} onClick={() => setForm({ ...form, length: t.id })}>
                  {t.label}
                </Chip>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Cómo habla</span>
            <textarea
              value={form.speakingStyle}
              onChange={(e) => setForm({ ...form, speakingStyle: e.target.value })}
              rows={4}
              placeholder="Ej: Saluda con calidez, confirma el pedido y cierra con una pregunta útil. Evita frases robóticas."
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500 min-h-[110px] leading-relaxed"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Límites — qué no debe hacer</span>
            <textarea
              value={form.avoid}
              onChange={(e) => setForm({ ...form, avoid: e.target.value })}
              rows={3}
              placeholder="Ej: No inventar precios, no prometer descuentos, no hablar de la competencia."
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500 min-h-[88px] leading-relaxed"
            />
          </label>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-slate-500 mb-1.5">Vista previa</p>
            <p className="text-sm text-slate-600 leading-relaxed">{preview}</p>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={saveScope}
              disabled={saving}
              className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold px-5 py-2.5 rounded-xl min-w-[160px] justify-center"
            >
              <Save size={16} />
              {saving ? 'Guardando…' : saved ? 'Guardado' : 'Guardar identidad'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default AvatarBot
