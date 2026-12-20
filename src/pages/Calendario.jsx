import { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useAppLocation } from '../contexts/LocationContext'
import { saveVenta, getProductos, getClientes, saveCliente, updateProducto, getAlmacenes, getStockAlmacen, updateStockAlmacen, getReservas, saveReserva, updateReserva, deleteReserva } from '../utils/firebaseUtils'
import { 
  format, 
  startOfMonth, 
  endOfMonth, 
  startOfWeek, 
  endOfWeek, 
  eachDayOfInterval, 
  isSameMonth, 
  isSameDay, 
  addMonths, 
  subMonths,
  parseISO,
  isWithinInterval,
  startOfDay,
  endOfDay
} from 'date-fns'
import { es } from 'date-fns/locale'
import { 
  ChevronLeft, 
  ChevronRight, 
  Plus, 
  Clock, 
  User, 
  Car, 
  Phone, 
  MoreVertical,
  X,
  Calendar as CalendarIcon,
  Search,
  CheckCircle,
  AlertCircle,
  Trash2,
  Edit2,
  ChevronDown,
  Check,
  Stethoscope,
  Activity,
  Home,
  Utensils,
  Sparkles,
  GraduationCap,
  Music,
  Truck,
  Landmark,
  Shirt,
  ShoppingBag
} from 'lucide-react'

const Calendario = ({ openModalOnLoad = false }) => {
  const { company, companyId } = useAuth()
  const { locations, currentLocation } = useAppLocation()
  const businessType = company?.businessType || company?.categoria || 'automotor'
  const labelConfigs = {
    salud: {
      title: 'Especialidad / Consulta',
      client: 'Paciente',
      car: 'Tratamiento / Motivo',
      newCita: 'Nueva Cita Médica',
      placeholderTitle: 'Ej: Pediatría - Control',
      placeholderClient: 'Nombre del paciente',
      placeholderCar: 'Ej: Ortodoncia / Revisión General',
      systemName: 'Sistema de Agenda Médica',
      icon: Stethoscope
    },
    hotel: {
      title: 'Tipo de Reserva / Evento',
      client: 'Huésped Principal',
      car: 'Habitación / Suite',
      newCita: 'Nueva Reserva',
      placeholderTitle: 'Ej: Reserva Individual - Suite 204',
      placeholderClient: 'Nombre del huésped',
      placeholderCar: 'Ej: Suite Presidencial - Hab. 101',
      systemName: 'Sistema de Gestión de Reservas',
      icon: Home
    },
    automotor: {
      title: 'Servicio / Título del Trabajo',
      client: 'Cliente / Propietario',
      car: 'Vehículo / Placa',
      newCita: 'Nueva Cita',
      placeholderTitle: 'Ej: Mantenimiento Mayor',
      placeholderClient: 'Nombre completo',
      placeholderCar: 'Ej: BMW X5 - PHP-902',
      systemName: 'Sistema de Agendamiento Técnico',
      icon: Car
    },
    restaurante: {
      title: 'Tipo de Reserva / Evento',
      client: 'Comensal / Cliente',
      car: 'Mesa / Salón',
      newCita: 'Nueva Reserva de Mesa',
      placeholderTitle: 'Ej: Almuerzo Familiar / Cena Romántica',
      placeholderClient: 'Nombre del comensal',
      placeholderCar: 'Ej: Mesa 4 - Terraza',
      systemName: 'Sistema de Reservas Gastronómicas',
      icon: Utensils
    },
    belleza: {
      title: 'Servicio / Tratamiento',
      client: 'Cliente',
      car: 'Especialista / Cabina',
      newCita: 'Nueva Cita de Belleza',
      placeholderTitle: 'Ej: Corte de Cabello / Masaje Relax',
      placeholderClient: 'Nombre del cliente',
      placeholderCar: 'Ej: Ana (Estilista) - Cabina 2',
      systemName: 'Sistema de Agenda de Belleza',
      icon: Sparkles
    },
    eventos: {
      title: 'Tipo de Evento',
      client: 'Organizador / Cliente',
      car: 'Salón / Locación',
      newCita: 'Nueva Reserva de Fecha',
      placeholderTitle: 'Ej: Boda / Conferencia Corporativa',
      placeholderClient: 'Nombre del organizador',
      placeholderCar: 'Ej: Salón Grand Ballroom',
      systemName: 'Planificador de Eventos',
      icon: CalendarIcon
    },
    educacion: {
      title: 'Curso / Tutoría',
      client: 'Alumno / Estudiante',
      car: 'Aula / Nivel',
      newCita: 'Nueva Clase / Tutoría',
      placeholderTitle: 'Ej: Clase de Matemáticas / Taller de Arte',
      placeholderClient: 'Nombre del alumno',
      placeholderCar: 'Ej: Aula Virtual / Salón 302',
      systemName: 'Agenda Académica',
      icon: GraduationCap
    },
    arte: {
      title: 'Sesión / Estudio',
      client: 'Artista / Cliente',
      car: 'Espacio / Equipo',
      newCita: 'Nueva Sesión',
      placeholderTitle: 'Ej: Grabación de Audio / Sesión de Fotos',
      placeholderClient: 'Nombre del cliente',
      placeholderCar: 'Ej: Estudio A / Cabina de Grabación',
      systemName: 'Gestión de Estudios y Arte',
      icon: Music
    },
    transporte: {
      title: 'Ruta / Servicio',
      client: 'Pasajero / Cliente',
      car: 'Vehículo / Unidad',
      newCita: 'Nueva Reserva de Viaje',
      placeholderTitle: 'Ej: Tour por la Ciudad / Viaje Interprovincial',
      placeholderClient: 'Nombre del pasajero',
      placeholderCar: 'Ej: Bus 45 - Placa B8V-900',
      systemName: 'Sistema de Reservas de Transporte',
      icon: Truck
    },
    finanzas: {
      title: 'Tipo de Asesoría',
      client: 'Cliente / Asesorado',
      car: 'Asesoría / Trámite',
      newCita: 'Nueva Cita de Asesoría',
      placeholderTitle: 'Ej: Auditoría Anual / Consulta Legal',
      placeholderClient: 'Nombre del cliente',
      placeholderCar: 'Ej: Oficina 10 / Virtual',
      systemName: 'Agenda de Servicios Profesionales',
      icon: Landmark
    },
    indumentaria: {
      title: 'Tipo de Cita',
      client: 'Cliente',
      car: 'Probador / Especialista',
      newCita: 'Nueva Cita de Prueba',
      placeholderTitle: 'Ej: Prueba de Vestido / Sastrería',
      placeholderClient: 'Nombre del cliente',
      placeholderCar: 'Ej: Probador VIP',
      systemName: 'Sistema de Citas Personalizadas',
      icon: Shirt
    },
    retail: {
      title: 'Motivo de Atención',
      client: 'Cliente VIP',
      car: 'Sección / Punto de Recojo',
      newCita: 'Nueva Cita VIP / Recojo',
      placeholderTitle: 'Ej: Personal Shopper / Recojo en Tienda',
      placeholderClient: 'Nombre del cliente',
      placeholderCar: 'Ej: Zona de Recojo A',
      systemName: 'Sistema de Atención Preferencial',
      icon: ShoppingBag
    }
  }

  // Fallback a automotor si no se encuentra la categoría
  const labels = labelConfigs[businessType] || labelConfigs.automotor
  const BusinessIcon = labels.icon || Car
  const phoneLabel = 'Teléfono de Contacto'
  
  // Re-mapear para compatibilidad con el código existente que usa labels.phone
  labels.phone = phoneLabel

  const [currentDate, setCurrentDate] = useState(new Date())
  const [selectedDate, setSelectedDate] = useState(new Date())
  const [viewMode, setViewMode] = useState('month') // 'month', 'week', 'day', 'agenda'
  const [showModal, setShowModal] = useState(false)
  const [editingReservation, setEditingReservation] = useState(null)
  const [isSearching, setIsSearching] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [showAdvancedSearch, setShowAdvancedSearch] = useState(false)

  // Efecto para abrir modal automáticamente si se solicita
  useEffect(() => {
    if (openModalOnLoad) {
      openAddModal(new Date())
    }
  }, [openModalOnLoad])
  
  // Estado para las reservas
  const [reservations, setReservations] = useState([])
  const [isLoading, setIsLoading] = useState(true)

  // Cargar reservas desde Firebase
  const loadReservations = async () => {
    if (!companyId) return
    try {
      setIsLoading(true)
      const data = await getReservas(companyId)
      setReservations(data)
    } catch (error) {
      console.error('Error loading reservations:', error)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadReservations()
  }, [companyId])

  const [mesas, setMesas] = useState(() => {
    const saved = localStorage.getItem(`cubic_mesas_${currentLocation?.id || 'all'}`)
    if (saved) return JSON.parse(saved)
    const legacySaved = localStorage.getItem('cubic_mesas')
    return legacySaved ? JSON.parse(legacySaved) : []
  })

  useEffect(() => {
    const saved = localStorage.getItem(`cubic_mesas_${currentLocation?.id || 'all'}`)
    if (saved) {
      setMesas(JSON.parse(saved))
    } else {
      const legacySaved = localStorage.getItem('cubic_mesas')
      setMesas(legacySaved ? JSON.parse(legacySaved) : [])
    }
  }, [currentLocation])

  // Formulario
  const [formData, setFormData] = useState({
    title: '',
    client: '',
    car: '',
    phone: '',
    time: '08:00',
    duration: '60',
    notes: '',
    status: 'pending',
    almacenId: currentLocation?.id === 'all' ? '' : (currentLocation?.id || ''),
    mesaIds: []
  })

  // Cálculos de fechas
  const monthStart = startOfMonth(currentDate)
  const monthEnd = endOfMonth(monthStart)
  const startDate = startOfWeek(monthStart)
  const endDate = endOfWeek(monthEnd)
  
  const weekStart = startOfWeek(currentDate)
  const weekEnd = endOfWeek(currentDate)
  const weekDays = eachDayOfInterval({ start: weekStart, end: weekEnd })

  const calendarDays = eachDayOfInterval({
    start: startDate,
    end: endDate
  })

  const handlePrev = () => {
    if (viewMode === 'year') setCurrentDate(subMonths(currentDate, 12))
    else if (viewMode === 'month') setCurrentDate(subMonths(currentDate, 1))
    else if (viewMode === 'week') setCurrentDate(addMonths(currentDate, -0.25)) // 1 semana aprox
    else setCurrentDate(addMonths(currentDate, -0.03)) // 1 día aprox
  }

  const handleNext = () => {
    if (viewMode === 'year') setCurrentDate(addMonths(currentDate, 12))
    else if (viewMode === 'month') setCurrentDate(addMonths(currentDate, 1))
    else if (viewMode === 'week') setCurrentDate(addMonths(currentDate, 0.25))
    else setCurrentDate(addMonths(currentDate, 0.03))
  }

  const handleToday = () => {
    setCurrentDate(new Date())
    setSelectedDate(new Date())
  }

  const openAddModal = (date) => {
    setSelectedDate(date)
    setEditingReservation(null)
    setFormData({
      title: '',
      client: '',
      car: '',
      phone: '',
      time: '08:00',
      duration: '60',
      notes: '',
      status: 'pending',
      almacenId: currentLocation?.id === 'all' ? '' : (currentLocation?.id || ''),
      mesaIds: []
    })
    setShowModal(true)
  }

  const openEditModal = (res) => {
    setEditingReservation(res)
    setFormData({
      title: res.title,
      client: res.client,
      car: res.car,
      phone: res.phone,
      time: res.time,
      duration: res.duration ? (res.duration.includes('h') ? String(parseInt(res.duration) * 60) : res.duration.replace(/[^0-9]/g, '')) : '60',
      notes: res.notes,
      status: res.status,
      almacenId: res.almacenId || (currentLocation?.id === 'all' ? '' : (currentLocation?.id || '')),
      mesaIds: res.mesaIds || []
    })
    setSelectedDate(parseISO(res.date))
    setShowModal(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    try {
      if (currentLocation?.id === 'all' && !formData.almacenId) {
        alert('Por favor selecciona una tienda para la reserva.')
        return
      }
      
      const formattedDate = format(selectedDate, 'yyyy-MM-dd')
      
      const payload = { ...formData, date: formattedDate }
      if (labels.car === 'Mesa / Salón' && payload.mesaIds && payload.mesaIds.length > 0) {
        const selectedMesas = mesas.filter(m => payload.mesaIds.includes(m.id))
        payload.car = `Mesa ${selectedMesas.map(m => m.numero).join(', ')}`
      }

      if (editingReservation) {
        const updated = await updateReserva(editingReservation.id, payload)
        setReservations(reservations.map(r => r.id === editingReservation.id ? updated : r))
      } else {
        const newRes = await saveReserva(payload, companyId)
        setReservations([...reservations, newRes])
      }
      setShowModal(false)
    } catch (error) {
      console.error('Error saving reservation:', error)
      alert('Error al guardar la reserva')
    }
  }

  const handleDelete = async (id) => {
    if (window.confirm('¿Estás seguro de eliminar esta reserva?')) {
      try {
        await deleteReserva(id)
        setReservations(reservations.filter(r => r.id !== id))
        setShowModal(false)
      } catch (error) {
        console.error('Error deleting reservation:', error)
        alert('Error al eliminar la reserva')
      }
    }
  }

  const getReservationsForDate = (date) => {
    const dateStr = format(date, 'yyyy-MM-dd')
    let filtered = reservations.filter(r => r.date === dateStr)
    if (searchQuery) {
      filtered = filtered.filter(r => 
        r.client.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.car.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.title.toLowerCase().includes(searchQuery.toLowerCase())
      )
    }
    return filtered
  }

  // Reservas globales filtradas (para vista Agenda o búsqueda general)
  const filteredReservations = reservations.filter(r => 
    r.client.toLowerCase().includes(searchQuery.toLowerCase()) ||
    r.car.toLowerCase().includes(searchQuery.toLowerCase()) ||
    r.title.toLowerCase().includes(searchQuery.toLowerCase())
  )

  // Renderizado condicional de vistas
  const renderMonthView = () => (
    <div className="bg-white rounded-xl shadow-sm border-t border-l border-[#A8A8A8] flex flex-col overflow-hidden h-full animate-in fade-in zoom-in-95 duration-300">
        <div className="grid grid-cols-7 border-b border-[#A8A8A8] bg-gray-50/50">
          {['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map(day => (
            <div key={day} className="py-3 text-center text-[11px] font-bold text-gray-500 uppercase tracking-widest border-r border-[#A8A8A8]">
              {day}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 flex-1 overflow-y-auto">
          {calendarDays.map((day, idx) => {
            const isToday = isSameDay(day, new Date())
            const isSelected = isSameDay(day, selectedDate)
            const isCurrentMonth = isSameMonth(day, monthStart)
            const dayReservations = getReservationsForDate(day)
            return (
              <div 
                key={idx}
                onClick={() => setSelectedDate(day)}
                onDoubleClick={() => {
                  setCurrentDate(day)
                  setSelectedDate(day)
                  setViewMode('day')
                }}
                className={`min-h-[110px] p-3 transition-all cursor-pointer relative group border-b border-r border-[#A8A8A8]
                  ${!isCurrentMonth ? 'bg-gray-100 text-gray-400' : 'bg-white text-gray-700'}
                  ${isSelected ? 'ring-4 ring-primary-500/30 z-10' : 'hover:bg-primary-50/50'}
                `}
              >
                <div className="flex justify-between items-start mb-1">
                  <span className={`flex items-center justify-center w-7 h-7 text-sm font-semibold rounded-full ${isToday ? 'bg-primary-600 text-white shadow-sm' : isCurrentMonth ? 'text-gray-700' : 'text-gray-300'}`}>
                    {format(day, 'd')}
                  </span>
                  {isCurrentMonth && (
                    <button onClick={(e) => { e.stopPropagation(); openAddModal(day); }} className="p-1 text-primary-400 opacity-0 group-hover:opacity-100 hover:text-primary-600 transition-all">
                      <Plus size={16} />
                    </button>
                  )}
                </div>
                <div className="space-y-1">
                  {dayReservations.slice(0, 3).map(res => (
                    <div key={res.id} onClick={(e) => { e.stopPropagation(); openEditModal(res); }} className={`px-2 py-1 text-[10px] rounded border truncate font-medium ${res.status === 'confirmed' ? 'bg-green-50 text-green-700 border-green-100' : 'bg-orange-50 text-orange-700 border-orange-100'}`}>
                      {res.time} {res.client}
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    )

  const renderWeekView = () => {
    const hours = Array.from({ length: 24 }, (_, i) => i)
    
    return (
      <div className="flex flex-col h-full bg-white rounded-xl shadow-sm border border-[#A8A8A8] overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-300">
        {/* Cabecera de días */}
        <div className="flex border-b border-[#A8A8A8] bg-gray-50/50">
          <div className="w-16 border-r border-[#A8A8A8]"></div>
          <div className="flex-1 grid grid-cols-7">
            {weekDays.map((day, idx) => {
              const isToday = isSameDay(day, new Date())
              return (
                <div key={idx} className={`py-3 text-center border-r border-[#A8A8A8] last:border-r-0 ${isToday ? 'bg-primary-50/30' : ''}`}>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{format(day, 'EEE', { locale: es })}</p>
                  <p className={`text-lg font-bold ${isToday ? 'text-primary-600' : 'text-gray-900'}`}>{format(day, 'd')}</p>
                </div>
              )
            })}
          </div>
        </div>

        {/* Grilla de horas */}
        <div className="flex-1 overflow-y-auto relative custom-scrollbar">
          <div className="flex min-h-[1440px]"> {/* 24h * 60px per hour */}
            {/* Eje de horas */}
            <div className="w-16 border-r border-[#A8A8A8] bg-gray-50/30">
              {hours.map(hour => (
                <div key={hour} className="h-[60px] text-[10px] font-bold text-gray-400 text-right pr-2 pt-1 border-b border-gray-100/50">
                  {format(new Date().setHours(hour, 0), 'HH:00')}
                </div>
              ))}
            </div>

            {/* Columnas de días */}
            <div className="flex-1 grid grid-cols-7 relative">
              {weekDays.map((day, dayIdx) => {
                const dayReservations = getReservationsForDate(day)
                return (
                  <div key={dayIdx} className="relative border-r border-[#A8A8A8] last:border-r-0">
                    {/* Area de clic para nueva cita (Fondo) */}
                    <div 
                      className="absolute inset-0 z-0 opacity-0 hover:opacity-100 transition-opacity cursor-crosshair"
                      onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect()
                        const y = e.clientY - rect.top
                        const hour = Math.floor(y / 60)
                        const minute = Math.floor((y % 60) / 15) * 15
                        const timeStr = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`
                        
                        setSelectedDate(day)
                        setFormData({
                          title: '',
                          client: '',
                          car: '',
                          phone: '',
                          time: timeStr,
                          duration: '60',
                          notes: '',
                          status: 'pending'
                        })
                        setEditingReservation(null)
                        setShowModal(true)
                      }}
                    ></div>

                    {/* Líneas horizontales de horas (fondo) */}
                    {hours.map(hour => (
                      <div key={hour} className="h-[60px] border-b border-[#A8A8A8] pointer-events-none opacity-50"></div>
                    ))}

                    {/* Citas posicionadas (Encima) */}
                    {dayReservations.map(res => {
                      const [h, m] = res.time.split(':').map(Number)
                      const top = (h * 60) + m
                      const durationInMinutes = res.duration.includes('h') ? parseInt(res.duration) * 60 : parseInt(res.duration)
                      
                      return (
                        <div 
                          key={res.id}
                          onClick={(e) => {
                            e.stopPropagation()
                            openEditModal(res)
                          }}
                          style={{ 
                            top: `${top}px`, 
                            height: `${Math.max(durationInMinutes, 30)}px`,
                            width: 'calc(100% - 8px)',
                            left: '4px'
                          }}
                          className={`absolute p-2 rounded-lg border shadow-sm cursor-pointer overflow-hidden transition-all hover:scale-[1.02] z-10 hover:z-20
                            ${res.status === 'confirmed' ? 'bg-green-50/90 text-green-700 border-green-200' : 'bg-orange-50/90 text-orange-700 border-orange-200'}
                          `}
                        >
                          <p className="text-[10px] font-black leading-none mb-1">{res.time}</p>
                          <p className="text-[11px] font-bold truncate leading-tight">{res.title}</p>
                          {durationInMinutes > 45 && (
                            <p className="text-[9px] opacity-70 truncate mt-1">{res.client}</p>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )
              })}

              {/* Indicador de hora actual si es la semana actual */}
              {isWithinInterval(new Date(), { start: weekStart, end: weekEnd }) && (
                <div 
                  className="absolute left-0 right-0 border-t-2 border-red-400 z-30 pointer-events-none flex items-center"
                  style={{ top: `${(new Date().getHours() * 60) + new Date().getMinutes()}px` }}
                >
                  <div className="w-2 h-2 bg-red-400 rounded-full -ml-1"></div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  const renderDayView = () => {
    const hours = Array.from({ length: 24 }, (_, i) => i)
    const dayReservations = getReservationsForDate(currentDate)
    
    return (
      <div className="flex flex-col h-full bg-white rounded-xl shadow-sm border border-[#A8A8A8] overflow-hidden animate-in fade-in slide-in-from-right-4 duration-300">
        {/* Cabecera de día */}
        <div className="flex border-b border-[#A8A8A8] bg-gray-50/50">
          <div className="w-16 border-r border-[#A8A8A8]"></div>
          <div className="flex-1 py-4 px-8">
            <p className="text-xs font-bold text-primary-600 uppercase tracking-widest mb-1">{format(currentDate, 'EEEE', { locale: es })}</p>
            <h2 className="text-3xl font-black text-gray-900">{format(currentDate, 'd')}</h2>
          </div>
        </div>

        {/* Grilla de horas */}
        <div className="flex-1 overflow-y-auto relative custom-scrollbar">
          <div className="flex min-h-[1440px]">
            {/* Eje de horas */}
            <div className="w-16 border-r border-[#A8A8A8] bg-gray-50/30">
              {hours.map(hour => (
                <div key={hour} className="h-[60px] text-[10px] font-bold text-gray-400 text-right pr-2 pt-1 border-b border-gray-100/50">
                  {format(new Date().setHours(hour, 0), 'HH:00')}
                </div>
              ))}
            </div>

            {/* Columna del día */}
            <div className="flex-1 relative">
              {/* Area de clic para nueva cita (Fondo) */}
              <div 
                className="absolute inset-0 z-0 opacity-0 hover:opacity-100 transition-opacity cursor-crosshair"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect()
                  const y = e.clientY - rect.top
                  const hour = Math.floor(y / 60)
                  const minute = Math.floor((y % 60) / 15) * 15
                  const timeStr = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`
                  
                  setSelectedDate(currentDate)
                  setFormData({
                    title: '',
                    client: '',
                    car: '',
                    phone: '',
                    time: timeStr,
                    duration: '60',
                    notes: '',
                    status: 'pending'
                  })
                  setEditingReservation(null)
                  setShowModal(true)
                }}
              ></div>

              {/* Líneas horizontales de horas */}
              {hours.map(hour => (
                <div key={hour} className="h-[60px] border-b border-[#A8A8A8] pointer-events-none opacity-50"></div>
              ))}

              {/* Citas posicionadas (Encima) */}
              {dayReservations.map(res => {
                const [h, m] = res.time.split(':').map(Number)
                const top = (h * 60) + m
                const durationInMinutes = res.duration.includes('h') ? parseInt(res.duration) * 60 : parseInt(res.duration)
                
                return (
                  <div 
                    key={res.id}
                    onClick={(e) => {
                      e.stopPropagation()
                      openEditModal(res)
                    }}
                    style={{ 
                      top: `${top}px`, 
                      height: `${Math.max(durationInMinutes, 45)}px`,
                      width: 'calc(100% - 40px)',
                      left: '20px'
                    }}
                    className={`absolute p-4 rounded-2xl border shadow-md cursor-pointer overflow-hidden transition-all hover:scale-[1.01] z-10 hover:z-20 flex flex-col justify-center
                      ${res.status === 'confirmed' ? 'bg-green-50/95 text-green-700 border-green-200' : 'bg-orange-50/90 text-orange-700 border-orange-200'}
                    `}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-xs font-black uppercase tracking-tighter">{res.time} - {res.duration?.includes('h') || res.duration?.includes('m') ? res.duration : `${res.duration} mins`}</p>
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${res.status === 'confirmed' ? 'bg-green-100' : 'bg-orange-100'}`}>
                        {res.status}
                      </span>
                    </div>
                    <p className="text-sm font-bold truncate mb-1">{res.title}</p>
                    <div className="flex items-center gap-3 text-[10px] opacity-70">
                      <span className="flex items-center gap-1"><User size={10} /> {res.client}</span>
                      <span className="flex items-center gap-1"><Car size={10} /> {res.car}</span>
                    </div>
                  </div>
                )
              })}

              {/* Indicador de hora actual */}
              {isSameDay(currentDate, new Date()) && (
                <div 
                  className="absolute left-0 right-0 border-t-2 border-red-400 z-30 pointer-events-none flex items-center"
                  style={{ top: `${(new Date().getHours() * 60) + new Date().getMinutes()}px` }}
                >
                  <div className="w-2 h-2 bg-red-400 rounded-full -ml-1"></div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  const renderAgendaView = () => (
    <div className="bg-white rounded-xl shadow-sm border border-[#A8A8A8] flex flex-col h-full animate-in fade-in duration-300 overflow-hidden">
      <div className="p-6 border-b border-gray-100 bg-gray-50/50">
        <h2 className="text-xl font-bold text-gray-900">Agenda de Próximas Citas</h2>
        <p className="text-sm text-gray-500">Lista completa de servicios programados</p>
      </div>
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {reservations.sort((a,b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)).map((res, idx) => {
          const resDate = parseISO(res.date)
          return (
            <div key={res.id} onClick={() => openEditModal(res)} className="flex gap-6 group">
              <div className="min-w-[100px] text-right">
                <p className="text-sm font-bold text-gray-900">{format(resDate, 'd MMM', { locale: es })}</p>
                <p className="text-xs text-gray-400 uppercase">{format(resDate, 'EEEE', { locale: es })}</p>
              </div>
              <div className="relative flex-1 bg-gray-50/50 p-4 rounded-2xl border border-transparent group-hover:border-primary-200 group-hover:bg-white transition-all cursor-pointer">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm font-bold text-gray-900">{res.time} - {res.title}</p>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${res.status === 'confirmed' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}`}>
                    {res.status}
                  </span>
                </div>
                <p className="text-xs text-gray-600 mb-1">Cliente: <span className="font-medium text-gray-900">{res.client}</span></p>
                {res.car && <p className="text-xs text-gray-600">Detalles: <span className="font-medium text-gray-900">{res.car}</span></p>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )

  const renderYearView = () => {
    const yearStart = new Date(currentDate.getFullYear(), 0, 1)
    const months = Array.from({ length: 12 }, (_, i) => addMonths(yearStart, i))
    
    return (
      <div className="bg-white rounded-xl shadow-sm border border-[#A8A8A8] h-full overflow-y-auto animate-in fade-in duration-300 p-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {months.map((month, idx) => {
            const mStart = startOfMonth(month)
            const mEnd = endOfMonth(mStart)
            const mDays = eachDayOfInterval({ start: startOfWeek(mStart), end: endOfWeek(mEnd) })
            
            return (
              <div 
                key={idx} 
                className="bg-gray-50/50 rounded-2xl p-4 cursor-pointer hover:bg-gray-100 hover:shadow-md transition-all border border-gray-100" 
                onClick={() => { setCurrentDate(month); setViewMode('month') }}
              >
                <h3 className="text-sm font-bold text-gray-800 capitalize mb-3 text-center">
                  {format(month, 'MMMM', { locale: es })}
                </h3>
                <div className="grid grid-cols-7 gap-1 text-center mb-2">
                  {['D', 'L', 'M', 'M', 'J', 'V', 'S'].map(d => (
                    <div key={d} className="text-[10px] font-bold text-gray-400">{d}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {mDays.map((day, dIdx) => {
                    const isCurrentM = isSameMonth(day, month)
                    const isToday = isSameDay(day, new Date())
                    const hasReservations = isCurrentM && getReservationsForDate(day).length > 0
                    return (
                      <div 
                        key={dIdx} 
                        className={`aspect-square flex items-center justify-center text-[10px] rounded-full relative
                          ${!isCurrentM ? 'text-transparent' : 'text-gray-700 font-medium'}
                          ${isToday && isCurrentM ? 'bg-primary-600 text-white font-bold' : ''}
                        `}
                      >
                        {isCurrentM ? format(day, 'd') : ''}
                        {hasReservations && !isToday && (
                          <div className="absolute bottom-0.5 w-1 h-1 bg-primary-500 rounded-full"></div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full space-y-4">
      {/* Header del Calendario */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 rounded-xl shadow-sm border border-gray-100 min-h-[80px]">
        {isSearching ? (
          <div className="flex-1 flex items-center gap-4 animate-in slide-in-from-right-4 duration-300 relative">
            <button 
              onClick={() => { setIsSearching(false); setSearchQuery(''); setShowAdvancedSearch(false); }}
              className="p-2 hover:bg-gray-100 rounded-full text-gray-400"
            >
              <ChevronLeft size={24} />
            </button>
            <div className="flex-1 relative flex items-center bg-gray-50 border border-gray-200 rounded-2xl focus-within:ring-2 focus-within:ring-primary-500/20 focus-within:border-primary-500 transition-all">
              <Search className="ml-4 text-gray-400" size={20} />
              <input 
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Buscar por ${labels.client.toLowerCase()} o ${labels.title.toLowerCase()}...`}
                className="flex-1 px-3 py-3 bg-transparent focus:outline-none text-lg"
              />
              <div className="flex items-center pr-2 gap-1">
                {searchQuery && (
                  <button 
                    onClick={() => setSearchQuery('')}
                    className="p-1.5 hover:bg-gray-200 rounded-full text-gray-400"
                  >
                    <X size={16} />
                  </button>
                )}
                <button 
                  onClick={() => setShowAdvancedSearch(!showAdvancedSearch)}
                  className={`p-1.5 hover:bg-gray-200 rounded-full transition-all ${showAdvancedSearch ? 'bg-primary-50 text-primary-600 rotate-180' : 'text-gray-400'}`}
                >
                  <ChevronDown size={20} />
                </button>
              </div>

              {/* Panel de Búsqueda Avanzada */}
              {showAdvancedSearch && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl border border-gray-100 p-6 z-50 animate-in fade-in zoom-in-95 duration-200">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">¿Qué?</label>
                        <input type="text" placeholder="Palabras clave en el servicio" className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-primary-500 text-sm" />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">Cliente / Propietario</label>
                        <input type="text" placeholder="Nombre del cliente" className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-primary-500 text-sm" />
                      </div>
                    </div>
                    <div className="space-y-4">
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">{labels.car}</label>
                        <input type="text" placeholder={labels.placeholderCar} className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-primary-500 text-sm" />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">Rango de Fechas</label>
                        <div className="flex items-center gap-2">
                          <input type="date" className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm" />
                          <span className="text-gray-400">-</span>
                          <input type="date" className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm" />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-end gap-3 mt-8 pt-6 border-t border-gray-100">
                    <button onClick={() => setShowAdvancedSearch(false)} className="px-6 py-2 text-sm font-bold text-gray-500 hover:bg-gray-50 rounded-xl transition-colors">Restablecer</button>
                    <button onClick={() => setShowAdvancedSearch(false)} className="px-8 py-2 bg-primary-600 text-white text-sm font-bold rounded-xl shadow-lg shadow-primary-500/20 hover:bg-primary-700 transition-all">Buscar</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-4 animate-in slide-in-from-left-4 duration-300">
              <div className="p-2 bg-primary-50 rounded-lg text-primary-600">
                <CalendarIcon size={24} />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900 capitalize">
                  {viewMode === 'year' 
                    ? format(currentDate, 'yyyy', { locale: es }) 
                    : format(currentDate, viewMode === 'month' ? 'MMMM yyyy' : 'dd MMMM yyyy', { locale: es })}
                </h1>
                <p className="text-sm text-gray-500">{labels.systemName}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Lupa de búsqueda */}
              <button 
                onClick={() => setIsSearching(true)}
                className="p-2.5 text-gray-500 hover:bg-gray-100 rounded-xl transition-all hover:text-primary-600"
                title="Buscar citas"
              >
                <Search size={22} />
              </button>

              <div className="h-8 w-px bg-gray-200 mx-1"></div>

              {/* Selector de Vista */}
              <div className="flex items-center bg-gray-100 p-1 rounded-xl border border-gray-200 shadow-inner">
                {[
                  { id: 'year', label: 'Año' },
                  { id: 'month', label: 'Mes' },
                  { id: 'week', label: 'Semana' },
                  { id: 'day', label: 'Día' },
                  { id: 'agenda', label: 'Agenda' }
                ].map(v => (
                  <button 
                    key={v.id}
                    onClick={() => setViewMode(v.id)}
                    className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${viewMode === v.id ? 'bg-white text-primary-600 shadow-sm scale-105' : 'text-gray-500 hover:text-gray-700'}`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>

              <div className="h-8 w-px bg-gray-200 mx-1"></div>

              <button onClick={handleToday} className="px-4 py-2 text-sm font-bold text-gray-700 bg-white hover:bg-gray-50 rounded-lg border border-gray-200 transition-colors shadow-sm">Hoy</button>
              <div className="flex items-center bg-white rounded-lg border border-gray-200 p-1 shadow-sm">
                <button onClick={handlePrev} className="p-1.5 hover:bg-gray-50 rounded-md text-gray-600 transition-all"><ChevronLeft size={20} /></button>
                <button onClick={handleNext} className="p-1.5 hover:bg-gray-50 rounded-md text-gray-600 transition-all"><ChevronRight size={20} /></button>
              </div>
              <button onClick={() => openAddModal(new Date())} title={labels.newCita} className="flex items-center justify-center p-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl shadow-lg shadow-primary-500/30 transition-all active:scale-95">
                <Plus size={22} strokeWidth={3} />
              </button>
            </div>
          </>
        )}
      </div>

      <div className="flex-1 min-h-0">
        {viewMode === 'year' && renderYearView()}
        {viewMode === 'month' && renderMonthView()}
        {viewMode === 'week' && renderWeekView()}
        {viewMode === 'day' && renderDayView()}
        {viewMode === 'agenda' && renderAgendaView()}
      </div>

      {/* Modal de Nueva/Editar Cita */}
      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden animate-in zoom-in-95 duration-300 max-h-[90vh] flex flex-col">
            <div className="bg-primary-600 p-6 flex justify-between items-center text-white shrink-0">
              <div>
                <h2 className="text-xl font-black">{editingReservation ? 'Detalles' : labels.newCita}</h2>
                <p className="text-primary-100 text-xs font-bold uppercase tracking-widest mt-1">
                  {format(selectedDate, "EEEE d 'de' MMMM", { locale: es })}
                </p>
              </div>
              <button onClick={() => setShowModal(false)} className="p-2 hover:bg-white/20 rounded-full transition-colors"><X size={24} /></button>
            </div>
            
            <form onSubmit={handleSubmit} className="flex flex-col overflow-hidden">
              <div className="p-8 space-y-6 overflow-y-auto flex-1">
                {/* Título del Servicio */}
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">{labels.title}</label>
                  <input 
                    required 
                    type="text" 
                    value={formData.title} 
                    onChange={(e) => setFormData({...formData, title: e.target.value})} 
                    className="w-full px-5 py-3 bg-gray-50 border border-gray-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all font-bold text-gray-900"
                    placeholder={labels.placeholderTitle}
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Datos del Cliente */}
                  <div className="space-y-4">
                    <div>
                      <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">{labels.client}</label>
                      <div className="relative">
                        <User className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                        <input required type="text" value={formData.client} onChange={(e) => setFormData({...formData, client: e.target.value})} className="w-full pl-12 pr-5 py-3 bg-gray-50 border border-gray-200 rounded-2xl focus:outline-none focus:border-primary-500 transition-all" placeholder={labels.placeholderClient} />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">{labels.phone}</label>
                      <div className="relative">
                        <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                        <input type="text" value={formData.phone} onChange={(e) => setFormData({...formData, phone: e.target.value})} className="w-full pl-12 pr-5 py-3 bg-gray-50 border border-gray-200 rounded-2xl focus:outline-none focus:border-primary-500 transition-all" placeholder="WhatsApp o fijo" />
                      </div>
                    </div>
                  </div>

                  {/* Datos del Vehículo / Mesa */}
                  <div className="space-y-4">
                    <div>
                      <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">{labels.car}</label>
                      {labels.car === 'Mesa / Salón' ? (
                        <div className="flex flex-wrap gap-2 p-3 bg-gray-50 border border-gray-200 rounded-2xl min-h-[50px]">
                          {mesas.map(m => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                const ids = formData.mesaIds || []
                                if (ids.includes(m.id)) {
                                  setFormData({ ...formData, mesaIds: ids.filter(id => id !== m.id) })
                                } else {
                                  setFormData({ ...formData, mesaIds: [...ids, m.id] })
                                }
                              }}
                              className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-all ${
                                (formData.mesaIds || []).includes(m.id)
                                  ? 'bg-primary-500 text-white border-primary-500'
                                  : 'bg-white text-gray-600 border-gray-200 hover:border-primary-300'
                              }`}
                            >
                              Mesa {m.numero}
                            </button>
                          ))}
                          {mesas.length === 0 && (
                            <span className="text-xs text-gray-400 py-1.5 w-full text-center">No hay mesas configuradas</span>
                          )}
                        </div>
                      ) : (
                        <div className="relative">
                          <BusinessIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                          <input required type="text" value={formData.car} onChange={(e) => setFormData({...formData, car: e.target.value})} className="w-full pl-12 pr-5 py-3 bg-gray-50 border border-gray-200 rounded-2xl focus:outline-none focus:border-primary-500 transition-all" placeholder={labels.placeholderCar} />
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Hora</label>
                        <div className="relative">
                          <Clock className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                          <input required type="time" value={formData.time} onChange={(e) => setFormData({...formData, time: e.target.value})} className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl focus:outline-none focus:border-primary-500 transition-all text-sm" />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Duración (minutos)</label>
                        <input 
                          type="number" 
                          min="1"
                          value={formData.duration} 
                          onChange={(e) => setFormData({...formData, duration: e.target.value})} 
                          className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl focus:outline-none focus:border-primary-500 transition-all text-sm" 
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Notas y Estado */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {/* Tienda (Solo visible en vista global 'all') */}
                  {currentLocation?.id === 'all' && (
                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Tienda / Local</label>
                      <select
                        required
                        value={formData.almacenId}
                        onChange={(e) => setFormData({...formData, almacenId: e.target.value})}
                        className="w-full px-5 py-3 bg-gray-50 border border-gray-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all font-medium text-gray-700"
                      >
                        <option value="">Selecciona una tienda</option>
                        {locations?.filter(loc => loc.id !== 'all').map(loc => (
                          <option key={loc.id} value={loc.id}>{loc.name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Notas Adicionales</label>
                    <textarea value={formData.notes} onChange={(e) => setFormData({...formData, notes: e.target.value})} className="w-full px-5 py-3 bg-gray-50 border border-gray-200 rounded-2xl focus:outline-none focus:border-primary-500 transition-all min-h-[100px] resize-none text-sm" placeholder="Detalles específicos del problema o repuestos necesarios..."></textarea>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-4">Estado Actual</label>
                    <div className="space-y-3">
                      {[
                        { id: 'pending', label: 'Pendiente', color: 'orange' },
                        { id: 'confirmed', label: 'Confirmada', color: 'green' }
                      ].map(s => (
                        <label key={s.id} className={`flex items-center gap-3 p-3 rounded-2xl border cursor-pointer transition-all ${formData.status === s.id ? `bg-${s.color}-50 border-${s.color}-200 ring-2 ring-${s.color}-500/10` : 'bg-white border-gray-100 hover:border-gray-200'}`}>
                          <input type="radio" name="status" checked={formData.status === s.id} onChange={() => setFormData({...formData, status: s.id})} className="hidden" />
                          <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${formData.status === s.id ? `border-${s.color}-500 bg-${s.color}-500` : 'border-gray-300'}`}>
                            {formData.status === s.id && <Check size={10} className="text-white" />}
                          </div>
                          <span className={`text-sm font-bold ${formData.status === s.id ? `text-${s.color}-700` : 'text-gray-500'}`}>{s.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4 p-6 border-t border-gray-100 bg-gray-50/50 shrink-0">
                {editingReservation && (
                  <button type="button" onClick={() => handleDelete(editingReservation.id)} className="p-3.5 text-red-500 hover:bg-red-50 rounded-2xl transition-all border border-transparent hover:border-red-100" title="Eliminar cita"><Trash2 size={24} /></button>
                )}
                <div className="flex-1"></div>
                <button type="button" onClick={() => setShowModal(false)} className="px-8 py-3.5 text-sm font-bold text-gray-500 hover:bg-gray-50 rounded-2xl transition-all border border-gray-200">Cancelar</button>
                <button type="submit" className="px-10 py-3.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-black rounded-2xl shadow-xl shadow-primary-500/30 transition-all hover:scale-[1.02] active:scale-95">{editingReservation ? 'Guardar Cambios' : labels.newCita}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default Calendario
