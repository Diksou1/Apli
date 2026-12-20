// Procesar datos del OCR y cargar en el formulario
const handleProcesarDatosOCR = (datosOCR) => {
    // 1. Cargar Cliente
    if (datosOCR.razonSocial) {
        setBusquedaCliente(datosOCR.razonSocial);
        // Intentar buscar cliente existente en la lista
        const clienteExistente = clientes.find(c =>
            (c.razonSocial && c.razonSocial.toLowerCase() === datosOCR.razonSocial.toLowerCase()) ||
            (c.nombres && `${c.nombres} ${c.apellidos}`.toLowerCase() === datosOCR.razonSocial.toLowerCase()) ||
            (c.numeroDocumento === datosOCR.ruc)
        );

        if (clienteExistente) {
            handleSeleccionarCliente(clienteExistente);
        } else {
            // Cliente nuevo temporal
            const nuevoCliente = {
                id: 'temp_' + Date.now(),
                nombres: datosOCR.razonSocial,
                numeroDocumento: datosOCR.ruc || '',
                tipoDocumento: datosOCR.ruc && datosOCR.ruc.length === 11 ? 'RUC' : 'DNI'
            };
            setClienteSeleccionado(nuevoCliente);
            setFormData(prev => ({
                ...prev,
                cliente: datosOCR.razonSocial,
                clienteId: nuevoCliente.id
            }));
        }
    }

    // 2. Cargar Productos
    if (datosOCR.productos && Array.isArray(datosOCR.productos)) {
        const nuevosProductos = datosOCR.productos.map(p => ({
            id: 'ocr_' + Math.random().toString(36).substr(2, 9),
            nombre: p.descripcion,
            cantidad: Number(p.cantidad),
            precio: Number(p.precioUnitario),
            precioSinImpuesto: Number(p.precioUnitario) / 1.18, // Asumiendo precio con IGV
            subtotal: Number(p.total),
            descuento: 0,
            descuentoPorcentaje: 0,
            presentacion: 'Unidad',
            productoOriginal: {
                nombre: p.descripcion,
                codigoInterno: 'OCR-ITEM',
                precio: Number(p.precioUnitario)
            }
        }));
        setProductosSeleccionados(nuevosProductos);
    }

    // 3. Cargar Totales y Fecha
    let fechaFormateada = getCurrentDateSync();
    if (datosOCR.fecha) {
        // Intentar parsear DD/MM/YYYY
        const partes = datosOCR.fecha.split('/');
        if (partes.length === 3) {
            fechaFormateada = `${partes[2]}-${partes[1]}-${partes[0]}`;
        } else {
            fechaFormateada = datosOCR.fecha; // Asumir YYYY-MM-DD
        }
    }

    setFormData(prev => ({
        ...prev,
        fecha: fechaFormateada,
        subtotal: Number(datosOCR.subtotal) || 0,
        impuesto: Number(datosOCR.igv) || 0,
        total: Number(datosOCR.total) || 0,
        observaciones: `Datos extraídos automáticamente mediante OCR.`
    }));

    // Cerrar modal OCR y abrir modal de creación
    setShowOCRModal(false);
    setShowCrearCotizacion(true);

    alert('✅ Datos cargados correctamente. Revise la cotización antes de guardar.');
}
