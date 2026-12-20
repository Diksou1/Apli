import { Storage } from "@google-cloud/storage";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { logger } from "../utils/logger.js";

// Configuración de la cuenta de servicio
const KEY_FILE_PATH_ROOT = path.join(process.cwd(), "config", "service-account.json");
const KEY_FILE_PATH_SRC = path.join(process.cwd(), "src", "config", "service-account.json");

let storage: Storage;

const GCP_PROJECT_ID = process.env.GCP_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || "cubic-9dfb1";

try {
  if (fs.existsSync(KEY_FILE_PATH_ROOT)) {
    storage = new Storage({
      keyFilename: KEY_FILE_PATH_ROOT,
      projectId: GCP_PROJECT_ID,
    });
    logger.info("Google Cloud Storage inicializado con credenciales de root/config.");
  } else if (fs.existsSync(KEY_FILE_PATH_SRC)) {
    storage = new Storage({
      keyFilename: KEY_FILE_PATH_SRC,
      projectId: GCP_PROJECT_ID,
    });
    logger.info("Google Cloud Storage inicializado con credenciales de src/config.");
  } else {
    // Si no hay archivo, Google buscará automáticamente en GOOGLE_APPLICATION_CREDENTIALS o en el entorno del servicio (Cloud Run)
    storage = new Storage({
      projectId: GCP_PROJECT_ID,
    });
    logger.info(`Google Cloud Storage inicializado con credenciales de entorno (Project: ${GCP_PROJECT_ID}).`);
  }
} catch (error) {
  logger.error("Error al inicializar Google Cloud Storage:", error);
  // Fallback para evitar que el servidor no arranque si falla la conexión inicial
  storage = new Storage({
    projectId: GCP_PROJECT_ID,
  });
}

const BUCKET_NAME = "iconos-crm-media";
const bucket = storage.bucket(BUCKET_NAME);

// Caché para URLs firmadas para evitar llamadas excesivas a la API de GCS
const urlCache = new Map<string, { url: string; expiresAt: number }>();
const CACHE_TTL = 50 * 60 * 1000; // 50 minutos (las URLs duran 1 hora)

async function checkStorageQuota(additionalBytes: number, slotId: string = 'slot-1'): Promise<void> {
  const { query } = await import("../config/database.js");
  const { SettingsModel } = await import("../models/Settings.js");
  
  // 1. Obtener uso actual
  try {
    const statsResult = await query(
      "SELECT SUM(file_size) as total_used FROM messages WHERE slot_id = $1",
      [slotId]
    );
    const totalUsed = parseInt(statsResult.rows[0].total_used || "0", 10);

    // 2. Definir límites
    const limitValue = await SettingsModel.get('storage_limit_bytes', undefined, slotId);
    const limit = parseInt(limitValue || String(1024 * 1024 * 1024), 10);

    if (totalUsed + additionalBytes > limit) {
      throw new Error(`Límite de almacenamiento excedido (${Math.round(totalUsed / 1024 / 1024)}MB / ${Math.round(limit / 1024 / 1024)}MB).`);
    }
  } catch (error) {
    throw error;
  }
}

async function optimizeMediaBeforeUpload(tempPath: string, type: string): Promise<{ path: string; mimetype: string }> {
  try {
    const os = await import("os");
    const path = await import("path");
    const fs = await import("fs");

    if (type === 'image') {
      const webpPath = path.join(os.tmpdir(), `opt_${Date.now()}.webp`);
      const { default: ffmpeg } = await import("fluent-ffmpeg");
      const { default: ffmpegPath } = await import("ffmpeg-static");
      
      if (ffmpegPath) {
        ffmpeg.setFfmpegPath(ffmpegPath);
      }
      
      return new Promise((resolve) => {
        ffmpeg(tempPath)
          .outputOptions(['-q:v 75', '-vf scale=1200:-1:force_original_aspect_ratio=decrease'])
          .toFormat('webp')
          .on('end', () => resolve({ path: webpPath, mimetype: 'image/webp' }))
          .on('error', (err) => {
            logger.warn("ffmpeg optimization error", err);
            resolve({ path: tempPath, mimetype: 'image/jpeg' });
          })
          .save(webpPath);
      });
    }
  } catch (e) {
    logger.warn("Optimización fallida, subiendo original", e);
  }
  return { path: tempPath, mimetype: '' }; // Sin cambios
}

/**
 * Genera un hash SHA-256 de un archivo o buffer.
 */
function generateFileHash(data: Buffer | string): string {
  const hash = crypto.createHash('sha256');
  if (Buffer.isBuffer(data)) {
    hash.update(data);
  } else {
    // Es una ruta de archivo
    hash.update(fs.readFileSync(data));
  }
  return hash.digest('hex');
}
/**
 * @param file Objeto de archivo (compatible con Multer)
 * @param type Tipo de multimedia (image, video, audio, document)
 * @returns Objeto con ruta interna (destination) y tamaño (size)
 */
export async function uploadFileToStorage(
  file: { buffer?: Buffer; path?: string; originalname: string; mimetype: string },
  type: string,
  slotId: string = 'slot-1'
): Promise<{ destination: string; size: number; hash: string }> {
  try {
    const fileData = file.buffer || file.path!;
    const fileHash = generateFileHash(fileData);

    // 1. Verificar deduplicación en la base de datos (con protección ante errores)
    try {
      const { query } = await import("../config/database.js");
      const existingResult = await query(
        "SELECT media_url, file_size FROM messages WHERE file_hash = $1 AND is_deleted IS NOT TRUE LIMIT 1",
        [fileHash]
      );

      if (existingResult.rows.length > 0) {
        const existing = existingResult.rows[0];
        logger.info(`Deduplicación activa: usando archivo existente para hash ${fileHash}`);
        return { 
          destination: existing.media_url, 
          size: parseInt(existing.file_size, 10),
          hash: fileHash 
        };
      }
    } catch (e) {
      logger.warn("Deduplicación fallida (DB error), procediendo con subida", e);
    }

    const destination = `global/${type}s/${Date.now()}-${file.originalname.replace(/\s+/g, "_")}`;
    const blob = bucket.file(destination);
    
    let size = 0;
    if (file.buffer) {
      size = file.buffer.length;
    } else if (file.path) {
      size = fs.statSync(file.path).size;
    }

    let finalPath = file.path;
    let finalMime = file.mimetype;

    if (file.path) {
      const optimized = await optimizeMediaBeforeUpload(file.path, type);
      if (optimized.path !== file.path) {
        finalPath = optimized.path;
        finalMime = optimized.mimetype;
      }
    }

    if (file.buffer) {
      size = file.buffer.length;
    } else if (finalPath) {
      size = fs.statSync(finalPath).size;
    }

    // Verificar cuota antes de subir
    await checkStorageQuota(size, slotId);

    if (file.buffer) {
      size = file.buffer.length;
      await blob.save(file.buffer, {
        resumable: false,
        contentType: file.mimetype,
      });
    } else if (finalPath) {
      await bucket.upload(finalPath, {
        destination,
        resumable: false,
        metadata: {
          contentType: finalMime,
        },
      });
      // Limpiar archivo optimizado temporal si se creó uno nuevo
      if (finalPath !== file.path) {
        try { fs.unlinkSync(finalPath); } catch (e) {}
      }
    } else {
      throw new Error("El archivo no tiene buffer ni ruta local.");
    }

    logger.info(`Archivo subido a GCS: ${destination} (${size} bytes) [Hash: ${fileHash}]`);
    return { destination, size, hash: fileHash };
  } catch (error: any) {
    logger.error("Error al subir archivo a GCS:", {
      error: error.message,
      stack: error.stack,
      fileName: file.originalname,
      type
    });
    throw error;
  }
}

/**
 * Genera una URL firmada (temporal) para visualizar un archivo privado.
 * @param filePath Ruta interna del archivo en el bucket
 * @returns URL firmada válida por 1 hora
 */
export async function getSignedUrl(filePath: string): Promise<string> {
  if (!filePath) return "";
  
  // Si la ruta ya es una URL pública (fallback para compatibilidad), la devolvemos tal cual
  if (filePath.startsWith("http") || filePath.startsWith("/uploads/")) {
    return filePath;
  }

  try {
    // 1. Verificar caché
    const cached = urlCache.get(filePath);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.url;
    }

    const file = bucket.file(filePath);

    // 2. Generar URL firmada efectiva por 1 hora
    const [url] = await file.getSignedUrl({
      version: 'v4',
      action: 'read',
      expires: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 días
    });

    // 3. Guardar en caché
    urlCache.set(filePath, {
      url,
      expiresAt: Date.now() + CACHE_TTL,
    });

    return url;
  } catch (error) {
    logger.error(`Error al generar URL firmada para ${filePath}:`, error);
    return "";
  }
}

/**
 * Elimina un archivo de Google Cloud Storage.
 * @param filePath Ruta interna del archivo en el bucket
 */
export async function deleteFileFromStorage(filePath: string): Promise<void> {
  if (!filePath || filePath.startsWith("http") || filePath.startsWith("/uploads/")) {
    return;
  }

  try {
    const file = bucket.file(filePath);
    await file.delete();
    logger.info(`Archivo eliminado de GCS: ${filePath}`);
  } catch (error) {
    logger.error(`Error al eliminar archivo de GCS ${filePath}:`, error);
  }
}
