import React, { useState, useEffect, useRef } from 'react'
import { X, Search, RotateCcw, Plus } from 'lucide-react'
import { consultarApiPeru, mapearDatosApiPeru } from '../utils/apiPeru'

const ModalNuevoCliente = ({ onClose, onSave, tipoComprobante, clientes = [] }) => {
  // Si es FACTURA, forzar tipo empresa
  const initialTipoCliente = tipoComprobante === 'FACTURA' ? 'empresa' : 'persona'
  const [tipoCliente, setTipoCliente] = useState(initialTipoCliente) 
  const [formData, setFormData] = useState({
    tipoDocumento: tipoComprobante === 'FACTURA' ? 'RUC' : 'DNI',
    numeroDocumento: '',
    nombres: '',
    apellidos: '',
    razonSocial: '',
    direccionPrincipal: '',
    ubigeo: '',
    telefono: '',
    correoElectronico: '',
    grupo: 'GENERAL',
    estadoSistema: 'ACTIVO',
    referencia: '',
    regimen: ''
  })
  const [mostrarMas, setMostrarMas] = useState(false)
  const [saving, setSaving] = useState(false)
  const [consulting, setConsulting] = useState(false)
  const [sugerencias, setSugerencias] = useState([])
  const [mostrarSugerencias, setMostrarSugerencias] = useState({ campo: null, visible: false })
  const ultimaConsultaRef = useRef('')

  const handleConsultarDocumento = async (opts = {}) => {
    const silent = !!opts.silent
    const { numeroDocumento, tipoDocumento } = formData
    const numero = String(opts.numero || numeroDocumento || '').replace(/\D/g, '')
    if (!numero) {
      if (!silent) alert('Por favor ingrese un número de documento')
      return
    }

    if (tipoDocumento === 'DNI' && numero.length !== 8) {
      if (!silent) alert('El DNI debe tener 8 dígitos')
      return
    }
    if (tipoDocumento === 'RUC' && numero.length !== 11) {
      if (!silent) alert('El RUC debe tener 11 dígitos')
      return
    }

    setConsulting(true)
    try {
      const existingClient = clientes.find(c => String(c.numeroDocumento || '') === numero)

      if (existingClient) {
        const isEmpresa = existingClient.tipoCliente === 'empresa' ||
          (existingClient.tipoDocumento === 'RUC') ||
          (!!existingClient.razonSocial)

        setTipoCliente(isEmpresa ? 'empresa' : 'persona')

        setFormData(prev => ({
          ...prev,
          tipoDocumento: existingClient.tipoDocumento || prev.tipoDocumento,
          numeroDocumento: numero,
          nombres: existingClient.nombres || existingClient.nombre?.split(' ')[0] || '',
          apellidos: existingClient.apellidos || existingClient.nombre?.split(' ').slice(1).join(' ') || '',
          razonSocial: existingClient.razonSocial || existingClient.nombre || '',
          direccionPrincipal: existingClient.direccionPrincipal || existingClient.direccion || '',
          ubigeo: existingClient.ubigeo || '',
          telefono: existingClient.telefono || '',
          correoElectronico: existingClient.correoElectronico || existingClient.email || '',
          regimen: existingClient.regimen || ''
        }))

        if (!silent) alert('✅ Cliente encontrado en la base de datos')
        return
      }

      const { endpoint, data } = await consultarApiPeru(tipoDocumento, numero)
      const mapped = mapearDatosApiPeru(endpoint, data)
      setFormData(prev => ({
        ...prev,
        numeroDocumento: numero,
        ...mapped
      }))
      if (!silent) alert('✅ Datos recuperados exitosamente')
    } catch (error) {
      console.error('Error al consultar documento:', error)
      if (!silent) alert('❌ ' + (error.message || 'Error al conectar con el servicio de consulta'))
    } finally {
      setConsulting(false)
    }
  }

  useEffect(() => {
    const digits = String(formData.numeroDocumento || '').replace(/\D/g, '')
    const tipo = formData.tipoDocumento
    const listo = (tipo === 'DNI' && digits.length === 8) || (tipo === 'RUC' && digits.length === 11)
    const clave = `${tipo}:${digits}`
    if (!listo) return
    if (ultimaConsultaRef.current === clave || consulting) return
    ultimaConsultaRef.current = clave
    handleConsultarDocumento({ silent: true, numero: digits })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.numeroDocumento, formData.tipoDocumento])

  const handleInputChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }))

    // Lógica de sugerencias con eliminación de duplicados
    if (value.length > 0 && (field === 'razonSocial' || field === 'nombres' || field === 'numeroDocumento')) {
      const query = value.toLowerCase()
      const seenDocs = new Set()
      const filtered = clientes.filter(c => {
        const docNum = c.numeroDocumento?.toString().toLowerCase() || ''
        if (!docNum || seenDocs.has(docNum)) return false
        
        const docMatch = docNum.includes(query)
        const nameMatch = (c.razonSocial || c.nombres || c.nombre || '').toLowerCase().includes(query)
        
        if (docMatch || nameMatch) {
          seenDocs.add(docNum)
          return true
        }
        return false
      })
      setSugerencias(filtered.slice(0, 5))
      setMostrarSugerencias({ campo: field, visible: true })
    } else {
      setSugerencias([])
      setMostrarSugerencias({ campo: null, visible: false })
    }
  }

  const seleccionarSugerencia = (cliente) => {
    const isEmpresa = cliente.tipoCliente === 'empresa' || (cliente.tipoDocumento === 'RUC') || (!!cliente.razonSocial)
    setTipoCliente(isEmpresa ? 'empresa' : 'persona')
    
    setFormData({
      ...formData,
      tipoDocumento: cliente.tipoDocumento || (isEmpresa ? 'RUC' : 'DNI'),
      numeroDocumento: cliente.numeroDocumento || '',
      nombres: cliente.nombres || cliente.nombre?.split(' ')[0] || '',
      apellidos: cliente.apellidos || cliente.nombre?.split(' ').slice(1).join(' ') || '',
      razonSocial: cliente.razonSocial || cliente.nombre || '',
      direccionPrincipal: cliente.direccionPrincipal || cliente.direccion || '',
      ubigeo: cliente.ubigeo || '',
      telefono: cliente.telefono || '',
      correoElectronico: cliente.correoElectronico || cliente.email || '',
      regimen: cliente.regimen || ''
    })
    setSugerencias([])
    setMostrarSugerencias({ campo: null, visible: false })
  }

  const handleGuardar = async () => {
    // Validaciones básicas
    if (tipoCliente === 'persona') {
      if (!formData.nombres || !formData.numeroDocumento) {
        alert('Por favor complete los campos requeridos (Nombres y Número de Documento)')
        return
      }
    } else {
      if (!formData.razonSocial || !formData.numeroDocumento) {
        alert('Por favor complete los campos requeridos (Razón Social y Número de Documento)')
        return
      }
    }

    setSaving(true)
    try {
      const clienteData = {
        tipoCliente,
        tipoDocumento: formData.tipoDocumento,
        numeroDocumento: formData.numeroDocumento,
        nombres: tipoCliente === 'persona' ? formData.nombres : '',
        apellidos: tipoCliente === 'persona' ? formData.apellidos : '',
        razonSocial: tipoCliente === 'empresa' ? formData.razonSocial : '',
        direccionPrincipal: formData.direccionPrincipal,
        ubigeo: formData.ubigeo,
        telefono: formData.telefono,
        correoElectronico: formData.correoElectronico,
        grupo: formData.grupo,
        estadoSistema: formData.estadoSistema,
        referencia: formData.referencia,
        regimen: tipoCliente === 'empresa' ? formData.regimen : ''
      }

      await onSave(clienteData)
    } catch (error) {
      console.error('Error al guardar:', error)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[1000] p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="bg-primary-600 text-white px-6 py-4 flex items-center justify-between rounded-t-lg sticky top-0 z-10">
          <h2 className="text-xl font-bold">Nuevo Cliente</h2>
          <button
            onClick={onClose}
            className="text-white hover:text-gray-200 transition-colors p-1 rounded-full hover:bg-primary-700"
          >
            <X size={24} />
          </button>
        </div>

        {/* Contenido */}
        <div className="p-6 space-y-6">
          {/* Tipo de Cliente */}
          <div className="flex gap-4 border-b border-gray-200 pb-4">
            {tipoComprobante !== 'FACTURA' && (
              <button
                onClick={() => {
                  setTipoCliente('persona')
                  if (formData.tipoDocumento !== 'DNI' && formData.tipoDocumento !== 'CE') {
                    handleInputChange('tipoDocumento', 'DNI')
                  }
                }}
                className={`px-4 py-2 rounded-lg font-medium transition-colors ${tipoCliente === 'persona'
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
              >
                Persona (DNI)
              </button>
            )}
            <button
              onClick={() => {
                setTipoCliente('empresa')
                if (formData.tipoDocumento !== 'RUC') {
                  handleInputChange('tipoDocumento', 'RUC')
                }
              }}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${tipoCliente === 'empresa'
                ? 'bg-primary-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
            >
              Empresa/ Persona con Negocio (RUC)
            </button>
          </div>

          {/* Formulario */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Columna Izquierda */}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Tipo de Documento
                </label>
                <select
                  value={formData.tipoDocumento}
                  onChange={(e) => handleInputChange('tipoDocumento', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  {tipoCliente === 'persona' ? (
                    <>
                      <option value="DNI">DNI</option>
                      <option value="CE">CE</option>
                    </>
                  ) : (
                    <option value="RUC">RUC</option>
                  )}
                </select>
              </div>

              {tipoCliente === 'persona' ? (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Nombres de Cliente *
                    </label>
                    <input
                      type="text"
                      value={formData.nombres}
                      onChange={(e) => handleInputChange('nombres', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                      placeholder="Ingrese nombres"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Razón Social *
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={formData.razonSocial}
                        onChange={(e) => handleInputChange('razonSocial', e.target.value)}
                        onBlur={() => setTimeout(() => setMostrarSugerencias({ campo: null, visible: false }), 200)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                        placeholder="Ingrese razón social"
                      />
                      {mostrarSugerencias.visible && mostrarSugerencias.campo === 'razonSocial' && sugerencias.length > 0 && (
                        <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-xl overflow-hidden">
                          {sugerencias.map((s, i) => (
                            <button
                              key={i}
                              onClick={() => seleccionarSugerencia(s)}
                              className="w-full px-4 py-2 text-left hover:bg-gray-50 flex flex-col border-b border-gray-100 last:border-0"
                            >
                              <span className="font-bold text-sm text-gray-800">{s.razonSocial || s.nombre}</span>
                              <span className="text-xs text-gray-500">{s.numeroDocumento}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Régimen
                    </label>
                    <select
                      value={formData.regimen}
                      onChange={(e) => handleInputChange('regimen', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                    >
                      <option value="">Seleccione régimen</option>
                      <option value="Nuevo RUS (Régimen Único Simplificado)">Nuevo RUS (Régimen Único Simplificado)</option>
                      <option value="RER (Régimen Especial de Renta)">RER (Régimen Especial de Renta)</option>
                      <option value="RMT (Régimen MYPE Tributario)">RMT (Régimen MYPE Tributario)</option>
                      <option value="Régimen General">Régimen General</option>
                    </select>
                  </div>
                </>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Dirección Principal
                </label>
                <input
                  type="text"
                  value={formData.direccionPrincipal}
                  onChange={(e) => handleInputChange('direccionPrincipal', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="Ingrese dirección"
                />
              </div>
            </div>

            {/* Columna Derecha */}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Número de Documento *
                </label>
                <div className="flex gap-2 relative">
                  <div className="flex-1 relative">
                    <input
                      type="text"
                      value={formData.numeroDocumento}
                      onChange={(e) => handleInputChange('numeroDocumento', e.target.value.replace(/\D/g, ''))}
                      onBlur={() => setTimeout(() => setMostrarSugerencias({ campo: null, visible: false }), 200)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleConsultarDocumento()
                        }
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                      placeholder="Ingrese número de documento"
                    />
                    {mostrarSugerencias.visible && mostrarSugerencias.campo === 'numeroDocumento' && sugerencias.length > 0 && (
                      <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-xl overflow-hidden">
                        {sugerencias.map((s, i) => (
                          <button
                            key={i}
                            onClick={() => seleccionarSugerencia(s)}
                            className="w-full px-4 py-2 text-left hover:bg-gray-50 flex flex-col border-b border-gray-100 last:border-0"
                          >
                            <span className="font-bold text-sm text-gray-800">{s.numeroDocumento}</span>
                            <span className="text-xs text-gray-500">{s.razonSocial || s.nombre}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={handleConsultarDocumento}
                    disabled={consulting}
                    className="px-3 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50 flex items-center justify-center min-w-[44px]"
                  >
                    {consulting ? (
                      <RotateCcw size={18} className="animate-spin" />
                    ) : (
                      <Search size={18} />
                    )}
                  </button>
                </div>
              </div>

              {tipoCliente === 'persona' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Apellidos
                  </label>
                  <input
                    type="text"
                    value={formData.apellidos}
                    onChange={(e) => handleInputChange('apellidos', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                    placeholder="Ingrese apellidos"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Ubigeo
                </label>
                <input
                  type="text"
                  value={formData.ubigeo}
                  onChange={(e) => handleInputChange('ubigeo', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="Ingrese ubigeo"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Correo Electrónico
                </label>
                <input
                  type="email"
                  value={formData.correoElectronico}
                  onChange={(e) => handleInputChange('correoElectronico', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="correo@ejemplo.com"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3 sticky bottom-0 bg-white">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium"
          >
            Cancelar
          </button>
          <button
            onClick={handleGuardar}
            disabled={saving}
            className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {saving ? (
              <>
                <RotateCcw size={18} className="animate-spin" />
                Guardando...
              </>
            ) : (
              'Guardar Cliente'
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

export default ModalNuevoCliente
