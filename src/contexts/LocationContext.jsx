import { createContext, useContext, useState, useEffect } from 'react'
import { getAlmacenes } from '../utils/firebaseUtils'
import { useAuth } from './AuthContext'

const LocationContext = createContext(null)

export const useAppLocation = () => {
  const context = useContext(LocationContext)
  if (!context) {
    throw new Error('useAppLocation debe usarse dentro de LocationProvider')
  }
  return context
}

export const LocationProvider = ({ children }) => {
  const { companyId, company, user } = useAuth()
  
  const [currentLocation, setCurrentLocation] = useState(() => {
    const saved = localStorage.getItem('current_location')
    return saved ? JSON.parse(saved) : { id: 'all', name: 'Todas las Tiendas', type: 'all' }
  })

  const [locations, setLocations] = useState([
    { id: 'all', name: 'Todas las Tiendas', type: 'all' }
  ])

  useEffect(() => {
    if (!companyId) return

    const loadLocations = async () => {
      try {
        const almacenesData = await getAlmacenes(companyId)
        // Filter out only stores ('tienda')
        let tiendas = almacenesData.filter(alm => alm.tipo === 'tienda')
        
        // Si la lista de tiendas está vacía, agregar la tienda principal por defecto
        if (tiendas.length === 0) {
          tiendas.unshift({
            id: 'PRINCIPAL',
            nombre: 'Tienda Principal',
            tipo: 'tienda'
          })
        }

        // AISLAMIENTO DE TIENDA: Si el usuario tiene una tienda asignada, filtrar las localizaciones
        if (user?.tiendaId) {
          tiendas = tiendas.filter(t => t.id === user.tiendaId || (t._aliasIds || []).includes(user.tiendaId))
        }
        
        const dynamicLocations = []
        
        // Solo agregar "Todas las Tiendas" si el usuario NO tiene una tienda asignada
        if (!user?.tiendaId) {
          dynamicLocations.push({ id: 'all', name: 'Todas las Tiendas', type: 'all' })
        }
        
        dynamicLocations.push(...tiendas.map(t => ({
          id: t.id,
          name: t.nombre,
          type: 'store',
          logo_url: t.logo_url || t.foto_url || t.logo || t.foto || (t.id === 'PRINCIPAL' ? company?.logo_url : null) || null,
          tipo_negocio: (company?.businessType && company.businessType !== 'total')
            ? company.businessType
            : (t.tipo_negocio || t.categoria || t.businessType || company?.categoria || null),
          categoria: (company?.categoria && company.categoria !== 'total')
            ? company.categoria
            : (t.categoria || t.tipo_negocio || t.businessType || company?.businessType || null),
          businessType: (company?.businessType && company.businessType !== 'total')
            ? company.businessType
            : (company?.categoria || t.businessType || t.tipo_negocio || t.categoria || null),
          horario_atencion: t.horario_atencion || t.horarios || '',
          direccion: t.direccion || '',
          informacion_tienda: t.informacion_tienda || t.descripcion || t.notas || '',
          telefono: t.telefono || '',
        })))
        
        setLocations(dynamicLocations)

        // Si el usuario tiene una tienda asignada, fijar su localización actual en esa tienda
        if (user?.tiendaId) {
          const userStore = dynamicLocations.find(l => l.id === user.tiendaId)
          if (userStore) {
            setCurrentLocation(userStore)
          } else if (dynamicLocations.length > 0) {
            setCurrentLocation(dynamicLocations[0])
          }
        } else {
          // If the current saved location is not in the list of loaded stores, revert to 'all'
          setCurrentLocation(prev => {
            if (prev.id === 'all') return prev
            const exists = dynamicLocations.some(l => l.id === prev.id)
            if (!exists) {
              return { id: 'all', name: 'Todas las Tiendas', type: 'all' }
            }
            // Refrescar datos de la tienda (logo, tipo de negocio, etc.)
            return dynamicLocations.find(l => l.id === prev.id) || prev
          })
        }
      } catch (error) {
        console.error('Error al cargar tiendas para localizaciones:', error)
      }
    }

    loadLocations()
  }, [companyId, company?.logo_url, user?.tiendaId])

  useEffect(() => {
    localStorage.setItem('current_location', JSON.stringify(currentLocation))
    try {
      const prev = JSON.parse(localStorage.getItem('apli_locations') || '[]')
      const map = new Map((Array.isArray(prev) ? prev : []).map((l) => [String(l.id), l.name || l.nombre]))
      if (currentLocation?.id && currentLocation.id !== 'all') {
        map.set(String(currentLocation.id), currentLocation.name || currentLocation.nombre || map.get(String(currentLocation.id)))
      }
      locations.forEach((l) => {
        if (l?.id && l.id !== 'all') map.set(String(l.id), l.name || l.nombre || map.get(String(l.id)))
      })
      localStorage.setItem('apli_locations', JSON.stringify([...map.entries()].filter(([, n]) => n).map(([id, name]) => ({ id, name }))))
    } catch { /* ignore */ }
  }, [currentLocation, locations])

  const value = {
    currentLocation,
    setCurrentLocation,
    locations,
    setLocations
  }

  return (
    <LocationContext.Provider value={value}>
      {children}
    </LocationContext.Provider>
  )
}

