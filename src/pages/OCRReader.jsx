import { useState } from 'react'
import { Upload, FileText, Image as ImageIcon, Loader2, CheckCircle, XCircle, FileCheck } from 'lucide-react'
import { extractInvoiceFromImage, extractTextFromImage, archivoAImagenOcr, dataUrlAArchivoJpeg } from '../services/ocrService'

const OCRReader = () => {
    const [selectedFile, setSelectedFile] = useState(null)
    const [previewUrl, setPreviewUrl] = useState(null)
    const [loading, setLoading] = useState(false)
    const [result, setResult] = useState(null)
    const [error, setError] = useState(null)
    const [ocrType, setOcrType] = useState('general') // 'general' o 'invoice'

    // Manejar selección de archivo
    const handleFileSelect = async (e) => {
        const file = e.target.files[0]
        if (!file) return
        try {
            const dataUrl = await archivoAImagenOcr(file)
            const jpeg = dataUrlAArchivoJpeg(dataUrl, String(file.name || 'documento').replace(/\.pdf$/i, '') + '.jpg')
            setSelectedFile(jpeg)
            setPreviewUrl(dataUrl)
            setError(null)
            setResult(null)
        } catch (err) {
            setError(err.message || 'Selecciona una imagen o un PDF')
        }
    }

    // Procesar OCR
    const processOCR = async () => {
        if (!selectedFile) {
            setError('Por favor selecciona una imagen primero')
            return
        }

        setLoading(true)
        setError(null)
        setResult(null)

        try {
            // Convertir imagen a base64
            const reader = new FileReader()
            reader.onloadend = async () => {
                const base64Image = reader.result

                const data = ocrType === 'invoice'
                    ? await extractInvoiceFromImage(base64Image)
                    : await extractTextFromImage(base64Image)

                if (data.success || data.invoice) {
                    setResult(data)
                } else {
                    setError(data.error || 'Error al procesar la imagen')
                }

                setLoading(false)
            }

            reader.onerror = () => {
                setError('Error al leer el archivo')
                setLoading(false)
            }

            reader.readAsDataURL(selectedFile)
        } catch (err) {
            console.error('Error en OCR:', err)
            setError('Error al conectar con el servidor. Asegúrate de que el backend esté corriendo.')
            setLoading(false)
        }
    }

    // Limpiar y empezar de nuevo
    const reset = () => {
        setSelectedFile(null)
        setPreviewUrl(null)
        setResult(null)
        setError(null)
    }

    return (
        <div className="p-6 max-w-7xl mx-auto">
            {/* Header */}
            <div className="mb-8">
                <h1 className="text-3xl font-bold mb-2" style={{ color: 'var(--color-text)' }}>
                    Lector OCR con IA
                </h1>
                <p className="text-lg" style={{ color: 'var(--color-text-secondary)' }}>
                    Extrae texto e información de imágenes usando Groq Vision AI
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Panel izquierdo - Carga de imagen */}
                <div>
                    <div
                        className="rounded-lg p-6 mb-4"
                        style={{
                            backgroundColor: 'var(--color-surface)',
                            border: '2px solid var(--color-border)'
                        }}
                    >
                        <h2 className="text-xl font-semibold mb-4" style={{ color: 'var(--color-text)' }}>
                            1. Selecciona el tipo de OCR
                        </h2>

                        <div className="flex gap-4 mb-6">
                            <button
                                onClick={() => setOcrType('general')}
                                className={`flex-1 py-3 px-4 rounded-lg font-medium transition-all ${ocrType === 'general'
                                    ? 'shadow-lg'
                                    : 'opacity-60 hover:opacity-100'
                                    }`}
                                style={{
                                    backgroundColor: ocrType === 'general' ? 'var(--color-primary-600)' : 'var(--color-surface-secondary)',
                                    color: ocrType === 'general' ? 'white' : 'var(--color-text)',
                                    border: `2px solid ${ocrType === 'general' ? 'var(--color-primary-600)' : 'var(--color-border)'}`
                                }}
                            >
                                <FileText className="inline mr-2" size={20} />
                                OCR General
                            </button>

                            <button
                                onClick={() => setOcrType('invoice')}
                                className={`flex-1 py-3 px-4 rounded-lg font-medium transition-all ${ocrType === 'invoice'
                                    ? 'shadow-lg'
                                    : 'opacity-60 hover:opacity-100'
                                    }`}
                                style={{
                                    backgroundColor: ocrType === 'invoice' ? 'var(--color-primary-600)' : 'var(--color-surface-secondary)',
                                    color: ocrType === 'invoice' ? 'white' : 'var(--color-text)',
                                    border: `2px solid ${ocrType === 'invoice' ? 'var(--color-primary-600)' : 'var(--color-border)'}`
                                }}
                            >
                                <FileCheck className="inline mr-2" size={20} />
                                Factura
                            </button>
                        </div>

                        <h2 className="text-xl font-semibold mb-4" style={{ color: 'var(--color-text)' }}>
                            2. Sube una imagen
                        </h2>

                        <div className="mb-4">
                            <label
                                className="flex flex-col items-center justify-center w-full h-64 border-2 border-dashed rounded-lg cursor-pointer transition-all hover:bg-opacity-50"
                                style={{
                                    borderColor: 'var(--color-primary-400)',
                                    backgroundColor: 'var(--color-surface-secondary)'
                                }}
                            >
                                <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                    {previewUrl ? (
                                        <img
                                            src={previewUrl}
                                            alt="Preview"
                                            className="max-h-52 rounded-lg shadow-lg"
                                        />
                                    ) : (
                                        <>
                                            <Upload size={48} style={{ color: 'var(--color-primary-500)' }} className="mb-3" />
                                            <p className="mb-2 text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
                                                Haz clic para subir una imagen
                                            </p>
                                            <p className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>
                                                PNG, JPG, JPEG o PDF (MAX. 10MB)
                                            </p>
                                        </>
                                    )}
                                </div>
                                <input
                                    type="file"
                                    className="hidden"
                                    accept="image/*,.pdf,application/pdf"
                                    onChange={handleFileSelect}
                                />
                            </label>
                        </div>

                        {selectedFile && (
                            <div className="mb-4 p-3 rounded-lg" style={{ backgroundColor: 'var(--color-surface-secondary)' }}>
                                <div className="flex items-center gap-2">
                                    <ImageIcon size={20} style={{ color: 'var(--color-primary-600)' }} />
                                    <span className="text-sm font-medium" style={{ color: 'var(--color-text)' }}>
                                        {selectedFile.name}
                                    </span>
                                    <span className="text-xs ml-auto" style={{ color: 'var(--color-text-secondary)' }}>
                                        {(selectedFile.size / 1024).toFixed(2)} KB
                                    </span>
                                </div>
                            </div>
                        )}

                        <div className="flex gap-3">
                            <button
                                onClick={processOCR}
                                disabled={!selectedFile || loading}
                                className="flex-1 py-3 px-6 rounded-lg font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                                style={{
                                    backgroundColor: 'var(--color-primary-600)',
                                    color: 'white'
                                }}
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="animate-spin" size={20} />
                                        Procesando...
                                    </>
                                ) : (
                                    <>
                                        <FileText size={20} />
                                        Extraer Texto
                                    </>
                                )}
                            </button>

                            {(selectedFile || result) && (
                                <button
                                    onClick={reset}
                                    className="py-3 px-6 rounded-lg font-semibold transition-all"
                                    style={{
                                        backgroundColor: 'var(--color-surface-secondary)',
                                        color: 'var(--color-text)',
                                        border: '2px solid var(--color-border)'
                                    }}
                                >
                                    Limpiar
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Información */}
                    <div
                        className="rounded-lg p-4"
                        style={{
                            backgroundColor: 'var(--color-primary-50)',
                            border: '1px solid var(--color-primary-200)'
                        }}
                    >
                        <h3 className="font-semibold mb-2" style={{ color: 'var(--color-primary-800)' }}>
                            ℹ️ Información
                        </h3>
                        <ul className="text-sm space-y-1" style={{ color: 'var(--color-primary-700)' }}>
                            <li>• <strong>OCR General:</strong> Extrae todo el texto visible en la imagen</li>
                            <li>• <strong>Factura:</strong> Extrae datos estructurados (RUC, fecha, productos, totales)</li>
                            <li>• Usa el modelo <strong>Llama 4 Maverick</strong> de Groq</li>
                            <li>• Los datos se procesan de forma segura en el backend</li>
                        </ul>
                    </div>
                </div>

                {/* Panel derecho - Resultados */}
                <div>
                    <div
                        className="rounded-lg p-6 h-full"
                        style={{
                            backgroundColor: 'var(--color-surface)',
                            border: '2px solid var(--color-border)'
                        }}
                    >
                        <h2 className="text-xl font-semibold mb-4" style={{ color: 'var(--color-text)' }}>
                            Resultados
                        </h2>

                        {error && (
                            <div
                                className="p-4 rounded-lg mb-4 flex items-start gap-3"
                                style={{
                                    backgroundColor: '#fee',
                                    border: '1px solid #fcc'
                                }}
                            >
                                <XCircle size={24} className="text-red-600 flex-shrink-0 mt-0.5" />
                                <div>
                                    <h3 className="font-semibold text-red-800 mb-1">Error</h3>
                                    <p className="text-sm text-red-700">{error}</p>
                                </div>
                            </div>
                        )}

                        {loading && (
                            <div className="flex flex-col items-center justify-center py-12">
                                <Loader2 className="animate-spin mb-4" size={48} style={{ color: 'var(--color-primary-600)' }} />
                                <p className="text-lg font-medium" style={{ color: 'var(--color-text)' }}>
                                    Procesando imagen con IA...
                                </p>
                                <p className="text-sm mt-2" style={{ color: 'var(--color-text-secondary)' }}>
                                    Esto puede tomar unos segundos
                                </p>
                            </div>
                        )}

                        {result && !loading && (
                            <div className="space-y-4">
                                <div
                                    className="p-4 rounded-lg flex items-start gap-3"
                                    style={{
                                        backgroundColor: '#efe',
                                        border: '1px solid #cfc'
                                    }}
                                >
                                    <CheckCircle size={24} className="text-green-600 flex-shrink-0 mt-0.5" />
                                    <div>
                                        <h3 className="font-semibold text-green-800 mb-1">¡Procesado exitosamente!</h3>
                                        <p className="text-sm text-green-700">
                                            Modelo: {result.model || 'llama-4-maverick'}
                                        </p>
                                    </div>
                                </div>

                                {/* Mostrar datos de factura si es tipo invoice */}
                                {ocrType === 'invoice' && result.invoice && (
                                    <div
                                        className="p-4 rounded-lg"
                                        style={{
                                            backgroundColor: 'var(--color-surface-secondary)',
                                            border: '1px solid var(--color-border)'
                                        }}
                                    >
                                        <h3 className="font-semibold mb-3" style={{ color: 'var(--color-text)' }}>
                                            📄 Datos de la Factura
                                        </h3>
                                        <div className="space-y-2 text-sm">
                                            {result.invoice.ruc && (
                                                <div className="flex justify-between">
                                                    <span style={{ color: 'var(--color-text-secondary)' }}>RUC:</span>
                                                    <span className="font-medium" style={{ color: 'var(--color-text)' }}>
                                                        {result.invoice.ruc}
                                                    </span>
                                                </div>
                                            )}
                                            {result.invoice.razonSocial && (
                                                <div className="flex justify-between">
                                                    <span style={{ color: 'var(--color-text-secondary)' }}>Razón Social:</span>
                                                    <span className="font-medium" style={{ color: 'var(--color-text)' }}>
                                                        {result.invoice.razonSocial}
                                                    </span>
                                                </div>
                                            )}
                                            {result.invoice.numeroFactura && (
                                                <div className="flex justify-between">
                                                    <span style={{ color: 'var(--color-text-secondary)' }}>N° Factura:</span>
                                                    <span className="font-medium" style={{ color: 'var(--color-text)' }}>
                                                        {result.invoice.numeroFactura}
                                                    </span>
                                                </div>
                                            )}
                                            {result.invoice.fecha && (
                                                <div className="flex justify-between">
                                                    <span style={{ color: 'var(--color-text-secondary)' }}>Fecha:</span>
                                                    <span className="font-medium" style={{ color: 'var(--color-text)' }}>
                                                        {result.invoice.fecha}
                                                    </span>
                                                </div>
                                            )}
                                            {result.invoice.total && (
                                                <div className="flex justify-between pt-2 border-t" style={{ borderColor: 'var(--color-border)' }}>
                                                    <span className="font-semibold" style={{ color: 'var(--color-text)' }}>Total:</span>
                                                    <span className="font-bold text-lg" style={{ color: 'var(--color-primary-600)' }}>
                                                        S/ {result.invoice.total}
                                                    </span>
                                                </div>
                                            )}
                                        </div>

                                        {result.invoice.productos && result.invoice.productos.length > 0 && (
                                            <div className="mt-4">
                                                <h4 className="font-semibold mb-2" style={{ color: 'var(--color-text)' }}>
                                                    Productos:
                                                </h4>
                                                <div className="space-y-2">
                                                    {result.invoice.productos.map((prod, idx) => (
                                                        <div
                                                            key={idx}
                                                            className="p-2 rounded text-xs"
                                                            style={{ backgroundColor: 'var(--color-surface)' }}
                                                        >
                                                            <div className="font-medium" style={{ color: 'var(--color-text)' }}>
                                                                {prod.descripcion}
                                                            </div>
                                                            <div className="flex justify-between mt-1" style={{ color: 'var(--color-text-secondary)' }}>
                                                                <span>Cant: {prod.cantidad}</span>
                                                                <span>P.U: S/ {prod.precioUnitario}</span>
                                                                <span className="font-medium">Total: S/ {prod.total}</span>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Texto extraído */}
                                <div
                                    className="p-4 rounded-lg"
                                    style={{
                                        backgroundColor: 'var(--color-surface-secondary)',
                                        border: '1px solid var(--color-border)'
                                    }}
                                >
                                    <h3 className="font-semibold mb-2" style={{ color: 'var(--color-text)' }}>
                                        📝 Texto Extraído
                                    </h3>
                                    <pre
                                        className="text-sm whitespace-pre-wrap font-mono p-3 rounded max-h-96 overflow-y-auto"
                                        style={{
                                            backgroundColor: 'var(--color-surface)',
                                            color: 'var(--color-text)'
                                        }}
                                    >
                                        {result.text || result.rawText || 'No se extrajo texto'}
                                    </pre>
                                </div>

                                {/* JSON Raw (para debugging) */}
                                {result.data && (
                                    <details className="mt-4">
                                        <summary
                                            className="cursor-pointer font-semibold p-2 rounded"
                                            style={{
                                                backgroundColor: 'var(--color-surface-secondary)',
                                                color: 'var(--color-text)'
                                            }}
                                        >
                                            Ver JSON completo
                                        </summary>
                                        <pre
                                            className="text-xs mt-2 p-3 rounded overflow-x-auto"
                                            style={{
                                                backgroundColor: 'var(--color-surface)',
                                                color: 'var(--color-text)'
                                            }}
                                        >
                                            {JSON.stringify(result.data, null, 2)}
                                        </pre>
                                    </details>
                                )}
                            </div>
                        )}

                        {!result && !loading && !error && (
                            <div className="flex flex-col items-center justify-center py-12 text-center">
                                <FileText size={64} style={{ color: 'var(--color-text-secondary)' }} className="mb-4 opacity-30" />
                                <p className="text-lg font-medium" style={{ color: 'var(--color-text-secondary)' }}>
                                    Los resultados aparecerán aquí
                                </p>
                                <p className="text-sm mt-2" style={{ color: 'var(--color-text-secondary)' }}>
                                    Sube una imagen y haz clic en "Extraer Texto"
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}

export default OCRReader
