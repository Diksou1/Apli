import { useState, useRef, useEffect } from 'react'
import { X, Send, User, Maximize2, Minimize2, ExternalLink, Mic, Phone } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { chatWithAI } from '../services/aiService'
import { useAuth } from '../contexts/AuthContext'
import { useAppLocation } from '../contexts/LocationContext'
import pixFeliz from '../assets/PIX-FELIZ.png'
import pixCargando from '../assets/PIX-CARGANDO.png'
import pixGuino from '../assets/PIX-GUINO.png'

const buildPixWelcome = ({ userName, companyName, storeName } = {}) => {
  let hour = 12
  try {
    hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Lima', hour: 'numeric', hour12: false }).format(new Date()))
  } catch { /* ignore */ }
  const hi = hour < 12 ? 'Buenos días' : (hour < 19 ? 'Buenas tardes' : 'Buenas noches')
  const first = String(userName || '').trim().split(/\s+/)[0]
  const empresa = String(companyName || '').trim()
  const tienda = String(storeName || '').trim()
  const head = first ? `${hi}, ${first}` : hi
  let who = 'Soy Apli Assistent'
  if (empresa) who += `, el asistente de **${empresa}**`
  else who += ', el asistente de tu ERP'
  if (tienda) who += ` · tienda **${tienda}**`
  return `${head}. ${who}. Pregúntame con variables reales (stock, precios, ventas, resumen…). ¿En qué te ayudo?`
}

const isStaleWelcome = (text) => {
  const t = String(text || '')
  return /Me llamo (PIX|Apli)/i.test(t) || /Soy PIX\b/i.test(t) || /pulm[oó]n de este sistema/i.test(t) || /compa[ñn]ero en esta aventura/i.test(t)
}

const TypewriterText = ({ text, speed = 10, onUpdate }) => {
  const [displayedText, setDisplayedText] = useState('')
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (index < text.length) {
      const timeout = setTimeout(() => {
        setDisplayedText((prev) => prev + text[index])
        setIndex((prev) => prev + 1)
        // auto (no smooth): smooth en cada letra congela el panel
        if (onUpdate && (index % 8 === 0 || index + 1 >= text.length)) onUpdate(true)
      }, speed)
      return () => clearTimeout(timeout)
    }
  }, [index, text, speed, onUpdate])

  const isFinished = index >= text.length

  return (
    <div className="text-sm leading-relaxed whitespace-pre-line break-words overflow-wrap-anywhere max-w-full">
      <span>{displayedText}</span>
      {!isFinished && (
        <span className="inline-block w-1.5 h-4 ml-0.5 bg-primary-500 animate-pulse align-middle" />
      )}
    </div>
  )
}

const AIChatPanel = ({ isOpen, onClose }) => {
  const navigate = useNavigate()
  const { company, user: authUser } = useAuth()
  const { currentLocation } = useAppLocation()
  const [messages, setMessages] = useState(() => {
    const welcome = buildPixWelcome()
    try {
      const saved = localStorage.getItem('ai_chat_history')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((m, i) => {
            if (i === 0 && m?.role === 'assistant' && isStaleWelcome(m.content)) {
              return { ...m, content: welcome }
            }
            return m
          })
        }
      }
    } catch { /* ignore */ }
    return [
      {
        role: 'assistant',
        content: welcome,
        id: Date.now().toString()
      }
    ]
  })
  const [input, setInput] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const [isMinimized, setIsMinimized] = useState(false)
  const [listening, setListening] = useState(false)
  const messagesEndRef = useRef(null)
  const recRef = useRef(null)
  const pendingSpeakRef = useRef(false)

  useEffect(() => {
    try {
      localStorage.setItem('ai_chat_history', JSON.stringify(messages))
    } catch { /* ignore */ }
    const last = [...messages].reverse().find((m) => m?.role === 'assistant')
    if (last?.content) {
      try { window.__apliPixLastAssistant = String(last.content) } catch { /* ignore */ }
    }
  }, [messages])

  useEffect(() => {
    const welcome = buildPixWelcome({
      userName: authUser?.name || authUser?.displayName,
      companyName: company?.nombre || company?.name,
      storeName: currentLocation?.id && currentLocation.id !== 'all' ? (currentLocation.name || currentLocation.nombre) : ''
    })
    setMessages((prev) => {
      if (!prev.length) return [{ role: 'assistant', content: welcome, id: Date.now().toString() }]
      if (prev[0]?.role === 'assistant' && isStaleWelcome(prev[0].content)) {
        const next = [{ ...prev[0], content: welcome }, ...prev.slice(1)]
        try { localStorage.setItem('ai_chat_history', JSON.stringify(next)) } catch { /* ignore */ }
        return next
      }
      return prev
    })
  }, [authUser?.name, authUser?.displayName, company?.nombre, company?.name, currentLocation?.id, currentLocation?.name, currentLocation?.nombre])

  const scrollToBottom = (instant) => {
    const scroller = messagesEndRef.current?.closest('.overflow-y-auto')
    scroller?.scrollTo({ top: scroller.scrollHeight, behavior: instant ? 'auto' : 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages, isTyping])

  const speakable = (text) =>
    String(text || '')
      .replace(/\*\*/g, '')
      .replace(/[_#`>]/g, '')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/\n+/g, '. ')
      .replace(/\s+/g, ' ')
      .trim()

  const speak = (text) => {
    const clean = speakable(text)
    if (!clean || !window.speechSynthesis) return
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(clean)
    u.lang = 'es-PE'
    u.rate = 1.02
    const voices = window.speechSynthesis.getVoices() || []
    u.voice = voices.find((v) => /^es-PE/i.test(v.lang)) || voices.find((v) => /^es/i.test(v.lang)) || null
    window.speechSynthesis.speak(u)
  }

  const handleSend = async (override) => {
    const text = String(override ?? input).trim()
    if (!text || isTyping) return

    const userMessage = {
      role: 'user',
      content: text,
      timestamp: new Date()
    }

    setMessages(prev => [...prev, userMessage])
    setInput('')
    setIsTyping(true)

    try {
      const response = await chatWithAI([...messages, userMessage])
      
      const aiResponse = {
        role: 'assistant',
        content: response,
        timestamp: new Date()
      }
      setMessages(prev => [...prev, aiResponse])
      try {
        window.__apliPixLastAssistant = String(response || '')
        if (typeof window.__apliPixOnAssistantReply === 'function') {
          window.__apliPixOnAssistantReply(String(response || ''))
        } else if (pendingSpeakRef.current) {
          speak(response)
        }
      } catch {
        if (pendingSpeakRef.current) speak(response)
      }
    } catch (error) {
      console.error('Error al consultar IA:', error)
      const errorMessage = {
        role: 'assistant',
        content: `Lo siento, ocurrió un error al procesar tu consulta: ${error.message}. Por favor, verifica tu conexión o intenta más tarde.`,
        timestamp: new Date()
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      pendingSpeakRef.current = false
      setIsTyping(false)
    }
  }

  const toggleListen = () => {
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Rec) {
      alert('El dictado de voz necesita Chrome o Edge.')
      return
    }
    if (listening && recRef.current) {
      recRef.current.stop()
      return
    }
    const rec = new Rec()
    rec.lang = 'es-PE'
    rec.interimResults = true
    rec.continuous = false
    rec.onstart = () => setListening(true)
    rec.onresult = (ev) => {
      let said = ''
      for (let i = ev.resultIndex; i < ev.results.length; i++) said += ev.results[i][0].transcript
      said = said.trim()
      if (said) setInput(said)
      if (ev.results[ev.results.length - 1].isFinal && said) {
        rec.stop()
        pendingSpeakRef.current = true
        handleSend(said)
      }
    }
    rec.onerror = () => setListening(false)
    rec.onend = () => {
      setListening(false)
      recRef.current = null
    }
    recRef.current = rec
    rec.start()
  }

  if (!isOpen) return null

  if (isMinimized) {
    return (
      <div className="fixed bottom-6 right-6 z-[9999] flex flex-col items-center gap-2 animate-in fade-in slide-in-from-bottom-5">
        <button
          onClick={() => setIsMinimized(false)}
          className="w-14 h-14 bg-gradient-to-br from-primary-600 to-primary-800 text-white rounded-2xl shadow-xl flex items-center justify-center hover:scale-105 active:scale-95 transition-all duration-300 border border-white/20 group overflow-hidden"
        >
          <img src={pixGuino} alt="Apli Assistent" className="w-full h-full object-cover group-hover:scale-110 transition-transform" />
        </button>
        <button 
          onClick={onClose}
          className="w-6 h-6 bg-white/80 backdrop-blur-sm border border-gray-200 text-gray-400 hover:text-red-500 rounded-full flex items-center justify-center shadow-sm transition-colors"
          title="Cerrar"
        >
          <X size={14} />
        </button>
      </div>
    )
  }

  return (
    <div 
      className="fixed right-6 z-[9999] flex flex-col bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden transition-all duration-300 ease-in-out animate-in fade-in slide-in-from-bottom-10 w-[400px]"
      style={{ 
        backgroundColor: 'var(--color-surface)', 
        borderColor: 'var(--color-border)',
        top: 16,
        bottom: 16,
        height: 'auto',
        maxHeight: 'none'
      }}
    >
      <div className="flex items-center justify-between p-4 border-b border-gray-100 bg-gradient-to-r from-primary-600 to-primary-700 text-white">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full overflow-hidden bg-white/10 flex items-center justify-center cursor-pointer group">
            <img src={pixFeliz} alt="Apli Assistent" className="w-full h-full object-cover group-hover:scale-110 transition-transform" />
          </div>
          <div>
            <h3 className="font-bold text-sm">Apli Assistent</h3>
            <p className="text-[10px] text-primary-100 flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse"></span>
              En línea
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              if (typeof window.__apliPixToggleVoice === 'function') {
                window.__apliPixToggleVoice(document.querySelector('h3')?.closest('.fixed'))
              } else if (typeof window.__apliPixOpenLiveCall === 'function') {
                window.__apliPixOpenLiveCall()
              } else {
                window.dispatchEvent(new Event('apli-pix-live-call'))
              }
            }}
            className="p-1.5 hover:bg-white/10 rounded-lg transition-colors text-white/80 hover:text-white"
            title="Voz en vivo (en este chat)"
          >
            <Phone size={18} />
          </button>
          <button 
            onClick={() => {
              navigate('/reportes/ia')
              onClose()
            }}
            className="p-1.5 hover:bg-white/10 rounded-lg transition-colors text-white/80 hover:text-white"
            title="Pantalla completa"
          >
            <ExternalLink size={18} />
          </button>
          <button 
            type="button"
            onClick={(ev) => {
              ev.preventDefault()
              ev.stopPropagation()
              setIsMinimized(true)
            }}
            className="relative z-10 p-1.5 hover:bg-white/10 rounded-lg transition-colors text-white/80 hover:text-white"
            title="Contraer"
          >
            <Minimize2 size={18} />
          </button>
          <button 
            type="button"
            onClick={(ev) => {
              ev.preventDefault()
              ev.stopPropagation()
              onClose()
            }}
            className="relative z-10 p-1.5 hover:bg-white/10 rounded-lg transition-colors"
            title="Cerrar"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-4 space-y-4 scrollbar-thin scrollbar-thumb-gray-200">
        {messages.map((msg, idx) => (
          <div 
            key={idx} 
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-in slide-in-from-bottom-2 duration-300`}
          >
            <div className={`flex gap-3 max-w-[85%] ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${msg.role === 'user' ? 'bg-primary-600 text-white' : 'bg-white border border-gray-100 overflow-hidden'}`}>
                {msg.role === 'user' ? <User size={16} /> : <img src={pixFeliz} alt="Apli Assistent" className="w-full h-full object-cover" />}
              </div>
              <div className={`p-3 rounded-2xl shadow-sm border ${
                msg.role === 'user' 
                  ? 'bg-primary-600 text-white border-primary-500 rounded-tr-none' 
                  : 'bg-white text-gray-800 border-gray-100 rounded-tl-none'
              }`}>
                {msg.role === 'assistant' ? (
                  <TypewriterText text={msg.content} onUpdate={scrollToBottom} />
                ) : (
                  <p className="text-sm leading-relaxed whitespace-pre-line">{msg.content}</p>
                )}
                <p className={`text-[9px] mt-1.5 opacity-60 ${msg.role === 'user' ? 'text-right' : 'text-left'}`}>
                  {msg.timestamp?.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            </div>
          </div>
        ))}
        {isTyping && (
          <div className="flex justify-start animate-in fade-in">
            <div className="flex justify-start mb-4">
              <div className="w-8 h-8 rounded-full bg-white border border-gray-100 overflow-hidden flex-shrink-0 flex items-center justify-center mr-2">
                <img src={pixCargando} alt="Apli Assistent" className="w-full h-full object-cover" />
              </div>
              <div className="bg-white border border-gray-100 text-gray-800 rounded-2xl rounded-tl-none p-3 max-w-[80%]">
                <div className="flex gap-1">
                  <span className="w-1.5 h-1.5 bg-gray-300 rounded-full animate-bounce"></span>
                  <span className="w-1.5 h-1.5 bg-gray-300 rounded-full animate-bounce [animation-delay:0.2s]"></span>
                  <span className="w-1.5 h-1.5 bg-gray-300 rounded-full animate-bounce [animation-delay:0.4s]"></span>
                </div>
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input de Mensajes */}
      <div className="shrink-0 mt-auto px-3 pt-2 pb-2 border-t border-gray-100 bg-gray-50/50">
        <div className="relative flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleSend()}
            placeholder={listening ? 'Escuchando...' : 'Escribe un mensaje...'}
            className="flex-1 px-4 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent text-sm transition-all shadow-sm"
          />
          <button
            type="button"
            onClick={toggleListen}
            disabled={isTyping}
            className={`p-2 rounded-xl transition-all shadow-sm border ${listening ? 'bg-red-600 text-white border-red-500' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}
            title={listening ? 'Detener' : 'Hablar'}
          >
            <Mic size={18} />
          </button>
          <button
            onClick={() => handleSend()}
            disabled={!input.trim() || isTyping}
            className="p-2 bg-primary-600 text-white rounded-xl hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md active:scale-95"
          >
            <Send size={18} />
          </button>
        </div>
      </div>
    </div>
  )
}

export default AIChatPanel
