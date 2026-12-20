import React, { useState } from 'react'
import { getDocs, collection, doc, writeBatch, serverTimestamp } from 'firebase/firestore'
import { db } from '../config/firebase'
import { getCurrentCompanyId } from '../utils/firebasePaths'
import { AlertCircle, CheckCircle, Play, Loader } from 'lucide-react'

const MigrationDB = () => {
  const [loading, setLoading] = useState(false)
  const [logs, setLogs] = useState([])
  const [progress, setProgress] = useState(0)

  const addLog = (msg) => {
    setLogs(prev => [...prev, `${new Date().toLocaleTimeString()} - ${msg}`])
  }

  const runMigration = async () => {
    if (!window.confirm("ATENCIÓN: Esto migrará los productos y el stock a la nueva estructura. Asegúrate de hacer esto solo una vez. ¿Continuar?")) {
      return
    }

    setLoading(true)
    setLogs([])
    setProgress(0)
    addLog("Iniciando migración...")

    try {
      const companyIdToUse = getCurrentCompanyId()
      const batch = writeBatch(db)
      let operationsCount = 0

      // 1. Obtener todos los productos para extraer variantes
      addLog("Obteniendo productos...")
      const productsRef = collection(db, 'companies', companyIdToUse, 'products')
      const productsSnap = await getDocs(productsRef)
      const products = []
      productsSnap.forEach(doc => products.push({ id: doc.id, ...doc.data() }))
      
      addLog(`Se encontraron ${products.length} productos.`)

      // 2. Obtener todo el stock antiguo
      addLog("Obteniendo stock_almacen antiguo...")
      const stockRef = collection(db, 'stock_almacen')
      const stockSnap = await getDocs(stockRef)
      const stocks = []
      stockSnap.forEach(doc => {
        const data = doc.data()
        if (data.companyId === companyIdToUse) {
          stocks.push({ id: doc.id, ...data })
        }
      })

      addLog(`Se encontraron ${stocks.length} registros de stock antiguo en almacenes.`)

      // 3. Procesar variantes de los productos
      products.forEach((prod) => {
        // La estructura antigua tenía un array "variantes"
        if (prod.variantes && Array.isArray(prod.variantes)) {
          prod.variantes.forEach((v) => {
            const talla = v.talla || ''
            const color = v.color || ''
            const medida = v.medida || ''
            
            const tallaPart = talla ? `T${talla.replace(/\s+/g, '')}` : 'N'
            const colorPart = color ? `C${color.replace(/\s+/g, '')}` : 'N'
            const variantId = `${prod.id}_${tallaPart}_${colorPart}`

            const variantDocRef = doc(db, 'companies', companyIdToUse, 'productVariants', variantId)
            
            batch.set(variantDocRef, {
              id: variantId,
              companyId: companyIdToUse,
              productoId: prod.id,
              talla: talla,
              color: color,
              medida: medida,
              sku: v.sku || '',
              precioCosto: v.precioCosto || 0,
              precioVenta: v.precioVenta || 0,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            }, { merge: true })
            
            operationsCount++
          })
        }
      })
      addLog(`Variantes de productos empaquetadas en batch (${operationsCount} operaciones).`)

      // 4. Procesar el stock_almacen viejo y convertirlo al nuevo modelo atómico
      let stockOpsCount = 0
      stocks.forEach((stockRec) => {
        const oldVariantes = stockRec.variantes || {}
        
        // Si tiene un diccionario de variantes: {"40||GRIS": 20}
        Object.keys(oldVariantes).forEach((key) => {
          const qty = oldVariantes[key]
          // Reconstruimos el variantId en base a la llave
          // La llave antigua era "talla||color" o "talla" o "||color"
          const parts = key.split('||')
          const talla = parts[0] ? parts[0].trim() : ''
          const color = parts[1] ? parts[1].trim() : ''
          
          const tallaPart = talla ? `T${talla.replace(/\s+/g, '')}` : 'N'
          const colorPart = color ? `C${color.replace(/\s+/g, '')}` : 'N'
          const variantId = `${stockRec.productoId}_${tallaPart}_${colorPart}`

          // Creamos el nuevo registro de stock atómico
          const newStockDocId = `${companyIdToUse}_${stockRec.almacenId}_${variantId}`
          const newStockRef = doc(db, 'stock_almacen', newStockDocId)
          
          batch.set(newStockRef, {
            companyId: companyIdToUse,
            almacenId: stockRec.almacenId,
            productoId: stockRec.productoId,
            variantId: variantId,
            cantidad: qty,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          }, { merge: true })

          stockOpsCount++
          operationsCount++
        })
      })

      addLog(`Nuevos documentos de stock atómico empaquetados en batch (${stockOpsCount} operaciones).`)

      // 5. Ejecutar Batch (Firestore permite hasta 500 operaciones por batch, 
      // si son más de 500 habría que dividirlas, pero para la migración actual lo mantendremos simple)
      addLog(`Ejecutando escritura en bloque de ${operationsCount} operaciones...`)
      
      if (operationsCount > 500) {
         addLog(`⚠️ ADVERTENCIA: Tienes más de 500 operaciones (${operationsCount}). Firestore fallará si supera el límite de 500 por batch. Contacta a soporte para actualizar este script con chunking.`)
      } else {
         await batch.commit()
         addLog("¡Migración completada exitosamente!")
      }

    } catch (error) {
      console.error(error)
      addLog(`❌ ERROR DURANTE LA MIGRACIÓN: ${error.message}`)
    } finally {
      setLoading(false)
      setProgress(100)
    }
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="bg-white rounded-lg shadow-sm border p-6">
        <h1 className="text-2xl font-bold mb-4 flex items-center gap-2">
          <AlertCircle className="text-orange-500" />
          Herramienta de Migración de Base de Datos
        </h1>
        
        <p className="text-gray-600 mb-6">
          Este script ejecutará la <strong>FASE 3</strong> de la refactorización Enterprise. 
          Extraerá las variantes anidadas y los diccionarios de stock antiguos, convirtiéndolos en 
          <strong>documentos atómicos</strong> en las colecciones <code>productVariants</code> y el nuevo formato de <code>stock_almacen</code>.
        </p>

        <div className="bg-orange-50 border border-orange-200 p-4 rounded-md mb-6">
          <h3 className="font-semibold text-orange-800 mb-2">Instrucciones Críticas:</h3>
          <ul className="list-disc pl-5 text-orange-700 space-y-1">
            <li>Asegúrate de que nadie esté usando el POS o registrando transferencias durante este proceso.</li>
            <li>Haz clic en el botón solo una vez.</li>
            <li>Si el número de operaciones supera 500, notifica al soporte para dividir los batches.</li>
          </ul>
        </div>

        <button 
          onClick={runMigration} 
          disabled={loading}
          className={`flex items-center gap-2 px-6 py-3 rounded-lg font-medium text-white transition-colors
            ${loading ? 'bg-gray-400 cursor-not-allowed' : 'bg-red-600 hover:bg-red-700'}`}
        >
          {loading ? <Loader className="animate-spin" /> : <Play />}
          {loading ? 'Migrando Datos...' : 'Ejecutar Migración Ahora'}
        </button>

        {logs.length > 0 && (
          <div className="mt-8">
            <h3 className="font-semibold text-gray-800 mb-2">Logs de Ejecución:</h3>
            <div className="bg-gray-900 text-green-400 p-4 rounded-lg font-mono text-sm h-64 overflow-y-auto">
              {logs.map((log, index) => (
                <div key={index} className="mb-1">{log}</div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default MigrationDB
