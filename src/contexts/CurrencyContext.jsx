import { createContext, useContext, useState, useEffect } from 'react'
import { useAuth } from './AuthContext'
import { doc, updateDoc } from 'firebase/firestore'
import { db } from '../config/firebase'
import { getCompanyInfoDoc } from '../utils/firebasePaths'

const CurrencyContext = createContext()

export const useCurrency = () => {
  const context = useContext(CurrencyContext)
  if (!context) {
    throw new Error('useCurrency debe usarse dentro de CurrencyProvider')
  }
  return context
}

// Tasa de cambio aproximada: 1 USD = 3.7 PEN
const EXCHANGE_RATE = 3.7

export const CurrencyProvider = ({ children }) => {
  const { company, companyId, updateCompany } = useAuth()
  
  // Obtener la moneda guardada en localStorage o de la empresa, o usar 'USD' por defecto
  const [currency, setCurrencyState] = useState(() => {
    const saved = localStorage.getItem('currency')
    if (saved && saved !== 'undefined') return saved
    if (company?.currency) return company.currency
    if (company?.moneda) return company.moneda
    return 'USD'
  })

  // Sincronizar con la moneda de la empresa cuando esta cargue
  useEffect(() => {
    if (company?.currency && company.currency !== currency) {
      setCurrencyState(company.currency)
    } else if (company?.moneda && company.moneda !== currency) {
      setCurrencyState(company.moneda)
    }
  }, [company?.currency, company?.moneda])

  // Guardar en localStorage y Firestore cuando cambie
  const setCurrency = async (newCurrency) => {
    try {
      setCurrencyState(newCurrency)
      localStorage.setItem('currency', newCurrency)
      
      // Si hay una empresa autenticada, guardar en Firestore
      if (companyId) {
        const infoRef = getCompanyInfoDoc(companyId)
        await updateDoc(infoRef, {
          currency: newCurrency,
          moneda: newCurrency, // Por compatibilidad
          updatedAt: new Date()
        })
        
        // Actualizar el contexto de Auth para que sea coherente
        if (updateCompany) {
          updateCompany({ currency: newCurrency, moneda: newCurrency })
        }
      }
    } catch (error) {
      console.error('Error al guardar moneda en Firestore:', error)
      // Aun así mantenemos el estado local
    }
  }

  // Función para formatear valores según la moneda
  const formatCurrency = (value) => {
    const numValue = typeof value === 'number' ? value : parseFloat(value) || 0
    if (currency === 'PEN') {
      // Los valores ya están en soles, mostrar tal cual
      return `S/ ${numValue.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    } else {
      // USD
      return `$ ${numValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    }
  }

  // Función para obtener el símbolo de la moneda
  const getCurrencySymbol = () => {
    return currency === 'PEN' ? 'S/' : '$'
  }

  // Función para convertir un valor a la moneda seleccionada
  const convertValue = (value) => {
    // Los valores ya están en la moneda correcta, no se necesita conversión
    return value
  }

  const value = {
    currency,
    setCurrency,
    formatCurrency,
    getCurrencySymbol,
    convertValue
  }

  return (
    <CurrencyContext.Provider value={value}>
      {children}
    </CurrencyContext.Provider>
  )
}


