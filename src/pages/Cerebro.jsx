import { useState, useEffect, useMemo, useRef } from 'react'
import { Brain, Zap, Activity, Network, Sparkles } from 'lucide-react'

/**
 * Cerebro PIX — vista VISUAL tipo red neuronal.
 * El Orquestador es el hub central; los pulsos de luz simulan el recorrido
 * de un mensaje (entrada → orquestador → rama → salida). No altera la lógica PIX.
 */

const CX = 520
const CY = 360

const NODES = [
  { id: 'orquestador', label: 'ORQUESTADOR', role: 'hub', r: 54, x: CX, y: CY, tone: '#38bdf8', desc: 'Cerebro central: decide a qué rama va cada mensaje (PIX, VEOPAGO, VENDEDOR, FACTURADOR o Encargado).' },
  { id: 'entrada', label: 'Entrada', role: 'in', r: 28, x: CX - 280, y: CY, tone: '#a78bfa', desc: 'WhatsApp / CRM: llega el mensaje del cliente.' },
  { id: 'memoria', label: 'Memoria 24h', role: 'aux', r: 24, x: CX - 160, y: CY - 180, tone: '#fbbf24', desc: 'Contexto reciente del hilo (variables, pendiente, plato…).' },
  { id: 'pix', label: 'PIX', role: 'branch', r: 30, x: CX + 40, y: CY - 200, tone: '#34d399', desc: 'Atención comercial: catálogo, precios, pedidos por variables.' },
  { id: 'veopago', label: 'VEOPAGO', role: 'branch', r: 28, x: CX + 220, y: CY - 90, tone: '#4ade80', desc: 'Valida captura de pago (bolsa, monto, código).' },
  { id: 'vendedor', label: 'VENDEDOR', role: 'branch', r: 28, x: CX + 240, y: CY + 40, tone: '#60a5fa', desc: 'Registra la venta y descuenta stock.' },
  { id: 'facturador', label: 'FACTURADOR', role: 'branch', r: 28, x: CX + 200, y: CY + 170, tone: '#fb923c', desc: 'Boleta, factura o cotización.' },
  { id: 'encargado', label: 'Encargado', role: 'branch', r: 28, x: CX + 40, y: CY + 210, tone: '#f472b6', desc: 'Reclamos, horarios, dirección: conocimiento de la empresa.' },
  { id: 'catalogo', label: 'Catálogo', role: 'aux', r: 22, x: CX - 40, y: CY - 260, tone: '#94a3b8', desc: 'Productos y precios reales (Firestore).' },
  { id: 'arp', label: 'ARP', role: 'aux', r: 22, x: CX + 320, y: CY - 40, tone: '#86efac', desc: 'Notificaciones de pago del celular.' },
  { id: 'salida', label: 'Salida WA', role: 'out', r: 30, x: CX - 200, y: CY + 200, tone: '#818cf8', desc: 'Respuesta enviada al cliente por WhatsApp.' },
]

const LINKS = [
  { from: 'entrada', to: 'orquestador' },
  { from: 'memoria', to: 'orquestador' },
  { from: 'catalogo', to: 'pix' },
  { from: 'orquestador', to: 'pix' },
  { from: 'orquestador', to: 'veopago' },
  { from: 'orquestador', to: 'vendedor' },
  { from: 'orquestador', to: 'facturador' },
  { from: 'orquestador', to: 'encargado' },
  { from: 'arp', to: 'veopago' },
  { from: 'veopago', to: 'vendedor' },
  { from: 'pix', to: 'salida' },
  { from: 'vendedor', to: 'salida' },
  { from: 'facturador', to: 'salida' },
  { from: 'encargado', to: 'salida' },
  { from: 'orquestador', to: 'salida' },
]

/** Recorridos visuales de un mensaje (solo demo en vivo) */
const PATHS = [
  { id: 'consulta', label: 'Consulta de producto', steps: ['entrada', 'orquestador', 'memoria', 'orquestador', 'pix', 'catalogo', 'pix', 'salida'] },
  { id: 'pago', label: 'Validación de pago', steps: ['entrada', 'orquestador', 'veopago', 'arp', 'veopago', 'vendedor', 'salida'] },
  { id: 'factura', label: 'Emisión de comprobante', steps: ['entrada', 'orquestador', 'facturador', 'salida'] },
  { id: 'reclamo', label: 'Atención humana', steps: ['entrada', 'orquestador', 'encargado', 'salida'] },
  { id: 'venta', label: 'Cierre de venta', steps: ['entrada', 'orquestador', 'pix', 'orquestador', 'veopago', 'vendedor', 'salida'] },
]

function nodeById(id) {
  return NODES.find((n) => n.id === id)
}

function curvePath(a, b) {
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  const dx = b.x - a.x
  const dy = b.y - a.y
  const ox = -dy * 0.12
  const oy = dx * 0.12
  return `M ${a.x} ${a.y} Q ${mx + ox} ${my + oy} ${b.x} ${b.y}`
}

const Cerebro = () => {
  const [activeNode, setActiveNode] = useState(NODES[0])
  const [pathIdx, setPathIdx] = useState(0)
  const [stepIdx, setStepIdx] = useState(0)
  const [live, setLive] = useState(true)
  const [zoom, setZoom] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 768 ? 0.55 : 0.85))
  const [position, setPosition] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 768 ? { x: 10, y: 40 } : { x: 40, y: 30 }))
  const [isDragging, setIsDragging] = useState(false)
  const dragStart = useRef({ x: 0, y: 0 })
  const [tick, setTick] = useState(0)

  const path = PATHS[pathIdx]
  const litIds = useMemo(() => new Set(path.steps.slice(0, stepIdx + 1)), [path, stepIdx])
  const activeEdge = useMemo(() => {
    if (stepIdx <= 0) return null
    return { from: path.steps[stepIdx - 1], to: path.steps[stepIdx] }
  }, [path, stepIdx])

  useEffect(() => {
    if (!live) return undefined
    const t = setInterval(() => {
      setStepIdx((s) => {
        const next = s + 1
        if (next >= path.steps.length) {
          setPathIdx((p) => (p + 1) % PATHS.length)
          return 0
        }
        return next
      })
      setTick((n) => n + 1)
    }, 900)
    return () => clearInterval(t)
  }, [live, path.steps.length, pathIdx])

  useEffect(() => {
    const n = nodeById(path.steps[stepIdx])
    if (n) setActiveNode(n)
  }, [stepIdx, pathIdx])

  const handleMouseDown = (e) => {
    if (e.button !== 0) return
    setIsDragging(true)
    dragStart.current = { x: e.clientX - position.x, y: e.clientY - position.y }
  }
  const handleMouseMove = (e) => {
    if (!isDragging) return
    setPosition({ x: e.clientX - dragStart.current.x, y: e.clientY - dragStart.current.y })
  }
  const handleMouseUp = () => setIsDragging(false)
  const handleTouchStart = (e) => {
    if (e.touches.length !== 1) return
    setIsDragging(true)
    dragStart.current = { x: e.touches[0].clientX - position.x, y: e.touches[0].clientY - position.y }
  }
  const handleTouchMove = (e) => {
    if (!isDragging || e.touches.length !== 1) return
    setPosition({ x: e.touches[0].clientX - dragStart.current.x, y: e.touches[0].clientY - dragStart.current.y })
  }

  const fireDemo = (i) => {
    setPathIdx(i)
    setStepIdx(0)
    setLive(true)
  }

  return (
    <div className="p-3 sm:p-6 pb-24 space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold flex items-center gap-3 tracking-tight" style={{ color: 'var(--color-text)' }}>
            <span className="p-2.5 rounded-2xl bg-slate-900 text-cyan-300 shadow-lg shadow-cyan-500/20">
              <Network size={26} />
            </span>
            Cerebro PIX
          </h1>
          <p className="mt-1 text-sm sm:text-base" style={{ color: 'var(--color-text-secondary)' }}>
            Red neuronal visual — el Orquestador dirige cada mensaje
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 text-xs font-bold">
            <Activity size={14} className="animate-pulse" />
            LIVE · {path.label}
          </div>
          <button
            type="button"
            onClick={() => setLive((v) => !v)}
            className="px-3 py-2 rounded-2xl text-xs font-bold border transition-colors"
            style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
          >
            {live ? 'Pausar pulso' : 'Reanudar pulso'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div
          className="lg:col-span-2 relative overflow-hidden rounded-3xl border min-h-[420px] sm:min-h-[620px] select-none"
          style={{
            background: 'radial-gradient(ellipse at 50% 45%, #0f172a 0%, #020617 70%)',
            borderColor: 'rgba(56,189,248,0.2)',
            touchAction: 'none',
          }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleMouseUp}
        >
          <div className="absolute top-3 right-3 z-[60] flex flex-col gap-2">
            {[
              { t: '+', fn: () => setZoom((z) => Math.min(z + 0.1, 2)) },
              { t: '1:1', fn: () => { setZoom(window.innerWidth < 768 ? 0.55 : 0.85); setPosition(window.innerWidth < 768 ? { x: 10, y: 40 } : { x: 40, y: 30 }) } },
              { t: '−', fn: () => setZoom((z) => Math.max(z - 0.1, 0.35)) },
            ].map((b) => (
              <button
                key={b.t}
                type="button"
                onClick={(e) => { e.stopPropagation(); b.fn() }}
                className="w-11 h-11 rounded-xl bg-slate-900/90 border border-cyan-500/30 text-cyan-200 font-black shadow-lg"
              >
                {b.t}
              </button>
            ))}
          </div>

          <div className="absolute inset-0 cursor-grab active:cursor-grabbing">
            <div
              className="absolute inset-0"
              style={{ transform: `translate(${position.x}px, ${position.y}px) scale(${zoom})`, transformOrigin: '0 0' }}
            >
              <svg width="1100" height="720" viewBox="0 0 1100 720" className="overflow-visible">
                <defs>
                  <radialGradient id="hubGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.55" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                  </radialGradient>
                  <filter id="softGlow" x="-50%" y="-50%" width="200%" height="200%">
                    <feGaussianBlur stdDeviation="3.5" result="b" />
                    <feMerge>
                      <feMergeNode in="b" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                  <filter id="pulseGlow" x="-80%" y="-80%" width="260%" height="260%">
                    <feGaussianBlur stdDeviation="6" result="b" />
                    <feMerge>
                      <feMergeNode in="b" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* anillos de red */}
                {[120, 210, 300].map((rr) => (
                  <circle key={rr} cx={CX} cy={CY} r={rr} fill="none" stroke="rgba(56,189,248,0.08)" strokeWidth="1" strokeDasharray="4 10" />
                ))}
                <circle cx={CX} cy={CY} r="90" fill="url(#hubGlow)" />

                {LINKS.map((link, i) => {
                  const a = nodeById(link.from)
                  const b = nodeById(link.to)
                  if (!a || !b) return null
                  const hot = activeEdge && activeEdge.from === link.from && activeEdge.to === link.to
                  const dimLit = litIds.has(link.from) && litIds.has(link.to)
                  const d = curvePath(a, b)
                  return (
                    <g key={`${link.from}-${link.to}-${i}`}>
                      <path d={d} fill="none" stroke="rgba(148,163,184,0.22)" strokeWidth="1.5" />
                      {(hot || dimLit) && (
                        <path
                          d={d}
                          fill="none"
                          stroke={hot ? '#67e8f9' : 'rgba(103,232,249,0.35)'}
                          strokeWidth={hot ? 3 : 1.8}
                          filter={hot ? 'url(#pulseGlow)' : undefined}
                          strokeLinecap="round"
                        />
                      )}
                      {hot && (
                        <circle r="6" fill="#ecfeff" filter="url(#pulseGlow)">
                          <animateMotion path={d} dur="0.85s" keyPoints="0;1" keyTimes="0;1" calcMode="linear" repeatCount="1" key={tick} />
                        </circle>
                      )}
                    </g>
                  )
                })}

                {NODES.map((n) => {
                  const on = activeNode?.id === n.id
                  const lit = litIds.has(n.id)
                  const isHub = n.role === 'hub'
                  return (
                    <g
                      key={n.id}
                      className="cursor-pointer"
                      onClick={(e) => { e.stopPropagation(); setActiveNode(n) }}
                    >
                      {isHub && (
                        <circle cx={n.x} cy={n.y} r={n.r + 18} fill="none" stroke="rgba(56,189,248,0.35)" strokeWidth="1.5">
                          <animate attributeName="r" values={`${n.r + 14};${n.r + 22};${n.r + 14}`} dur="2.4s" repeatCount="indefinite" />
                          <animate attributeName="opacity" values="0.7;0.25;0.7" dur="2.4s" repeatCount="indefinite" />
                        </circle>
                      )}
                      <circle
                        cx={n.x}
                        cy={n.y}
                        r={n.r}
                        fill={on || lit ? n.tone : '#0f172a'}
                        stroke={n.tone}
                        strokeWidth={on ? 3 : lit ? 2.2 : 1.4}
                        filter={on || lit || isHub ? 'url(#softGlow)' : undefined}
                        opacity={on || lit || isHub ? 1 : 0.75}
                      />
                      <text
                        x={n.x}
                        y={n.y + 4}
                        textAnchor="middle"
                        className="pointer-events-none"
                        style={{
                          fill: on || lit ? '#0f172a' : '#e2e8f0',
                          fontSize: isHub ? 11 : 10,
                          fontWeight: 800,
                          letterSpacing: isHub ? '0.04em' : 0,
                        }}
                      >
                        {isHub ? 'ORQ' : n.label.length > 10 ? n.label.slice(0, 9) + '…' : n.label}
                      </text>
                      <text
                        x={n.x}
                        y={n.y + n.r + 16}
                        textAnchor="middle"
                        style={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                      >
                        {n.label}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>
          </div>

          <div className="absolute bottom-3 left-3 right-3 flex flex-wrap gap-2 z-[50]">
            {PATHS.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={(e) => { e.stopPropagation(); fireDemo(i) }}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition-all ${
                  pathIdx === i
                    ? 'bg-cyan-400/20 border-cyan-300 text-cyan-100'
                    : 'bg-slate-900/70 border-slate-600 text-slate-300 hover:border-cyan-500/40'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div
            className="rounded-3xl border p-5 shadow-sm min-h-[280px]"
            style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
          >
            <h3 className="text-lg font-bold mb-3 flex items-center gap-2" style={{ color: 'var(--color-text)' }}>
              <Zap size={18} className="text-amber-500" />
              Detalles del Proceso
            </h3>
            {activeNode ? (
              <div className="animate-in slide-in-from-right-4 duration-300 space-y-4">
                <div
                  className="p-4 rounded-2xl border"
                  style={{
                    background: `linear-gradient(135deg, ${activeNode.tone}22, transparent)`,
                    borderColor: `${activeNode.tone}55`,
                  }}
                >
                  <div className="flex items-center gap-3 mb-2">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-900 font-black text-xs"
                      style={{ background: activeNode.tone }}
                    >
                      {activeNode.role === 'hub' ? <Brain size={18} /> : <Sparkles size={16} />}
                    </div>
                    <div>
                      <div className="font-bold" style={{ color: 'var(--color-text)' }}>{activeNode.label}</div>
                      <div className="text-[10px] uppercase tracking-wider opacity-60" style={{ color: 'var(--color-text-secondary)' }}>
                        {activeNode.role === 'hub' ? 'Núcleo' : activeNode.role === 'in' ? 'Entrada' : activeNode.role === 'out' ? 'Salida' : 'Nodo'}
                      </div>
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--color-text-secondary)' }}>
                    {activeNode.desc}
                  </p>
                </div>

                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider mb-2 opacity-50" style={{ color: 'var(--color-text)' }}>
                    Recorrido actual
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {path.steps.map((id, i) => (
                      <span
                        key={`${id}-${i}`}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold ${
                          i === stepIdx ? 'bg-cyan-500 text-slate-900' : i < stepIdx ? 'bg-slate-200 text-slate-700' : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        {nodeById(id)?.label || id}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-10 opacity-50">
                <Brain size={40} className="mx-auto mb-3 text-gray-300" />
                <p className="text-sm">Toca un nodo para ver su rol</p>
              </div>
            )}
          </div>

          <div
            className="rounded-3xl border p-4 text-xs leading-relaxed"
            style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', color: 'var(--color-text-secondary)' }}
          >
            <strong style={{ color: 'var(--color-text)' }}>Solo visual.</strong> Esta red no cambia cómo responde PIX:
            ilustra que el Orquestador recibe la entrada y enruta la luz hasta la salida (WhatsApp).
          </div>
        </div>
      </div>
    </div>
  )
}

export default Cerebro
