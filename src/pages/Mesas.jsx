import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  LayoutDashboard, 
  Users, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Plus, 
  Search,
  ChevronRight,
  Coffee,
  UtensilsCrossed,
  GlassWater,
  X,
  Edit2,
  Trash2,
  Save,
  ChevronDown,
  Info,
  ShoppingCart,
  Image,
  Minus,
  Bell,
  Loader2
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCurrency } from '../contexts/CurrencyContext';
import { useAppLocation } from '../contexts/LocationContext';
import { getProductos, saveVenta, updateProducto, getStockAlmacen, updateStockAlmacen, getAlmacenes, getReservas, updateReserva, listenToMesas, updateMesasState, listenToCuartos, updateCuartosState, listenToProductos, listenToStockAlmacen } from '../utils/firebaseUtils';
import { increment } from 'firebase/firestore';
import { getCurrentDateSync } from '../utils/dateUtils';

const Mesas = ({ mode = 'mesas' } = {}) => {
  const isCuartos = mode === 'cuartos';
  const unitLabel = isCuartos ? 'Cuarto' : 'Mesa';
  const unitLabelPlural = isCuartos ? 'Cuartos' : 'Mesas';
  const pageTitle = isCuartos ? 'Gestión de Cuartos' : 'Gestión de Mesas';
  const persistState = isCuartos ? updateCuartosState : updateMesasState;
  const listenState = isCuartos ? listenToCuartos : listenToMesas;
  const { companyId, user } = useAuth();
  const { formatCurrency } = useCurrency();
  const { currentLocation } = useAppLocation();
  
  const [activeTab, setActiveTab] = useState('piso1');
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showConfirmOpenModal, setShowConfirmOpenModal] = useState(false);
  const [showUnirMesaModal, setShowUnirMesaModal] = useState(false);
  const [mesasParaUnir, setMesasParaUnir] = useState([]);
  const [showOrderPanel, setShowOrderPanel] = useState(false);
  const [showOcupadaOptionsModal, setShowOcupadaOptionsModal] = useState(false);
  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [showCobrarModal, setShowCobrarModal] = useState(false);
  const [cobrarFormData, setCobrarFormData] = useState({
    tipoComprobante: 'NOTA VENTA',
    formaPago: 'Efectivo',
    cliente: 'Cliente General',
    documentoCliente: ''
  });
  const [isProcessingPago, setIsProcessingPago] = useState(false);
  const [searchingDoc, setSearchingDoc] = useState(false);

  const [activeStat, setActiveStat] = useState(null);
  const statsRef = useRef(null);
  const toggleStat = (key) => setActiveStat(prev => prev === key ? null : key);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (statsRef.current && !statsRef.current.contains(event.target)) {
        setActiveStat(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const consultarDocumento = async (docVal = cobrarFormData.documentoCliente) => {
    if (!docVal) return;
    
    setSearchingDoc(true);
    try {
      const type = docVal.length === 11 ? 'ruc' : (docVal.length === 8 ? 'dni' : null);
      if (!type) {
        alert('Ingrese un DNI de 8 dígitos o un RUC de 11 dígitos válido para consultar');
        return;
      }

      const response = await fetch(`https://apiperu.dev/api/${type}`, {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'Authorization': 'Bearer e0003ee21ae096ae2ba0a34b2226fd7eb7d0a3bc89b868b3ab53e16e12be9ba9'
        },
        body: JSON.stringify({ [type]: docVal })
      });

      const data = await response.json();
      if (data.success && data.data) {
        const d = data.data;
        const name = type === 'ruc' 
          ? (d.nombre_o_razon_social || d.razon_social || '') 
          : `${d.nombres || ''} ${d.apellido_paterno || ''} ${d.apellido_materno || ''}`.trim();
          
        setCobrarFormData(prev => ({
          ...prev,
          cliente: name
        }));
      } else {
        alert('No se encontraron datos para este documento.');
      }
    } catch (err) {
      console.error('Error fetching document details:', err);
      alert('Error al consultar el documento. Revisa tu conexión.');
    } finally {
      setSearchingDoc(false);
    }
  };

  const [viewingCart, setViewingCart] = useState(false);
  const [selectedMesa, setSelectedMesa] = useState(null);
  const [mesaActual, setMesaActual] = useState(null);
  const [editingMesa, setEditingMesa] = useState(null);
  
  // Products state
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [activeCategory, setActiveCategory] = useState('Todos');
  const [almacenes, setAlmacenes] = useState([]);
  const [stocksAlmacen, setStocksAlmacen] = useState([]);
  const [selectedStoreFilter, setSelectedStoreFilter] = useState('all');

  useEffect(() => {
    if (!companyId) return undefined

    let prods = []
    let stocksData = []

    const applyCatalog = () => {
      setProductos(prods || [])
      setStocksAlmacen(stocksData || [])
      const uniqueCategories = ['Todos', ...new Set((prods || []).map(p => p.categoria || 'Otros').filter(Boolean))]
      setCategorias(uniqueCategories)
    }

    const unsubP = listenToProductos(companyId, (list) => {
      prods = list || []
      applyCatalog()
    })
    const unsubS = listenToStockAlmacen(companyId, (list) => {
      stocksData = list || []
      applyCatalog()
    })

    getAlmacenes(companyId)
      .then((list) => setAlmacenes(list || []))
      .catch((error) => console.error('Error loading almacenes:', error))

    return () => {
      try { unsubP() } catch (_) {}
      try { unsubS() } catch (_) {}
    }
  }, [companyId])

  useEffect(() => {
    if (currentLocation && currentLocation.id !== 'all') {
      setSelectedStoreFilter(currentLocation.id);
    } else {
      setSelectedStoreFilter('all');
    }
  }, [currentLocation]);

  const [reservasDia, setReservasDia] = useState([]);

  useEffect(() => {
    const loadReservas = async () => {
      if (!companyId) return;
      try {
        const reservas = await getReservas(companyId);
        const hoy = new Date().toISOString().split('T')[0];
        const reservasHoy = reservas.filter(r => 
          r.date === hoy && 
          r.status !== 'cancelled' && 
          r.mesaIds && 
          r.mesaIds.length > 0 &&
          (!currentLocation || currentLocation.id === 'all' || r.almacenId === currentLocation.id)
        );
        setReservasDia(reservasHoy);
      } catch (error) {
        console.error('Error loading reservas:', error);
      }
    };
    loadReservas();
    const interval = setInterval(loadReservas, 60000); // Recargar reservas cada minuto
    return () => clearInterval(interval);
  }, [companyId, currentLocation]);

  const getStorageKey = () => `cubic_${isCuartos ? 'cuartos' : 'mesas'}_${currentLocation?.id || 'all'}`;

  // Primera vez: sin unidades. Solo aparecen las que el local registre.
  const getDefaultMesas = () => [];

  // Old hardcoded demo seed (125.50 / 240 / 450 / 45) — wipe if still persisted (solo mesas)
  const isLegacyDemoMesas = (list) => {
    if (isCuartos) return false;
    if (!Array.isArray(list) || list.length < 6) return false;
    const byId = Object.fromEntries(list.map((m) => [m.id, m]));
    return (
      byId[1]?.total === 125.5 &&
      byId[4]?.total === 240 &&
      byId[6]?.total === 450 &&
      (byId[9]?.total === 45 || byId[9]?.total === 45.0)
    );
  };

  const applyMesasState = (list) => {
    const cleaned = isLegacyDemoMesas(list) ? getDefaultMesas() : (Array.isArray(list) ? list : []);
    isRemoteUpdate.current = cleaned.length > 0;
    setMesas(cleaned);
    if (isLegacyDemoMesas(list)) {
      persistState(companyId, currentLocation?.id, []);
    }
  };

  const isRemoteUpdate = useRef(false);

  const [mesas, setMesas] = useState([]);

  useEffect(() => {
    if (!companyId) return;
    const unsubscribe = listenState(companyId, currentLocation?.id, (mesasData) => {
      if (Array.isArray(mesasData) && mesasData.length && !isLegacyDemoMesas(mesasData)) {
        applyMesasState(mesasData);
      } else if (isLegacyDemoMesas(mesasData)) {
        isRemoteUpdate.current = false;
        setMesas([]);
        persistState(companyId, currentLocation?.id, []);
      } else {
        isRemoteUpdate.current = false;
      }
    });
    return () => unsubscribe();
  }, [companyId, currentLocation?.id, isCuartos]);

  useEffect(() => {
    if (mesas.length > 0) {
      if (isRemoteUpdate.current) {
        isRemoteUpdate.current = false;
        return;
      }
      persistState(companyId, currentLocation?.id, mesas);
      // Legacy backup to avoid complete loss if offline
      localStorage.setItem(getStorageKey(), JSON.stringify(mesas));
    }
  }, [mesas, companyId, currentLocation?.id, isCuartos]);

  const [formData, setFormData] = useState({
    numero: '',
    capacidad: 4,
    zona: 'piso1',
    estado: 'libre'
  });

  // Actualización automática del estado de las mesas según reservas
  useEffect(() => {
    if (reservasDia.length === 0 || mesas.length === 0) return;

    const interval = setInterval(() => {
      const now = new Date();
      const currentMinutes = now.getHours() * 60 + now.getMinutes();

      setMesas(prevMesas => {
        let nuevasMesas = [...prevMesas];
        let changed = false;

        const completedReservations = JSON.parse(localStorage.getItem('cubic_completed_reservations') || '[]');

        // Liberar mesas si su reserva fue completada (por ejemplo, desde otro dispositivo)
        nuevasMesas = nuevasMesas.map(mesa => {
          if (mesa.estado === 'ocupada' && mesa.reservaId) {
            const reserva = reservasDia.find(r => r.id === mesa.reservaId);
            if ((reserva && reserva.completed) || completedReservations.includes(mesa.reservaId)) {
              changed = true;
              return { 
                ...mesa, 
                estado: 'libre', 
                comensales: 0, 
                tiempo: '', 
                pedidos: 0, 
                total: 0, 
                items: [], 
                atendidoPor: null, 
                mesaPrincipal: null, 
                reservaId: null 
              };
            }
          }
          return mesa;
        });

        reservasDia.forEach(res => {
          if (!res.time) return;
          if (res.completed || completedReservations.includes(res.id)) return;
          const [h, m] = res.time.split(':').map(Number);
          const resMinutes = h * 60 + m;

          const mesaIds = res.mesaIds || [];
          if (mesaIds.length === 0) return;

          // Faltan 60 min o menos -> Reservada
          if (resMinutes > currentMinutes && (resMinutes - currentMinutes) <= 60) {
            mesaIds.forEach(mId => {
              const mesaIndex = nuevasMesas.findIndex(m => m.id === mId);
              if (mesaIndex !== -1 && nuevasMesas[mesaIndex].estado === 'libre') {
                nuevasMesas[mesaIndex] = { ...nuevasMesas[mesaIndex], estado: 'reservada', tiempo: res.time };
                changed = true;
              }
            });
          }

          const durationStr = typeof res.duration === 'string' ? res.duration : String(res.duration || '60');
          const durationMins = durationStr.includes('h') ? parseInt(durationStr) * 60 : parseInt(durationStr.replace(/[^0-9]/g, '') || '60');
          const endMinutes = resMinutes + durationMins;

          // Llegó la hora (y hasta 2 horas después de finalizar) -> Ocupada (si no ha sido tomada manual o cancelada)
          if (currentMinutes >= resMinutes && currentMinutes <= endMinutes + 120) {
            const principalId = mesaIds[0];
            
            const numMesas = mesaIds.length;
            const comensalesReserva = numMesas > 0 ? 4 + ((numMesas - 1) * 2) : 4;

            mesaIds.forEach(mId => {
              const mesaIndex = nuevasMesas.findIndex(m => m.id === mId);
              if (mesaIndex !== -1) {
                const mesa = nuevasMesas[mesaIndex];
                if (mesa.estado === 'libre' || mesa.estado === 'reservada') {
                  if (mId === principalId) {
                    nuevasMesas[mesaIndex] = {
                      ...mesa,
                      estado: 'ocupada',
                      comensales: comensalesReserva,
                      tiempo: res.time,
                      pedidos: 0,
                      total: 0,
                      items: [],
                      atendidoPor: 'Reserva',
                      reservaId: res.id
                    };
                  } else {
                    nuevasMesas[mesaIndex] = {
                      ...mesa,
                      estado: 'ocupada',
                      mesaPrincipal: principalId,
                      items: [],
                      total: 0,
                      pedidos: 0,
                      comensales: 0,
                      reservaId: res.id
                    };
                  }
                  changed = true;
                }
              }
            });
          }
        });

        return changed ? nuevasMesas : prevMesas;
      });
    }, 10000); // Check every 10 seconds para que se sienta reactivo

    return () => clearInterval(interval);
  }, [reservasDia]);

  const stats = {
    total: mesas.length,
    libres: mesas.filter(m => m.estado === 'libre').length,
    ocupadas: mesas.filter(m => m.estado === 'ocupada').length,
    reservadas: mesas.filter(m => m.estado === 'reservada').length,
  };

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const alertasPorReserva = reservasDia.map(res => {
    if (!res.time || !res.mesaIds || res.mesaIds.length === 0) return null;
    const completedReservations = JSON.parse(localStorage.getItem('cubic_completed_reservations') || '[]');
    if (res.completed || completedReservations.includes(res.id)) return null;

    const [h, m] = res.time.split(':').map(Number);
    const resMinutes = h * 60 + m;
    const durationStr = typeof res.duration === 'string' ? res.duration : String(res.duration || '60');
    const durationMins = durationStr.includes('h') ? parseInt(durationStr) * 60 : parseInt(durationStr.replace(/[^0-9]/g, '') || '60');
    const endMinutes = resMinutes + durationMins;
    
    if (currentMinutes < endMinutes) return null;
    
    const mesasOcupadas = mesas.filter(m => res.mesaIds.includes(m.id) && m.estado === 'ocupada');
    if (mesasOcupadas.length === 0) return null;
    
    const numerosMesas = mesasOcupadas.map(m => m.numero);
    let mesasTexto = '';
    if (numerosMesas.length === 1) {
      mesasTexto = numerosMesas[0];
    } else if (numerosMesas.length === 2) {
      mesasTexto = numerosMesas.join(' y ');
    } else {
      mesasTexto = numerosMesas.slice(0, -1).join(', ') + ' y ' + numerosMesas[numerosMesas.length - 1];
    }
    
    const mesaPrincipal = mesasOcupadas.find(m => m.id === res.mesaIds[0]) || mesasOcupadas[0];

    return {
      id: res.id,
      mesasTexto,
      mesaPrincipal
    };
  }).filter(Boolean);

  const handleOpenModal = (mesa = null) => {
    if (mesa) {
      setEditingMesa(mesa);
      setFormData({
        numero: mesa.numero,
        capacidad: mesa.capacidad,
        zona: mesa.zona,
        estado: mesa.estado
      });
    } else {
      setEditingMesa(null);
      setFormData({
        numero: (mesas.length + 1).toString(),
        capacidad: 4,
        zona: activeTab,
        estado: 'libre'
      });
    }
    setShowModal(true);
  };

  const persistMesas = (next) => {
    isRemoteUpdate.current = true;
    setMesas(next);
    const locId = currentLocation?.id && currentLocation.id !== 'all' ? currentLocation.id : undefined;
    persistState(companyId, locId, next);
    try {
      localStorage.setItem(`cubic_${isCuartos ? 'cuartos' : 'mesas'}_${locId || 'all'}`, JSON.stringify(next));
    } catch (_) { /* ignore */ }
  };

  const handleSaveMesa = (e) => {
    e.preventDefault();
    let next;
    if (editingMesa) {
      next = mesas.map(m => m.id === editingMesa.id ? { ...m, ...formData } : m);
    } else {
      next = [...mesas, {
        id: Date.now(),
        ...formData,
        comensales: 0,
        tiempo: '',
        pedidos: 0,
        total: 0
      }];
    }
    persistMesas(next);
    setShowModal(false);
  };

  const handleDeleteMesa = (id) => {
    if (window.confirm(`¿Eliminar este ${unitLabel.toLowerCase()}?`)) {
      persistMesas(mesas.filter(m => m.id !== id));
      setShowDetailsModal(false);
    }
  };

  const handleAbrirCuenta = (mesa) => {
    let stayPatch = { tiempo: '1 min' };
    if (isCuartos) {
      const raw = window.prompt('¿Cuántas horas se quedará el huésped? (ej: 1, 3, 12 o 24)', '1');
      if (raw === null) return;
      const hours = Math.max(1, Number(String(raw).replace(',', '.')) || 1);
      const now = Date.now();
      const stayMs = hours * 60 * 60 * 1000;
      stayPatch = {
        tiempo: hours === 1 ? '1 h' : `${hours} h`,
        stayLabel: hours === 1 ? '1 h' : `${hours} h`,
        ocupadaAt: now,
        stayMs,
        stayUntil: now + stayMs
      };
    }
    const nuevaMesa = { 
      ...mesa, 
      estado: 'ocupada', 
      comensales: mesa.capacidad, 
      ...stayPatch,
      pedidos: 0,
      total: 0,
      items: [],
      atendidoPor: user?.name || user?.displayName || user?.email || 'Usuario'
    };
    setMesas(mesas.map(m => m.id === mesa.id ? nuevaMesa : m));
    setMesaActual(nuevaMesa);
    setViewingCart(false);
    setShowOrderPanel(true);
  };

  const handleCloseOrderPanel = () => {
    if (mesaActual && mesaActual.pedidos === 0) {
      if (mesaActual.reservaId) {
        updateReserva(mesaActual.reservaId, { completed: true }).catch(console.error);
        const comp = JSON.parse(localStorage.getItem('cubic_completed_reservations') || '[]');
        if (!comp.includes(mesaActual.reservaId)) {
          comp.push(mesaActual.reservaId);
          localStorage.setItem('cubic_completed_reservations', JSON.stringify(comp));
        }
      }
      setMesas(mesas.map(m => m.id === mesaActual.id ? { 
        ...m, 
        estado: 'libre', 
        comensales: 0, 
        tiempo: '',
        pedidos: 0,
        total: 0,
        items: [],
        atendidoPor: null,
        reservaId: null
      } : m));
    }
    setShowOrderPanel(false);
  };

  /** Confirmar pedido = enviar a cocina/preparación (el cobro sigue siendo al final en Mesas). */
  const handleEnviarACocina = () => {
    if (!mesaActual || !mesaActual.items?.length) {
      handleCloseOrderPanel();
      return;
    }

    const ahora = new Date().toISOString();
    const itemsEnviados = mesaActual.items.map((item) => ({
      ...item,
      estadoPrep: item.estadoPrep === 'listo' ? 'listo' : 'pendiente',
      enviadoACocinaAt: item.enviadoACocinaAt || ahora
    }));

    const mesaActualizada = {
      ...mesaActual,
      estado: 'ocupada',
      items: itemsEnviados
    };

    const nextMesas = mesas.map((m) => (m.id === mesaActual.id ? mesaActualizada : m));
    setMesaActual(mesaActualizada);
    setMesas(nextMesas);
    setShowOrderPanel(false);

    const locId = currentLocation?.id === 'all' ? null : currentLocation?.id;
    persistState(companyId, locId, nextMesas).catch(console.error);
  };

  const handleCerrarMesa = (mesa) => {
    if (window.confirm(`¿Cerrar cuenta y liberar ${unitLabel.toLowerCase()}?`)) {
      if (mesa.reservaId) {
        updateReserva(mesa.reservaId, { completed: true }).catch(console.error);
        const comp = JSON.parse(localStorage.getItem('cubic_completed_reservations') || '[]');
        if (!comp.includes(mesa.reservaId)) {
          comp.push(mesa.reservaId);
          localStorage.setItem('cubic_completed_reservations', JSON.stringify(comp));
        }
      }
      setMesas(mesas.map(m => {
        if (m.id === mesa.id || m.mesaPrincipal === mesa.id) {
          return { 
            ...m, 
            estado: 'libre', 
            comensales: 0, 
            tiempo: '',
            pedidos: 0,
            total: 0,
            items: [],
            mesaPrincipal: null,
            reservaId: null
          };
        }
        return m;
      }));
      setShowDetailsModal(false);
    }
  };

  const handleUnirMesas = () => {
    const destino = selectedMesa;
    const origenesIds = mesasParaUnir;
    if (origenesIds.length === 0) return;

    let nuevosItemsDestino = [...(destino.items || [])];
    
    const origenes = mesas.filter(m => origenesIds.includes(m.id));

    origenes.forEach(origen => {
      if (origen.items && origen.items.length > 0) {
        origen.items.forEach(itemOrigen => {
          const itemExistente = nuevosItemsDestino.find(i => i.id === itemOrigen.id);
          if (itemExistente) {
            itemExistente.cantidad += itemOrigen.cantidad;
            itemExistente.subtotal += itemOrigen.subtotal;
          } else {
            nuevosItemsDestino.push({...itemOrigen});
          }
        });
      }
    });

    const nuevoTotal = nuevosItemsDestino.reduce((sum, item) => sum + item.subtotal, 0);
    const nuevosPedidos = nuevosItemsDestino.reduce((sum, item) => sum + item.cantidad, 0);
    
    const numeroTotalMesas = origenes.length + 1;
    const capacidadRealUnida = 4 + ((numeroTotalMesas - 1) * 2);

    setMesas(mesas.map(m => {
      if (m.id === destino.id) {
        return {
          ...m,
          estado: 'ocupada',
          items: nuevosItemsDestino,
          total: nuevoTotal,
          pedidos: nuevosPedidos,
          comensales: capacidadRealUnida,
          atendidoPor: m.atendidoPor || user?.name || user?.displayName || user?.email || 'Usuario'
        };
      }
      if (origenesIds.includes(m.id)) {
        return {
          ...m,
          estado: 'ocupada', // La marcamos ocupada visualmente, pero dependiente
          mesaPrincipal: destino.id,
          items: [],
          total: 0,
          pedidos: 0,
          comensales: 0
        };
      }
      return m;
    }));
    
    setShowUnirMesaModal(false);
    setMesasParaUnir([]);
  };

  const toggleMesaUnir = (id) => {
    if (mesasParaUnir.includes(id)) {
      setMesasParaUnir(mesasParaUnir.filter(mId => mId !== id));
    } else {
      setMesasParaUnir([...mesasParaUnir, id]);
    }
  };

  const handleViewDetails = (mesa) => {
    if (mesa.mesaPrincipal) {
      const principal = mesas.find(m => m.id === mesa.mesaPrincipal);
      if (principal) {
        setSelectedMesa(principal);
        setMesaActual(principal);
        setShowOcupadaOptionsModal(true);
        return;
      }
    }
    
    setSelectedMesa(mesa);
    if (mesa.estado === 'ocupada') {
      setMesaActual(mesa);
      setShowOcupadaOptionsModal(true);
    } else {
      setShowDetailsModal(true);
    }
  };

  const handleQuitarProductoAMesa = (productoId, e) => {
    if (e) e.stopPropagation();
    if (!mesaActual) return;
    
    let nuevosItems = [...(mesaActual.items || [])];
    const itemExistente = nuevosItems.find(i => i.id === productoId);
    
    if (itemExistente) {
      if (itemExistente.cantidad > 1) {
        const precioUnitario = itemExistente.subtotal / itemExistente.cantidad;
        itemExistente.cantidad -= 1;
        itemExistente.subtotal -= precioUnitario;
      } else {
        nuevosItems = nuevosItems.filter(i => i.id !== productoId);
      }
    }

    const nuevoTotal = nuevosItems.reduce((sum, item) => sum + item.subtotal, 0);
    const nuevosPedidos = nuevosItems.reduce((sum, item) => sum + item.cantidad, 0);

    const mesaActualizada = {
      ...mesaActual,
      items: nuevosItems,
      total: nuevoTotal,
      pedidos: nuevosPedidos
    };

    setMesaActual(mesaActualizada);
    setMesas(mesas.map(m => m.id === mesaActual.id ? mesaActualizada : m));
  };

  const handleAgregarProductoAMesa = (producto, e) => {
    if (e) e.stopPropagation();

    if (currentLocation?.id === 'all' && selectedStoreFilter === 'all') {
      alert('Por favor, selecciona una tienda específica en el filtro de arriba antes de agregar productos a la mesa.');
      return;
    }

    if (!mesaActual) return;
    const precio = producto.precio || producto.presentaciones?.[0]?.precioVenta || 0;
    
    const nuevosItems = [...(mesaActual.items || [])];
    const itemExistente = nuevosItems.find(i => i.id === producto.id);
    
    if (itemExistente) {
      itemExistente.cantidad += 1;
      itemExistente.subtotal += precio;
    } else {
      nuevosItems.push({
        id: producto.id,
        nombre: producto.nombre,
        precio: precio,
        cantidad: 1,
        subtotal: precio,
        imagen: producto.imagenes?.[0]?.preview || producto.imagenes?.[0] || null,
        almacenId: producto.almacenIdAUsar || 'PRINCIPAL'
      });
    }

    const nuevoTotal = nuevosItems.reduce((sum, item) => sum + item.subtotal, 0);
    const nuevosPedidos = nuevosItems.reduce((sum, item) => sum + item.cantidad, 0);

    const mesaActualizada = {
      ...mesaActual,
      items: nuevosItems,
      total: nuevoTotal,
      pedidos: nuevosPedidos
    };

    setMesaActual(mesaActualizada);
    setMesas(mesas.map(m => m.id === mesaActual.id ? mesaActualizada : m));
  };

  const filteredMesas = mesas
    .filter(m => m.zona === activeTab)
    .filter(m => m.numero.toLowerCase().includes(searchTerm.toLowerCase()));

  const getStatusColor = (estado) => {
    switch (estado) {
      case 'libre': return 'bg-emerald-500';
      case 'ocupada': return 'bg-rose-500';
      case 'reservada': return 'bg-amber-500';
      default: return 'bg-slate-400';
    }
  };

  const getStatusBg = (estado) => {
    switch (estado) {
      case 'libre': return 'bg-emerald-50/50 border-emerald-100';
      case 'ocupada': return 'bg-rose-50/50 border-rose-100';
      case 'reservada': return 'bg-amber-50/50 border-amber-100';
      default: return 'bg-slate-50 border-slate-100';
    }
  };

  if (!currentLocation || currentLocation.id === 'all') {
    return (
      <div className="flex flex-col items-center justify-center h-[calc(100vh-100px)] animate-in fade-in duration-500 p-4">
        <div className="bg-white p-8 rounded-3xl shadow-xl border border-slate-100 max-w-md text-center">
          <div className="w-24 h-24 bg-primary-50 rounded-full flex items-center justify-center mx-auto mb-6">
            <LayoutDashboard className="text-primary-500" size={40} />
          </div>
          <h2 className="text-2xl font-black text-slate-800 mb-3">Selecciona un Local</h2>
          <p className="text-slate-500 leading-relaxed">
            Como empresa no es posible gestionar {unitLabelPlural.toLowerCase()} globalmente. Por favor, selecciona un local o sede específica en el menú superior para poder administrarlos.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto animate-in fade-in duration-500 min-h-screen pb-20">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-800 tracking-tight">{pageTitle}</h1>

        </div>
        
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input 
              type="text" 
              placeholder={`Buscar ${unitLabel.toLowerCase()}...`}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all w-full md:w-64 shadow-sm"
            />
          </div>
          <button 
            onClick={() => handleOpenModal()}
            title={`Nuevo ${unitLabel}`}
            className="bg-primary-600 hover:bg-primary-700 text-white p-2.5 rounded-xl flex items-center justify-center transition-all shadow-md shadow-primary-500/20 active:scale-95"
          >
            <Plus size={22} />
          </button>
        </div>
      </div>

      {/* Stats Grid */}
      <div ref={statsRef} className={`apli-${isCuartos ? 'cuartos' : 'mesas'}-stats flex flex-row flex-nowrap items-start justify-between gap-2 mb-6 w-full`}>
        {[
          { key: 'total', label: `Total ${unitLabelPlural}`, value: stats.total, icon: UtensilsCrossed, color: 'text-primary-600', bg: 'bg-primary-50', border: 'border-primary-100' },
          { key: 'libres', label: 'Libres', value: stats.libres, icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-100' },
          { key: 'ocupadas', label: 'Ocupadas', value: stats.ocupadas, icon: Coffee, color: 'text-rose-600', bg: 'bg-rose-50', border: 'border-rose-100' },
          { key: 'reservadas', label: 'Reservadas', value: stats.reservadas, icon: Clock, color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-100' },
        ].map((stat, index, arr) => (
          <div
            key={stat.key}
            className="relative cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              toggleStat(stat.key);
            }}
          >
            {/* Icon and label container */}
            <div className="flex flex-col items-center gap-1 flex-1 min-w-0 text-center">
              <div className={`p-3 rounded-2xl border ${stat.bg} ${stat.border} ${stat.color} shadow-sm hover:shadow-md transition-all`}>
                <stat.icon size={22} />
              </div>
              <span className="text-[10px] font-medium text-gray-500 uppercase tracking-wider">{stat.label}</span>
            </div>
            
            {/* Popover on click */}
            <div className={`absolute top-full ${index === 0 ? 'left-0' : index === arr.length - 1 ? 'right-0' : 'left-1/2 -translate-x-1/2'} mt-2 z-50 transition-opacity duration-200 ${activeStat === stat.key ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
              <div className={`absolute top-0 ${index === 0 ? 'left-5' : index === arr.length - 1 ? 'right-5' : 'left-1/2 -translate-x-1/2'} -mt-1 w-2 h-2 bg-slate-800 rotate-45`}></div>
              <div className="relative bg-slate-800 text-white text-xs rounded-xl px-4 py-2.5 text-center shadow-xl whitespace-nowrap">
                <p className="font-medium text-slate-300 uppercase tracking-wider text-[10px]">{stat.label}</p>
                <p className="text-xl font-bold leading-tight">{stat.value}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Alertas de Cobro por Tiempo */}
      {alertasPorReserva.length > 0 && (
        <div className="mb-6 space-y-3">
          {alertasPorReserva.map(alerta => (
            <div key={alerta.id} className="bg-rose-50 border border-rose-200 p-4 rounded-2xl flex items-center justify-between shadow-sm animate-in fade-in slide-in-from-top-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-rose-100 text-rose-600 rounded-full">
                  <AlertCircle size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-rose-800">¡Tiempo agotado en {unitLabel} {alerta.mesasTexto}!</h3>
                  <p className="text-xs text-rose-600">La reserva en {alerta.mesasTexto.includes('y') || alerta.mesasTexto.includes(',') ? `estos ${unitLabelPlural.toLowerCase()} ha` : `este ${unitLabel.toLowerCase()} ha`} finalizado su tiempo de uso. Proceda a cobrar.</p>
                </div>
              </div>
              <button 
                onClick={() => handleViewDetails(alerta.mesaPrincipal)}
                className="bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-xl text-sm font-bold transition-all shadow-md active:scale-95"
              >
                Ir a Cobrar
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Tabs / Zones */}
      <div className="flex items-center gap-2 mb-6 overflow-x-auto pb-2 scrollbar-hide">
        {[
          { id: 'piso1', label: 'Salón Principal' },
          { id: 'terraza', label: 'Terraza' },
          { id: 'vip', label: 'Zona VIP' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-6 py-2.5 rounded-xl font-bold transition-all whitespace-nowrap uppercase tracking-widest text-[10px] ${
              activeTab === tab.id 
                ? 'bg-primary-600 text-white shadow-lg shadow-primary-500/30' 
                : 'bg-white text-slate-500 hover:text-slate-700 border border-slate-100 shadow-sm'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tables Grid */}
      <div className="apli-mesas-grid grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
        {filteredMesas.map((mesa) => {
          const isJoined = mesa.mesaPrincipal || mesas.some(m => m.mesaPrincipal === mesa.id);
          
          let bgClass = '';
          if (isJoined) {
            bgClass = 'bg-amber-500 border-amber-600 text-white hover:bg-amber-400';
          } else if (mesa.estado === 'ocupada') {
            bgClass = 'bg-primary-700 border-primary-800 text-white hover:bg-primary-600';
          } else {
            // libres y reservadas
            bgClass = 'bg-slate-700 border-slate-800 text-white hover:bg-slate-600';
          }

          return (
            <div 
              key={mesa.id} 
              onClick={() => handleViewDetails(mesa)}
              className={`group p-4 rounded-2xl border shadow-md transition-all duration-300 hover:shadow-xl hover:-translate-y-1 cursor-pointer flex flex-col items-center justify-center h-28 sm:h-36 md:h-40 relative overflow-hidden ${bgClass}`}
            >
              <span className="text-4xl font-black mb-1">
                {mesa.numero}
              </span>
              
              {mesa.mesaPrincipal && (
                <span className="text-[10px] uppercase font-black tracking-widest bg-black/20 px-3 py-1 rounded-full mt-1">
                  Unida a {mesas.find(m => m.id === mesa.mesaPrincipal)?.numero || '?'}
                </span>
              )}
              
              {mesa.estado === 'ocupada' && (
                <div className="absolute bottom-0 left-0 right-0 bg-black/20 py-2 px-3 flex items-center justify-between text-xs font-bold w-full backdrop-blur-sm">
                  <div className="flex items-center gap-1">
                    <span>{mesa.pedidos} Items</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span>{formatCurrency(mesa.total)}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Users size={12} />
                    <span>{mesa.comensales}</span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      

      {/* MODAL: Nueva / Editar Mesa */}
      {showModal && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white rounded-[2rem] w-full max-w-md overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <h2 className="text-xl font-black text-slate-800 uppercase tracking-tight">
                {editingMesa ? `Editar ${unitLabel}` : `Nuevo ${unitLabel}`}
              </h2>
              <button onClick={() => setShowModal(false)} className="p-2 hover:bg-slate-200 rounded-xl transition-colors">
                <X size={24} className="text-slate-400" />
              </button>
            </div>
            
            <form onSubmit={handleSaveMesa} className="p-8 space-y-6">
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Número de {unitLabel}</label>
                <input 
                  type="text" 
                  required
                  value={formData.numero}
                  onChange={(e) => setFormData({...formData, numero: e.target.value})}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary-500 outline-none font-bold text-lg"
                  placeholder="Ej: 10A"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Capacidad</label>
                  <div className="relative">
                    <Users size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input 
                      type="number" 
                      min="1"
                      value={formData.capacidad}
                      onChange={(e) => setFormData({...formData, capacidad: parseInt(e.target.value)})}
                      className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary-500 outline-none font-bold"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Zona / Área</label>
                  <select 
                    value={formData.zona}
                    onChange={(e) => setFormData({...formData, zona: e.target.value})}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary-500 outline-none font-bold"
                  >
                    <option value="piso1">Salón Principal</option>
                    <option value="terraza">Terraza</option>
                    <option value="vip">Zona VIP</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Estado Inicial</label>
                <div className="grid grid-cols-3 gap-3">
                  {['libre', 'ocupada', 'reservada'].map(state => (
                    <button
                      key={state}
                      type="button"
                      onClick={() => setFormData({...formData, estado: state})}
                      className={`py-2 rounded-xl text-[10px] font-black uppercase tracking-widest border-2 transition-all ${
                        formData.estado === state 
                          ? 'border-primary-500 bg-primary-50 text-primary-600' 
                          : 'border-slate-100 text-slate-400'
                      }`}
                    >
                      {state}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-4 pt-4">
                <button 
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-4 bg-slate-100 text-slate-600 rounded-2xl font-black uppercase tracking-widest text-[10px] hover:bg-slate-200 transition-all"
                >
                  Cancelar
                </button>
                <button 
                  type="submit"
                  className="flex-1 py-4 bg-primary-600 text-white rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary-500/30 hover:bg-primary-700 transition-all active:scale-95 flex items-center justify-center gap-2"
                >
                  <Save size={16} />
                  {editingMesa ? 'Guardar Cambios' : 'Crear Mesa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Detalles de Mesa / Comanda */}
      {/* MODAL: Opciones de Mesa */}
      {showDetailsModal && selectedMesa && (
        <div className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl animate-in slide-in-from-bottom-full sm:zoom-in-95 duration-300">
            <div className="flex flex-col py-2">
              <button 
                className="w-full text-left px-6 py-4 text-slate-800 font-medium hover:bg-slate-50 transition-colors"
                onClick={() => { /* Lógica futura para reservar */ setShowDetailsModal(false); }}
              >
                Reservar Mesa
              </button>
              <button 
                className="w-full text-left px-6 py-4 text-slate-800 font-medium hover:bg-slate-50 transition-colors border-t border-slate-100"
                onClick={() => { setShowUnirMesaModal(true); setShowDetailsModal(false); }}
              >
                Unir a otra Mesa
              </button>
              <button 
                className="w-full text-left px-6 py-4 text-slate-800 font-medium hover:bg-slate-50 transition-colors border-t border-slate-100"
                onClick={() => { setShowConfirmOpenModal(true); setShowDetailsModal(false); }}
              >
                Abrir Mesa
              </button>
            </div>
          </div>
          {/* Capa invisible para cerrar al hacer clic afuera */}
          <div className="absolute inset-0 z-[-1]" onClick={() => setShowDetailsModal(false)}></div>
        </div>
      )}
      {/* MODAL: Confirmar Abrir Mesa */}
      {showConfirmOpenModal && selectedMesa && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
            <div className="p-8 text-center">
              <h3 className="text-xl font-bold text-slate-800 mb-8">
                ¿Abrir {unitLabel} {selectedMesa.numero}?
              </h3>
              <div className="flex gap-4">
                <button 
                  onClick={() => setShowConfirmOpenModal(false)}
                  className="flex-1 py-3 text-slate-500 font-bold hover:bg-slate-50 rounded-2xl transition-colors"
                >
                  Cancelar
                </button>
                <button 
                  onClick={() => { handleAbrirCuenta(selectedMesa); setShowConfirmOpenModal(false); }}
                  className="flex-1 py-3 bg-primary-600 text-white font-bold rounded-2xl hover:bg-primary-700 shadow-lg shadow-primary-500/30 transition-all active:scale-95"
                >
                  Abrir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Unir Mesa */}
      {showUnirMesaModal && selectedMesa && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300 flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50 shrink-0">
              <h2 className="text-xl font-bold text-slate-800 tracking-tight">
                Agrupar con {unitLabel} {selectedMesa.numero}
              </h2>
              <button onClick={() => { setShowUnirMesaModal(false); setMesasParaUnir([]); }} className="p-2 hover:bg-slate-200 rounded-xl transition-colors">
                <X size={24} className="text-slate-400" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto">
              <p className="text-sm text-slate-500 mb-4">Selecciona los {unitLabelPlural.toLowerCase()} que deseas agrupar a {unitLabel} {selectedMesa.numero}:</p>
              <div className="space-y-2 mb-6">
                {mesas.filter(m => m.id !== selectedMesa.id && !m.mesaPrincipal).map(mesa => {
                  const isSelected = mesasParaUnir.includes(mesa.id);
                  return (
                    <button
                      key={mesa.id}
                      onClick={() => toggleMesaUnir(mesa.id)}
                      className={`w-full text-left px-4 py-3 rounded-xl border font-bold transition-all flex justify-between items-center group ${
                        isSelected 
                          ? 'border-primary-500 bg-primary-50 text-primary-700' 
                          : 'border-slate-200 hover:border-primary-300 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${
                          isSelected ? 'bg-primary-500 border-primary-500 text-white' : 'border-slate-300 bg-white'
                        }`}>
                          {isSelected && <CheckCircle2 size={14} />}
                        </div>
                        <span>{unitLabel} {mesa.numero} {mesa.estado === 'libre' ? '(Libre)' : ''}</span>
                      </div>
                      <span className={`text-xs font-normal px-2 py-1 rounded-md shadow-sm border transition-colors ${
                        isSelected ? 'bg-white border-primary-200 text-primary-600' : 'bg-white border-slate-100 text-slate-500 group-hover:bg-primary-100 group-hover:text-primary-700 group-hover:border-primary-200'
                      }`}>
                        {mesa.estado === 'ocupada' ? `${formatCurrency(mesa.total)} - ${mesa.pedidos} p.` : 'Sin pedidos'}
                      </span>
                    </button>
                  );
                })}
                {mesas.filter(m => m.id !== selectedMesa.id && !m.mesaPrincipal).length === 0 && (
                  <p className="text-center text-slate-500 py-4 text-sm font-medium">No hay otras mesas disponibles para unir.</p>
                )}
              </div>
              <button 
                onClick={handleUnirMesas}
                disabled={mesasParaUnir.length === 0}
                className="w-full py-4 bg-primary-600 text-white font-bold rounded-2xl hover:bg-primary-700 shadow-lg shadow-primary-500/30 transition-all active:scale-95 disabled:opacity-50 disabled:active:scale-100 disabled:shadow-none"
              >
                Confirmar Unión ({mesasParaUnir.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Opciones de Mesa Ocupada */}
      {showOcupadaOptionsModal && selectedMesa && (
        <div className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl animate-in slide-in-from-bottom-full sm:zoom-in-95 duration-300">
            <div className="flex flex-col py-2">
              <button 
                className="w-full text-left px-6 py-4 text-slate-800 font-medium hover:bg-slate-50 transition-colors"
                onClick={() => {
                  setViewingCart(false);
                  setShowOrderPanel(true);
                  setShowOcupadaOptionsModal(false);
                }}
              >
                Editar Pedido
              </button>
              <button 
                className="w-full text-left px-6 py-4 text-slate-800 font-medium hover:bg-slate-50 transition-colors border-t border-slate-100"
                onClick={() => {
                  setShowUnirMesaModal(true);
                  setShowOcupadaOptionsModal(false);
                }}
              >
                Unir / Transferir a otra Mesa
              </button>
              <button 
                className="w-full text-left px-6 py-4 text-slate-800 font-medium hover:bg-slate-50 transition-colors border-t border-slate-100"
                onClick={() => {
                  setShowSummaryModal(true);
                  setShowOcupadaOptionsModal(false);
                }}
              >
                Ver Pedido
              </button>
              <button 
                className="w-full text-left px-6 py-4 text-slate-800 font-medium hover:bg-slate-50 transition-colors border-t border-slate-100"
                onClick={() => {
                  setShowCobrarModal(true);
                  setShowOcupadaOptionsModal(false);
                }}
              >
                Cobrar
              </button>
              <button 
                className="w-full text-left px-6 py-4 text-red-600 font-medium hover:bg-red-50 transition-colors border-t border-slate-100"
                onClick={() => {
                  handleCerrarMesa(selectedMesa);
                  setShowOcupadaOptionsModal(false);
                }}
              >
                Cerrar Mesa (Sin Cobrar)
              </button>
            </div>
          </div>
          <div className="absolute inset-0 z-[-1]" onClick={() => setShowOcupadaOptionsModal(false)}></div>
        </div>
      )}

      {/* MODAL: Resumen de Pedido */}
      {showSummaryModal && mesaActual && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300 flex flex-col max-h-[80vh]">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <h2 className="text-xl font-bold text-slate-800 tracking-tight">
                Resumen - {unitLabel} {mesaActual.numero}
              </h2>
              <button onClick={() => setShowSummaryModal(false)} className="p-2 hover:bg-slate-200 rounded-xl transition-colors">
                <X size={24} className="text-slate-400" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-1 bg-slate-50/30">
              <div className="mb-6 bg-white p-4 rounded-2xl shadow-sm border border-slate-100">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-sm font-medium text-slate-500">Atendido por:</span>
                  <span className="font-bold text-slate-800">{mesaActual.atendidoPor || user?.name || user?.displayName || 'Usuario'}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm font-medium text-slate-500">Comensales:</span>
                  <span className="font-bold text-slate-800">{mesaActual.comensales} personas</span>
                </div>
              </div>

              <h3 className="font-bold text-slate-700 mb-4 text-sm uppercase tracking-wider">Productos</h3>
              
              {mesaActual.items?.length > 0 ? (
                <div className="space-y-3">
                  {mesaActual.items.map(item => (
                    <div key={item.id} className="flex items-center justify-between bg-white p-3 rounded-2xl shadow-sm border border-slate-100">
                      <div className="flex items-center gap-3">
                        <div className="bg-primary-50 text-primary-600 font-bold px-2 py-1 rounded-lg text-sm min-w-[32px] text-center">
                          {item.cantidad}x
                        </div>
                        <div>
                          <p className="font-bold text-sm text-slate-800">{item.nombre}</p>
                          <p className="text-xs text-slate-500">{formatCurrency(item.precio)} c/u</p>
                        </div>
                      </div>
                      <div className="font-black text-slate-800">
                        {formatCurrency(item.subtotal)}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-6 text-slate-500">No hay productos registrados</div>
              )}
            </div>
            
            <div className="p-6 border-t border-slate-100 bg-white">
              <div className="flex justify-between items-center mb-4">
                <span className="text-lg font-bold text-slate-600">Total a Pagar</span>
                <span className="text-2xl font-black text-primary-600">{formatCurrency(mesaActual.total)}</span>
              </div>
              <button 
                onClick={() => setShowSummaryModal(false)}
                className="w-full py-4 bg-primary-600 text-white font-bold rounded-2xl hover:bg-primary-700 shadow-lg shadow-primary-500/30 transition-all active:scale-95"
              >
                Aceptar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL COBRAR */}
      {showCobrarModal && selectedMesa && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200 p-4">
          <div className="bg-white w-full max-w-md rounded-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                <CheckCircle2 className="text-primary-600" size={24} />
                Cobrar {unitLabel} {selectedMesa.numero}
              </h3>
              <button onClick={() => setShowCobrarModal(false)} className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-200 transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="p-6">
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Tipo de Comprobante</label>
                  <select 
                    value={cobrarFormData.tipoComprobante}
                    onChange={(e) => setCobrarFormData({...cobrarFormData, tipoComprobante: e.target.value})}
                    className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500 bg-slate-50 font-medium text-slate-700"
                  >
                    <option value="NOTA VENTA">Nota de Venta</option>
                    <option value="BOLETA">Boleta</option>
                    <option value="FACTURA">Factura</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Forma de Pago</label>
                  <select 
                    value={cobrarFormData.formaPago}
                    onChange={(e) => setCobrarFormData({...cobrarFormData, formaPago: e.target.value})}
                    className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500 bg-slate-50 font-medium text-slate-700"
                  >
                    <option value="Efectivo">Efectivo</option>
                    <option value="Transferencia">Transferencia</option>
                    <option value="Yape">Yape</option>
                    <option value="Plin">Plin</option>
                    <option value="Tarjeta">Tarjeta (POS)</option>
                  </select>
                </div>

                {cobrarFormData.tipoComprobante !== 'NOTA VENTA' && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      {cobrarFormData.tipoComprobante === 'FACTURA' ? 'RUC *' : 'DNI / RUC (Opcional)'}
                    </label>
                    <div className="relative">
                      <input 
                        type="text" 
                        value={cobrarFormData.documentoCliente}
                        onChange={(e) => setCobrarFormData({...cobrarFormData, documentoCliente: e.target.value})}
                        placeholder={cobrarFormData.tipoComprobante === 'FACTURA' ? "Ingrese el RUC de 11 dígitos..." : "Ingrese DNI o RUC..."}
                        className="w-full pl-4 pr-12 py-3 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500 bg-slate-50"
                      />
                      <button
                        type="button"
                        onClick={() => consultarDocumento()}
                        disabled={searchingDoc || (cobrarFormData.documentoCliente.length !== 8 && cobrarFormData.documentoCliente.length !== 11)}
                        className="absolute right-2 top-2 p-2 bg-primary-100 text-primary-600 hover:bg-primary-200 rounded-lg transition-colors disabled:opacity-50"
                      >
                        {searchingDoc ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Search className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}
                
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Nombre / Razón Social</label>
                  <input 
                    type="text" 
                    value={cobrarFormData.cliente}
                    onChange={(e) => setCobrarFormData({...cobrarFormData, cliente: e.target.value})}
                    placeholder="Cliente General..."
                    className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500 bg-slate-50"
                  />
                </div>

                <div className="mt-6 pt-6 border-t border-slate-100">
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-slate-500 font-medium">Subtotal:</span>
                    <span className="text-slate-700">{formatCurrency(selectedMesa.total / 1.18)}</span>
                  </div>
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-slate-500 font-medium">IGV (18%):</span>
                    <span className="text-slate-700">{formatCurrency(selectedMesa.total - (selectedMesa.total / 1.18))}</span>
                  </div>
                  <div className="flex justify-between items-center text-2xl font-black mt-4 pt-4 border-t border-slate-100">
                    <span className="text-slate-800">Total a Cobrar:</span>
                    <span className="text-primary-600">{formatCurrency(selectedMesa.total)}</span>
                  </div>
                </div>

                <button 
                  disabled={isProcessingPago || (cobrarFormData.tipoComprobante === 'FACTURA' && cobrarFormData.documentoCliente.length !== 11) || selectedMesa.total <= 0}
                  className={`w-full py-4 rounded-2xl font-bold text-white transition-all mt-6 shadow-lg ${
                    isProcessingPago || (cobrarFormData.tipoComprobante === 'FACTURA' && cobrarFormData.documentoCliente.length !== 11) || selectedMesa.total <= 0
                    ? 'bg-slate-400 cursor-not-allowed shadow-none'
                    : 'bg-primary-600 hover:bg-primary-700 hover:shadow-primary-600/30 active:scale-[0.98]'
                  }`}
                  onClick={async () => {
                    setIsProcessingPago(true);
                    try {
                      // 1. Preparar la estructura de Venta
                      const TASA_IMPUESTO = 0.18; // 18% IGV
                      const subtotalFinal = selectedMesa.total / 1.18;
                      const impuestoFinal = selectedMesa.total - subtotalFinal;

                      const productosParaGuardar = selectedMesa.items.map(item => ({
                        productoId: item.id,
                        nombre: item.nombre,
                        cantidad: item.cantidad,
                        precioUnitario: item.precio, // Precio con impuesto
                        subtotal: (item.precio / 1.18) * item.cantidad, // Precio sin impuesto * cantidad
                        descuentoMonto: 0,
                        presentacion: 'Unidad'
                      }));

                        let anotacionMesas = `Mesa ${selectedMesa.numero}`;
                        const mesasHijas = mesas.filter(m => m.mesaPrincipal === selectedMesa.id);
                        if (mesasHijas.length > 0) {
                          anotacionMesas += `, ${mesasHijas.map(m => m.numero).join(', ')}`;
                        }

                        const ventaData = {
                          fecha: getCurrentDateSync(),
                          fechaEntrega: getCurrentDateSync(),
                          estado: 'Completada',
                          vendedor: user?.name || user?.displayName || 'Usuario',
                          local: 'PRINCIPAL',
                          almacen: 'PRINCIPAL',
                          moneda: 'Soles',
                          tipoCambio: 0,
                          tipoComprobante: cobrarFormData.tipoComprobante,
                          productos: productosParaGuardar,
                          totalProductos: selectedMesa.items.length,
                          subtotal: subtotalFinal,
                          descuento: 0,
                          baseImponible: subtotalFinal,
                          impuesto: impuestoFinal,
                          icbper: 0,
                          total: selectedMesa.total,
                          formaPago: cobrarFormData.formaPago,
                          anotacion: `Cobro de ${anotacionMesas}`,
                          cliente: cobrarFormData.cliente || 'Cliente General',
                          clienteId: '',
                          documentoCliente: cobrarFormData.documentoCliente,
                          createdAt: new Date().toISOString()
                        };

                        // 2. Guardar en Firebase
                        await saveVenta(ventaData, companyId);

                        // 3. Descontar stock (simplificado para el local principal)
                        try {
                          const allProductos = await getProductos(companyId);
                          const stocksPorAlmacen = await getStockAlmacen(null, companyId);
                          
                          for (const item of selectedMesa.items) {
                            const productoOriginal = allProductos.find(p => p.id === item.id);
                            if (productoOriginal) {
                              const nuevoStock = Math.max(0, (productoOriginal.stock || 0) - item.cantidad);
                              const vendidosActual = productoOriginal.vendidos || 0;
                              await updateProducto(item.id, {
                                stock: increment(-item.cantidad),
                                vendidos: increment(item.cantidad)
                              }, companyId);
                              productoOriginal.stock = nuevoStock;
                              productoOriginal.vendidos = vendidosActual + item.cantidad;
                              
                              // Descontar del almacén correspondiente
                              const itemAlmacenId = item.almacenId || 'PRINCIPAL';
                              const stockAlmacen = stocksPorAlmacen.find(s => s.productoId === item.id && s.almacenId === itemAlmacenId);
                              if (stockAlmacen) {
                                const aDescontar = Math.min(parseInt(stockAlmacen.cantidad) || 0, item.cantidad);
                                if (aDescontar > 0) {
                                  await updateStockAlmacen(item.id, itemAlmacenId, 'UNICO', -aDescontar, companyId);
                                }
                              } else if (itemAlmacenId === 'PRINCIPAL') {
                                // Fallback for backwards compatibility if stock record is missing but it's PRINCIPAL
                                const aDescontar = Math.min(parseInt(productoOriginal.stock) || 0, item.cantidad);
                                if (aDescontar > 0) {
                                  await updateStockAlmacen(item.id, 'PRINCIPAL', 'UNICO', -aDescontar, companyId);
                                }
                              }
                            }
                          }
                        } catch (err) {
                          console.error('Error descontando stock:', err);
                        }

                        // 4. Liberar mesa(s)
                        if (selectedMesa.reservaId) {
                          updateReserva(selectedMesa.reservaId, { completed: true }).catch(console.error);
                          const comp = JSON.parse(localStorage.getItem('cubic_completed_reservations') || '[]');
                          if (!comp.includes(selectedMesa.reservaId)) {
                            comp.push(selectedMesa.reservaId);
                            localStorage.setItem('cubic_completed_reservations', JSON.stringify(comp));
                          }
                        }
                        setMesas(mesas.map(m => {
                          if (m.id === selectedMesa.id || m.mesaPrincipal === selectedMesa.id) {
                            return { 
                              ...m, estado: 'libre', comensales: 0, tiempo: '', pedidos: 0, total: 0, items: [], atendidoPor: null, mesaPrincipal: null, reservaId: null 
                            };
                          }
                          return m;
                        }));
                      
                      // 5. Cerrar modales
                      setShowCobrarModal(false);
                      setShowOcupadaOptionsModal(false);
                      setCobrarFormData({ tipoComprobante: 'NOTA VENTA', formaPago: 'Efectivo', cliente: 'Cliente General', documentoCliente: '' });

                    } catch (error) {
                      console.error('Error guardando pago de la mesa:', error);
                      alert('Error al registrar pago: ' + error.message);
                    } finally {
                      setIsProcessingPago(false);
                    }
                  }}
                >
                  {isProcessingPago ? 'Procesando Cobro...' : 'Cobrar Ahora'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DRAWER: Editar Pedido / Seleccionar Productos */}
      {showOrderPanel && mesaActual && (
        <div className="fixed inset-0 z-[1000] flex justify-end bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-md h-full shadow-2xl animate-in slide-in-from-right flex flex-col">
            <div className="p-3 sm:p-4 border-b border-slate-100 flex justify-between items-center gap-2 bg-slate-50/50">
              <h2 className="text-base sm:text-xl font-bold text-slate-800 tracking-tight flex items-center gap-2 min-w-0">
                <ShoppingCart className="text-primary-600 shrink-0" size={20} />
                <span className="truncate">{viewingCart ? 'Resumen' : 'Editar Pedido'} · {unitLabel} {mesaActual.numero}</span>
              </h2>
              <button onClick={handleCloseOrderPanel} className="p-2 hover:bg-slate-200 rounded-xl transition-colors shrink-0">
                <X size={22} className="text-slate-400" />
              </button>
            </div>
            
            {!viewingCart ? (
              <>
                {/* Search and Categories */}
                <div className="p-4 border-b border-slate-100 space-y-4 shadow-sm z-10 bg-white">
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                      <input 
                        type="text" 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Buscar producto..." 
                        className="pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary-500 w-full outline-none"
                      />
                    </div>
                    {currentLocation?.id === 'all' && (
                      <select
                        value={selectedStoreFilter}
                        onChange={(e) => setSelectedStoreFilter(e.target.value)}
                        className="py-2 px-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none text-sm font-medium text-slate-700 min-w-[140px]"
                      >
                        <option value="all">Todas las tiendas</option>
                        {almacenes.map(alm => (
                          <option key={alm.id} value={alm.id}>{alm.nombre}</option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div className="mesa-categorias-scroll flex gap-2 overflow-x-auto overflow-y-hidden pb-2 flex-nowrap max-w-full">
                    {categorias.map(cat => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setActiveCategory(cat)}
                        className={`mesa-categoria-chip px-4 py-1.5 rounded-xl font-bold whitespace-nowrap text-[12px] transition-all shrink-0 flex-shrink-0 ${
                          activeCategory === cat 
                            ? 'bg-slate-800 text-white shadow-md' 
                            : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Product List */}
                <div className="flex-1 overflow-y-auto p-4 bg-slate-50/30">
                  <div className="space-y-6">
                    {categorias
                      .filter(cat => activeCategory === 'Todos' || cat === activeCategory)
                      .filter(cat => cat !== 'Todos') // No render category 'Todos' itself
                      .map(cat => {
                        const prodsInCat = productos.map(p => {
                          if ((p.categoria || 'Otros') !== cat) return null;
                          if (searchTerm && !p.nombre.toLowerCase().includes(searchTerm.toLowerCase())) return null;

                          let stockAUsar = null;
                          let almacenIdAUsar = p.almacen || 'PRINCIPAL';

                          if (selectedStoreFilter !== 'all') {
                            const stockInStore = stocksAlmacen.find(s => s.productoId === p.id && s.almacenId === selectedStoreFilter);
                            if (stockInStore) {
                              stockAUsar = parseInt(stockInStore.cantidad) || 0;
                              almacenIdAUsar = selectedStoreFilter;
                            } else if (p.almacen === selectedStoreFilter) {
                              stockAUsar = parseInt(p.stock) || 0;
                            } else {
                              return null; // Producto no pertenece a esta tienda y no tiene stock en ella
                            }
                          } else {
                            stockAUsar = parseInt(p.stock) || 0;
                          }

                          return { ...p, stockDisplay: stockAUsar, almacenIdAUsar };
                        }).filter(Boolean);
                        if (prodsInCat.length === 0) return null;
                        return (
                          <div key={cat}>
                            <h3 className="text-lg font-bold text-slate-700 mb-3 ml-1">{cat}</h3>
                            <div className="grid grid-cols-1 gap-3">
                              {prodsInCat.map(prod => {
                                const itemEnMesa = mesaActual?.items?.find(i => i.id === prod.id);
                                const cantidad = itemEnMesa ? itemEnMesa.cantidad : 0;
                                
                                return (
                                  <div 
                                    key={prod.id} 
                                    onClick={() => handleAgregarProductoAMesa(prod)}
                                    className={`flex items-start gap-3 p-3 bg-white border rounded-2xl shadow-sm transition-all group ${
                                      cantidad > 0 ? 'border-primary-500 ring-1 ring-primary-500' : 'border-slate-100 hover:shadow-md'
                                    } ${
                                      currentLocation?.id === 'all' && selectedStoreFilter === 'all' 
                                        ? 'opacity-50 grayscale cursor-not-allowed hover:shadow-none active:scale-100' 
                                        : 'cursor-pointer active:scale-95'
                                    }`}
                                  >
                                    <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-slate-100 overflow-hidden shrink-0 border border-slate-200/60 group-hover:border-primary-200">
                                      {prod.imagenes && prod.imagenes.length > 0 ? (
                                        <img 
                                          src={prod.imagenes[0]?.preview || prod.imagenes[0]} 
                                          alt={prod.nombre} 
                                          className="absolute inset-0 w-full h-full object-cover"
                                          loading="lazy"
                                        />
                                      ) : (
                                        <div className="absolute inset-0 flex items-center justify-center">
                                          <Image className="text-slate-300" size={22} />
                                        </div>
                                      )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <h4 className="font-bold text-slate-900 text-sm leading-snug">{prod.nombre}</h4>
                                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{prod.descripcion || 'Sin descripción'}</p>
                                      {prod.stockDisplay !== null && (
                                        <p className="text-[10px] font-bold text-primary-600 mt-1 bg-primary-50 inline-block px-2 py-0.5 rounded-full">
                                          Stock: {prod.stockDisplay}
                                        </p>
                                      )}
                                    </div>
                                    <div className="shrink-0 flex flex-col items-end gap-1.5 sm:ml-2">
                                      <p className="font-black text-slate-900 text-sm tabular-nums whitespace-nowrap">
                                        {formatCurrency(prod.precio || prod.presentaciones?.[0]?.precioVenta || 0)}
                                      </p>
                                      {cantidad > 0 ? (
                                        <div className="flex items-center gap-2 bg-slate-50 rounded-full px-1 py-1 border border-slate-200" onClick={(e) => e.stopPropagation()}>
                                          <button 
                                            onClick={(e) => handleQuitarProductoAMesa(prod.id, e)}
                                            className="w-8 h-8 rounded-full bg-white text-slate-600 shadow-sm flex items-center justify-center hover:bg-slate-200 transition-colors"
                                          >
                                            <Minus size={14} />
                                          </button>
                                          <span className="font-bold text-sm text-slate-700 min-w-[1.25rem] text-center">{cantidad}</span>
                                          <button 
                                            onClick={(e) => handleAgregarProductoAMesa(prod, e)}
                                            className="w-8 h-8 rounded-full bg-primary-600 text-white shadow-sm flex items-center justify-center hover:bg-primary-700 transition-colors"
                                          >
                                            <Plus size={14} />
                                          </button>
                                        </div>
                                      ) : (
                                        <button 
                                          onClick={(e) => handleAgregarProductoAMesa(prod, e)}
                                          className="w-8 h-8 rounded-full bg-primary-50 text-primary-600 flex items-center justify-center group-hover:bg-primary-600 group-hover:text-white transition-colors"
                                        >
                                          <Plus size={16} />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 overflow-y-auto p-4 bg-slate-50/30">
                <h3 className="text-lg font-bold text-slate-700 mb-4 ml-1">Items Seleccionados</h3>
                {mesaActual?.items?.length > 0 ? (
                  <div className="space-y-3">
                    {mesaActual.items.map(item => (
                      <div key={item.id} className="flex items-stretch gap-3 p-3 bg-white border border-slate-100 rounded-2xl shadow-sm">
                        <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-slate-100 overflow-hidden shrink-0 border border-slate-200/60">
                          {item.imagen ? (
                            <img src={item.imagen} alt={item.nombre} className="absolute inset-0 w-full h-full object-cover" />
                          ) : (
                            <div className="absolute inset-0 flex items-center justify-center">
                              <Image className="text-slate-300" size={22} />
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="font-bold text-slate-800 text-sm leading-snug line-clamp-2">{item.nombre}</h4>
                            <p className="font-black text-slate-800 text-sm shrink-0 tabular-nums">{formatCurrency(item.subtotal)}</p>
                          </div>
                          <p className="text-xs text-slate-500">{formatCurrency(item.precio)} c/u</p>
                          <div className="flex items-center justify-end">
                            <div className="flex items-center gap-2 bg-slate-50 rounded-full px-1 py-1 border border-slate-200">
                              <button 
                                onClick={() => handleQuitarProductoAMesa(item.id)}
                                className="w-8 h-8 rounded-full bg-white text-slate-600 shadow-sm flex items-center justify-center hover:bg-slate-200 transition-colors"
                              >
                                <Minus size={14} />
                              </button>
                              <span className="font-bold text-sm text-slate-700 min-w-[1.25rem] text-center">{item.cantidad}</span>
                              <button 
                                onClick={() => handleAgregarProductoAMesa(item)}
                                className="w-8 h-8 rounded-full bg-primary-600 text-white shadow-sm flex items-center justify-center hover:bg-primary-700 transition-colors"
                              >
                                <Plus size={14} />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center text-slate-500 mt-10">
                    <ShoppingCart className="mx-auto mb-4 text-slate-300" size={48} />
                    <p>No hay productos en esta cuenta aún.</p>
                  </div>
                )}
              </div>
            )}

            {/* Footer Total */}
            <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-100 bg-white shadow-[0_-4px_10px_-4px_rgba(0,0,0,0.1)] z-20">
              <div className="flex justify-between items-center mb-3">
                <span className="text-slate-800 font-black text-base sm:text-lg">Total:</span>
                <span className="font-black text-xl sm:text-2xl text-primary-600 tabular-nums">{formatCurrency(mesaActual.total)}</span>
              </div>
              <div className="flex flex-col-reverse sm:flex-row gap-2 sm:gap-3">
                <button 
                  onClick={() => setViewingCart(!viewingCart)}
                  className={`w-full sm:flex-1 py-3.5 font-bold rounded-2xl transition-colors text-sm border ${
                    viewingCart 
                      ? 'bg-slate-800 text-white border-slate-800 hover:bg-slate-700 shadow-lg shadow-slate-800/30' 
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {viewingCart ? 'Volver a Productos' : `Ver Pedido (${mesaActual.pedidos})`}
                </button>
                <button 
                  onClick={handleEnviarACocina}
                  className="w-full sm:flex-1 py-3.5 bg-primary-600 text-white font-bold rounded-2xl hover:bg-primary-700 shadow-lg shadow-primary-500/30 transition-all text-sm active:scale-95"
                >
                  Enviar a Cocina
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Mesas;
