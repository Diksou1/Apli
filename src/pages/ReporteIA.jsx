import { useState, useRef, useEffect } from 'react'
import {
  Send,
  User,
  Image as ImageIcon,
  Plus,
  ArrowUp,
  BarChart3,
  Lightbulb,
  Zap,
  Phone,
  PhoneOff
} from 'lucide-react'
import { chatWithAI } from '../services/aiService'
import { useAuth } from '../contexts/AuthContext'
import pixFeliz from '../assets/PIX-FELIZ.png'

const TypewriterText = ({ text, speed = 10, onUpdate }) => {
  const [displayedText, setDisplayedText] = useState('')
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (index < text.length) {
      const timeout = setTimeout(() => {
        setDisplayedText((prev) => prev + text[index])
        setIndex((prev) => prev + 1)
        if (onUpdate) onUpdate()
      }, speed)
      return () => clearTimeout(timeout)
    }
  }, [index, text, speed, onUpdate])

  const isFinished = index >= text.length

  return (
    <div className="text-[15px] leading-[1.65] whitespace-pre-line inline">
      <span>{displayedText}</span>
      {!isFinished && (
        <span className="inline-block w-1.5 h-4 ml-0.5 bg-primary-500 animate-pulse align-middle" />
      )}
    </div>
  )
}

const ReporteIA = () => {
  const { user } = useAuth()
  const ownerAvatar =
    user?.photo_url ||
    (typeof localStorage !== 'undefined' ? localStorage.getItem('user_avatar') : null) ||
    null
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: '¡Hola! Me llamo Apli Assistent. Soy el asistente de este sistema y te ayudo en todas tus funciones. Dime, ¿cuál es tu consulta?',
      timestamp: new Date()
    }
  ])
  const [input, setInput] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const [voiceOn, setVoiceOn] = useState(false)
  const messagesEndRef = useRef(null)

  const scrollToBottom = () => {
    const scroller = messagesEndRef.current?.closest('.overflow-y-auto')
    scroller?.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages, isTyping])

  useEffect(() => {
    const tick = () => setVoiceOn(!!window.__apliPixLiveCallActive)
    tick()
    const iv = setInterval(tick, 400)
    return () => clearInterval(iv)
  }, [])

  const toggleCall = () => {
    if (typeof window.__apliPixToggleVoice === 'function') window.__apliPixToggleVoice()
    else window.dispatchEvent(new Event('apli-pix-live-call'))
    setTimeout(() => setVoiceOn(!!window.__apliPixLiveCallActive), 50)
  }

  const handleSend = async (customInput = null) => {
    const text = customInput || input
    if (!text.trim() || isTyping) return

    const userMessage = {
      role: 'user',
      content: text,
      timestamp: new Date()
    }

    setMessages(prev => [...prev, userMessage])
    if (!customInput) setInput('')
    setIsTyping(true)

    try {
      const response = await chatWithAI([...messages, userMessage])
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: response,
        timestamp: new Date()
      }])
    } catch (error) {
      console.error('Error al consultar IA:', error)
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: `Lo siento, ocurrió un error al procesar tu consulta: ${error.message}.`,
        timestamp: new Date()
      }])
    } finally {
      setIsTyping(false)
    }
  }

  const suggestionActions = []

  return (
    <div className="apli-pix-pro flex flex-col h-[calc(100vh-88px)] max-w-3xl mx-auto relative">
      {/* Header */}
      <header className="flex items-center justify-between px-5 pt-5 pb-4 flex-shrink-0 border-b border-slate-200/80">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm flex-shrink-0">
            <img src={pixFeliz} alt="PIX" className="w-full h-full object-cover" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold tracking-tight text-slate-900 truncate">
              Apli Assistent
            </h1>
            <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
              Cerebro del sistema · En línea
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleCall}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-sm font-medium transition-colors shadow-sm ${
            voiceOn
              ? 'bg-red-600 text-white hover:bg-red-700'
              : 'bg-slate-900 text-white hover:bg-slate-800'
          }`}
          title={voiceOn ? 'Colgar' : 'Llamar a Apli Assistent'}
        >
          {voiceOn ? <PhoneOff size={16} /> : <Phone size={16} />}
          <span className="hidden sm:inline">{voiceOn ? 'Colgar' : 'Llamar'}</span>
        </button>
      </header>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-5 py-6 scrollbar-thin">
        {messages.length === 1 && (
          <div className="mt-8 mb-8 text-center">
            <div className="w-20 h-20 rounded-full overflow-hidden mx-auto mb-5 border border-slate-200 shadow-sm bg-white">
              <img src={pixFeliz} alt="PIX" className="w-full h-full object-cover" />
            </div>
            <h2 className="text-2xl font-semibold text-slate-900 tracking-tight mb-2">
              ¿Qué necesitas saber hoy?
            </h2>
          </div>
        )}

        <div className="space-y-5">
          {messages.map((msg, i) => (
            <div
              key={i}
              className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'assistant' && (
                <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-200 bg-white flex-shrink-0 mt-0.5">
                  <img src={pixFeliz} alt="PIX" className="w-full h-full object-cover" />
                </div>
              )}
              <div
                className={`max-w-[min(100%,34rem)] px-4 py-3 text-[15px] leading-[1.65] ${
                  msg.role === 'user'
                    ? 'apli-pix-user-bubble bg-sky-400/40 backdrop-blur-md text-sky-950 border border-sky-300/60 rounded-2xl rounded-br-md'
                    : 'bg-white text-slate-800 border border-slate-200 rounded-2xl rounded-bl-md shadow-sm'
                }`}
              >
                {msg.role === 'assistant' ? (
                  <TypewriterText text={msg.content} onUpdate={scrollToBottom} />
                ) : (
                  <p className="whitespace-pre-line">{msg.content}</p>
                )}
                <div className={`text-[10px] mt-2 ${msg.role === 'user' ? 'text-white/50 text-right' : 'text-slate-400'}`}>
                  {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
              {msg.role === 'user' && (
                <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-200 bg-slate-900 text-white flex items-center justify-center flex-shrink-0 mt-0.5">
                  {ownerAvatar ? (
                    <img src={ownerAvatar} alt="Tú" className="w-full h-full object-cover" />
                  ) : (
                    <User size={15} />
                  )}
                </div>
              )}
            </div>
          ))}

          {isTyping && (
            <div className="flex gap-3 items-center">
              <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-200 bg-white">
                <img src={pixFeliz} alt="PIX" className="w-full h-full object-cover" />
              </div>
              <div className="bg-white border border-slate-200 px-4 py-3 rounded-2xl rounded-bl-md shadow-sm flex gap-1.5">
                <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" />
                <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:0.15s]" />
                <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:0.3s]" />
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Composer */}
      <div className="px-5 pb-5 pt-2 flex-shrink-0">
        <div className="flex items-end gap-2 p-2 pl-3 rounded-2xl border border-slate-200 bg-white shadow-sm focus-within:border-slate-400 focus-within:ring-2 focus-within:ring-slate-900/5 transition-all">
          <button
            type="button"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg transition-colors flex-shrink-0 mb-0.5"
            title="Adjuntar"
          >
            <Plus size={20} />
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Pregunta lo que quieras..."
            className="flex-1 bg-transparent border-none focus:outline-none focus:ring-0 text-[15px] py-2.5 text-slate-900 placeholder:text-slate-400"
          />
          <div className="flex items-center gap-0.5 flex-shrink-0 mb-0.5">
            <button
              type="button"
              onClick={toggleCall}
              className={`p-2 rounded-xl transition-colors ${
                voiceOn
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'text-slate-400 hover:text-slate-800 hover:bg-slate-100'
              }`}
              title={voiceOn ? 'Colgar' : 'Llamar a Apli Assistent'}
            >
              {voiceOn ? <PhoneOff size={18} /> : <Phone size={18} />}
            </button>
            <button
              type="button"
              className="p-2 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors"
              title="Imagen"
            >
              <ImageIcon size={18} />
            </button>
            <button
              type="button"
              onClick={() => handleSend()}
              disabled={!input.trim() || isTyping}
              className="p-2.5 ml-0.5 bg-slate-900 text-white rounded-xl hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Enviar"
            >
              {input.trim() ? <ArrowUp size={18} /> : <Send size={16} />}
            </button>
          </div>
        </div>
</div>
    </div>
  )
}

export default ReporteIA
