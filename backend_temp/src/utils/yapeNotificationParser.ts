/**
 * Parser de notificaciones / comprobantes Yape (texto OCR o notificación).
 */
const normalize = (text) => String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
export function parseAmount(raw) {
    const patterns = [
        /S\/\s*\.?\s*([\d]+(?:[.,]\d{1,2})?)/i,
        /s\/\.\s*([\d]+(?:[.,]\d{1,2})?)/i,
        /(?:monto|importe|recibiste|yapearon|enviaron|pagaste|pagado)\s*(?:de\s*)?S\/\s*\.?\s*([\d]+(?:[.,]\d{1,2})?)/i,
        /([\d]+(?:[.,]\d{1,2})?)\s*soles?/i,
    ];
    for (const re of patterns) {
        const m = raw.match(re);
        if (m?.[1]) {
            const n = parseFloat(m[1].replace(',', '.'));
            if (!Number.isNaN(n) && n > 0)
                return n;
        }
    }
    return null;
}
export function parseName(raw) {
    const patterns = [
        /([A-Za-zÁÉÍÓÚÑáéíóúñ*][A-Za-zÁÉÍÓÚÑáéíóúñ*' .#]{1,40}?)\s+te\s+envi[oó]\s+un\s+pago/i,
        /yape!?\s*([^\n]+?)\s+te\s+(?:envi[oó]|yape[oó])/i,
        /(?:de|from|para|a)\s*:\s*(.+?)(?:\n|$)/i,
        /(?:te\s+yapearon|recibiste|te\s+enviaron|enviaste\s+a)[^\n]*\n\s*(?:de|a)\s*:?\s*(.+?)(?:\n|$)/i,
        /(?:de|from|para|a)\s+([A-Za-zÁÉÍÓÚÑáéíóúñ][A-Za-zÁÉÍÓÚÑáéíóúñ\s'.-]{2,}?)(?:\s*[-–]\s*\d|\n|$)/i,
        /yapearon\s+S\/[^\n]+\n\s*(.+?)(?:\n|$)/i,
        /(?:nombre|pagador)\s*:?\s*(.+?)(?:\n|$)/i,
    ];
    for (const re of patterns) {
        const m = raw.match(re);
        if (m?.[1]) {
            const name = m[1].trim().replace(/\s+/g, ' ');
            if (name.length >= 2 && !/^s\//i.test(name) && !/^\d+$/.test(name))
                return name;
        }
    }
    return null;
}
export function parsePhone(raw) {
    const patterns = [
        /(?:celular|telefono|tel\.?|nro\.?)\s*:?\s*(\d{9,11})/i,
        /[-–]\s*(\d{9})(?:\s|$)/,
        /\b(9\d{8})\b/,
    ];
    for (const re of patterns) {
        const m = raw.match(re);
        if (m?.[1])
            return m[1].replace(/\D/g, '');
    }
    return null;
}
/** Código de seguridad del comprobante Yape (3–8 caracteres alfanuméricos). */
export function parseSecurityCode(raw) {
    const patterns = [
        /(?:cod(?:igo)?\.?\s*(?:de\s*)?seguridad|c[oó]d\.?\s*seg\.?|security\s*code)\s*:?\s*([A-Z0-9](?:\s*[A-Z0-9]){2,7})/i,
        /(?:cod(?:igo)?\.?\s*(?:de\s*)?seguridad|c[oó]d\.?\s*seg\.?)\s+([A-Z0-9](?:\s*[A-Z0-9]){2,7})/i,
        /\bseguridad\s*:?\s*([A-Z0-9](?:\s*[A-Z0-9]){2,7})\b/i,
    ];
    for (const re of patterns) {
        const m = raw.match(re);
        if (m?.[1]) {
            const code = m[1].replace(/\s+/g, '').toUpperCase();
            if (code.length >= 3 && code.length <= 8) return code;
        }
    }
    return null;
}

/** Número de operación Yape. */
export function parseOperationNumber(raw) {
    const patterns = [
        /(?:n[uú]mero\s*(?:de\s*)?operaci[oó]n|nro\.?\s*operaci[oó]n|operaci[oó]n)\s*:?\s*(\d{6,12})/i,
        /\boperaci[oó]n\s+(\d{6,12})\b/i,
    ];
    for (const re of patterns) {
        const m = raw.match(re);
        if (m?.[1]) return m[1];
    }
    return null;
}
export function parseSecurityCodeFromMessage(text) {
    const trimmed = String(text || '').trim();
    if (/^[A-Z0-9]{3,8}$/i.test(trimmed)) return trimmed.toUpperCase();
    return parseSecurityCode(trimmed);
}
function hashText(s) {
    let hash = 0;
    for (let i = 0; i < s.length; i++) {
        hash = (hash << 5) - hash + s.charCodeAt(i);
        hash |= 0;
    }
    return Math.abs(hash);
}
export function buildYapeUniqueId(parsed, raw) {
    const base = `${parsed.monto}|${parsed.fullName}|${parsed.telefono || ''}|${normalize(raw).slice(0, 120)}`;
    return `arp_${hashText(base)}_${Date.now()}`;
}
export function buildNotificationUniqueId(raw, dayKey) {
    const base = normalize(raw).toLowerCase().replace(/\s+/g, ' ');
    return `arpn_${hashText(base)}_${base.length}_${dayKey || 'na'}`;
}
export function parseYapeNotification(rawText) {
    const raw = String(rawText || '').trim();
    const errors = [];
    if (!raw) {
        return { ok: false, errors: ['Sin texto para analizar.'] };
    }
    const looksYape = /yape|yapearon|te\s+envi[oó]|te\s+enviaron|comprobante|pago\s+exitoso|pago\s+realizado|operaci[oó]n\s+exitosa|confirmaci[oó]n\s+de\s+pago/i.test(raw);
    if (!looksYape) {
        errors.push('No parece un comprobante o notificación de Yape.');
    }
    const monto = parseAmount(raw);
    const fullName = parseName(raw);
    const telefono = parsePhone(raw);
    const codigoSeguridad = parseSecurityCode(raw);
    const numeroOperacion = parseOperationNumber(raw);
    const parsedDate = parsePaymentDate(raw);
    const paymentAt = (parsedDate || new Date()).toISOString();
    if (!monto)
        errors.push('No se detectó el monto.');
    if (!fullName)
        errors.push('No se detectó el nombre del pagador.');
    if (errors.length) {
        return {
            ok: false,
            errors,
            data: {
                monto: monto || 0,
                fullName: fullName || '',
                telefono,
                codigoSeguridad,
                numeroOperacion,
                paymentAt,
                hasExplicitDate: !!parsedDate,
                raw,
                source: 'ocr',
                uniqueId: '',
            },
        };
    }
    const data = {
        monto: monto,
        fullName: fullName,
        telefono,
        codigoSeguridad,
        numeroOperacion,
        paymentAt,
        hasExplicitDate: !!parsedDate,
        raw,
        source: 'ocr',
        uniqueId: '',
    };
    data.uniqueId = buildYapeUniqueId(data, raw);
    return { ok: true, errors: [], data };
}
export function formatSolesChat(amount) {
    const n = Number(amount) || 0;
    const isWhole = Math.abs(n - Math.round(n)) < 0.001;
    return isWhole ? String(Math.round(n)) : n.toFixed(2);
}

/** Extrae fecha/hora de un texto de notificación Yape; null si no se puede. */
export function parsePaymentDate(rawText) {
    const raw = String(rawText || '');
    const patterns = [
        /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/,
        /(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/,
    ];
    for (const re of patterns) {
        const m = raw.match(re);
        if (!m) continue;
        try {
            let y, mo, d, hh = 0, mm = 0, ss = 0;
            if (m[1].length === 4) {
                y = Number(m[1]); mo = Number(m[2]); d = Number(m[3]);
                hh = Number(m[4] || 0); mm = Number(m[5] || 0); ss = Number(m[6] || 0);
            } else {
                d = Number(m[1]); mo = Number(m[2]); y = Number(m[3]);
                if (y < 100) y += 2000;
                hh = Number(m[4] || 0); mm = Number(m[5] || 0); ss = Number(m[6] || 0);
            }
            const dt = new Date(y, mo - 1, d, hh, mm, ss);
            if (!Number.isNaN(dt.getTime())) return dt;
        } catch { /* ignore */ }
    }
    return null;
}
