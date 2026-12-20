import { spawn } from 'child_process';

import axios from 'axios';
import fs from 'fs';
import path from 'path';
import os from 'os';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegPath from 'ffmpeg-static';
import { getWhatsAppService } from '../services/whatsappService.js';
import { logger } from './logger.js';
import { convertToMp3 } from './audioConverter.js';

// Setup ffmpeg binary for fluent-ffmpeg
if (ffmpegPath) {
  ffmpeg.setFfmpegPath(ffmpegPath);
}

/**
 * Recorta un segmento de vídeo y lo exporta a MP4 (H.264 + AAC o sin audio).
 * Usa ffmpeg del sistema (ffmpeg-static); más fiable que FFmpeg.wasm en el navegador.
 */
export async function trimVideoToMp4Segment(
  inputPath: string,
  startSec: number,
  endSec: number
): Promise<string> {
  const outputPath = path.join(
    os.tmpdir(),
    `trim_${Date.now()}_${Math.random().toString(36).slice(2)}.mp4`
  );
  const dur = Math.max(0.05, endSec - startSec);
  if (!ffmpegPath) {
    throw new Error('ffmpeg-static no está disponible');
  }

  const run = (args: string[]) =>
    new Promise<void>((resolve, reject) => {
      const p = spawn(ffmpegPath!, args, { stdio: ['ignore', 'ignore', 'pipe'] });
      let err = '';
      p.stderr?.on('data', (d: Buffer) => {
        err += d.toString();
      });
      p.on('error', reject);
      p.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(err.trim() || `ffmpeg terminó con código ${code}`));
      });
    });

  // -ss DESPUÉS de -i: el seek por tiempo es coherente con trimEnd/trimStart del cliente (evita desvíos de varios s).
  const encodeArgs = [
    '-y',
    '-i',
    inputPath,
    '-ss',
    String(startSec),
    '-t',
    String(dur),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    outputPath,
  ];

  try {
    await run(encodeArgs);
  } catch {
    await run([
      '-y',
      '-i',
      inputPath,
      '-ss',
      String(startSec),
      '-t',
      String(dur),
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '23',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-an',
      outputPath,
    ]);
  }

  if (!fs.existsSync(outputPath) || fs.statSync(outputPath).size < 32) {
    throw new Error('El recorte no generó un archivo de vídeo válido');
  }

  return outputPath;
}

/** Convierte un video a MP4 (H.264/AAC) para compatibilidad con WhatsApp/Meta. */
export async function convertVideoToMp4(inputPath: string): Promise<string> {
  const outputPath = path.join(os.tmpdir(), `converted_${Date.now()}.mp4`);

  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .toFormat('mp4')
      // Compatibility for WhatsApp: commonly H.264 + AAC
      .videoCodec('libx264')
      .audioCodec('aac')
      .on('end', () => resolve(outputPath))
      .on('error', (err) => reject(err))
      .save(outputPath);
  });
}

export async function convertWebpToPng(inputPath: string): Promise<string> {
  const outputPath = path.join(os.tmpdir(), `converted_${Date.now()}.png`);

  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .toFormat('png')
      .on('end', () => resolve(outputPath))
      .on('error', (err) => reject(err))
      .save(outputPath);
  });
}

function getFileSizeBytes(filePath: string): number {
  try {
    return fs.statSync(filePath).size;
  } catch {
    return 0;
  }
}

async function transcodeMp4(
  inputPath: string,
  videoKbps: number,
  audioKbps: number,
  maxHeight: number
): Promise<string> {
  const outputPath = path.join(os.tmpdir(), `compressed_${Date.now()}_${videoKbps}k.mp4`);

  return new Promise((resolve, reject) => {
    // Escala a un alto máximo para bajar tamaño; mantiene proporción
    const scaleFilter = `scale=-2:${maxHeight}:flags=lanczos`;

    ffmpeg(inputPath)
      .toFormat('mp4')
      .videoCodec('libx264')
      .audioCodec('aac')
      .videoBitrate(videoKbps, true)
      .audioBitrate(audioKbps)
      .outputOptions([
        '-preset', 'veryfast',
        '-movflags', '+faststart',
        '-pix_fmt', 'yuv420p',
      ])
      .videoFilters([scaleFilter])
      .on('end', () => resolve(outputPath))
      .on('error', (err) => reject(err))
      .save(outputPath);
  });
}

/**
 * Meta devuelve error "Archivo demasiado grande" si excede su límite.
 * Esta función intenta recomprimir (MP4 H.264/AAC) hasta quedar por debajo de `targetMaxBytes`.
 */
export async function compressVideoToMp4UnderSize(inputPath: string, targetMaxBytes: number): Promise<string> {
  const originalSize = getFileSizeBytes(inputPath);
  if (originalSize > 0 && originalSize <= targetMaxBytes) return inputPath;

  // Presets de bitrate (kbps) descendentes para reducir tamaño.
  // Para videos largos (ej. 7 min), incluso 350 kbps puede quedar > 15MB.
  // Vamos bajando también resolución (540p/360p) y bitrate.
  const attempts: Array<{ videoKbps: number; audioKbps: number; maxHeight: number }> = [
    { videoKbps: 900, audioKbps: 96, maxHeight: 720 },
    { videoKbps: 650, audioKbps: 96, maxHeight: 720 },
    { videoKbps: 500, audioKbps: 80, maxHeight: 540 },
    { videoKbps: 350, audioKbps: 64, maxHeight: 540 },
    { videoKbps: 280, audioKbps: 64, maxHeight: 360 },
    { videoKbps: 220, audioKbps: 48, maxHeight: 360 },
  ];

  let bestPath: string | null = null;
  let bestSize = Number.POSITIVE_INFINITY;

  for (const a of attempts) {
    try {
      const outPath = await transcodeMp4(inputPath, a.videoKbps, a.audioKbps, a.maxHeight);
      const outSize = getFileSizeBytes(outPath);

      if (outSize > 0 && outSize < bestSize) {
        bestPath = outPath;
        bestSize = outSize;
      }

      if (outSize > 0 && outSize <= targetMaxBytes) {
        return outPath;
      }
    } catch (err: any) {
      logger.warn('[MediaUtil] Recompresión de video fallida', err?.message);
    }
  }

  // Si no logramos bajar del target, devolvemos el más pequeño que hayamos generado.
  if (bestPath) return bestPath;
  return inputPath;
}

const SERVER_PORT = process.env.PORT || '3001';

/**
 * Si la URL es de localhost (o ruta relativa), descarga el archivo y lo sube a Meta 
 * para obtener un media_id que WhatsApp pueda usar.
 */
export async function processLocalhostMedia(url: string, mediaType: string, slotId: string = 'slot-1', companyId?: string): Promise<string | null> {
  let fetchUrl = url;
  if (!url || (typeof url !== 'string')) return null;
  if (!url.includes('localhost') && !url.includes('127.0.0.1')) {
    if (url.startsWith('/')) {
      fetchUrl = `http://127.0.0.1:${SERVER_PORT}${url}`;
    } else {
      return null;
    }
  }

  try {
    logger.info('[MediaUtil] Pre-procesando media de localhost...', { url: fetchUrl, mediaType });
    const axiosRes = await axios.get(fetchUrl, { responseType: 'arraybuffer' });
    const ext = path.extname(fetchUrl) || (mediaType === 'image' ? '.png' : (mediaType === 'audio' ? '.mp3' : '.mp4'));
    const fileName = `temp_media_${Date.now()}${ext}`;
    const tempPath = path.join(os.tmpdir(), fileName);
    fs.writeFileSync(tempPath, axiosRes.data);
    
    let contentType = String(axiosRes.headers['content-type'] || 'image/png');
    if (contentType.includes('octet-stream')) {
      if (mediaType === 'image') contentType = 'image/png';
      else if (mediaType === 'audio') contentType = 'audio/mpeg';
      else if (mediaType === 'video') contentType = 'video/mp4';
      else if (mediaType === 'document') contentType = 'application/pdf';
    }

    let uploadPath = tempPath;
    let uploadMime = contentType;

    if (mediaType === 'video') {
      const lowerExt = ext.toLowerCase();
      if (lowerExt !== '.mp4') {
        try {
          const convertedPath = await convertVideoToMp4(tempPath);
          uploadPath = convertedPath;
          uploadMime = 'video/mp4';
          try { fs.unlinkSync(tempPath); } catch (e) {}
        } catch (convErr: any) {
          logger.warn('[MediaUtil] Conversión a mp4 fallida', convErr?.message);
          uploadMime = String(contentType).includes('video/') ? String(contentType) : 'video/mp4';
        }
      }

      const TARGET_MAX_BYTES = 13 * 1024 * 1024;
      if (uploadMime === 'video/mp4') {
        const maybeCompressed = await compressVideoToMp4UnderSize(uploadPath, TARGET_MAX_BYTES);
        if (maybeCompressed !== uploadPath) {
          try { if (uploadPath !== tempPath) fs.unlinkSync(uploadPath); } catch (e) {}
          uploadPath = maybeCompressed;
          uploadMime = 'video/mp4';
        }
      }
    }

    if (mediaType === 'image') {
      const lowerExt = ext.toLowerCase();
      if (lowerExt === '.webp' || String(uploadMime).includes('webp')) {
        try {
          const convertedPath = await convertWebpToPng(tempPath);
          uploadPath = convertedPath;
          uploadMime = 'image/png';
          try { fs.unlinkSync(tempPath); } catch (e) {}
        } catch (webpErr: any) {
          logger.warn('[MediaUtil] Conversión WebP a PNG fallida', webpErr?.message);
        }
      }
    }

    if (mediaType === 'audio') {
      const lowerExt = ext.toLowerCase();
      if (lowerExt !== '.mp3') {
        try {
          const convertedPath = await convertToMp3(tempPath);
          uploadPath = convertedPath;
          uploadMime = 'audio/mpeg';
          try { fs.unlinkSync(tempPath); } catch (e) {}
        } catch (convErr: any) {
          logger.warn('[MediaUtil] Conversión a mp3 fallida', convErr?.message);
        }
      }
    }

    const whatsappService = await getWhatsAppService(companyId, slotId);
    const mediaId = await whatsappService.uploadMedia(uploadPath, mediaType as any, String(uploadMime));
    
    try { fs.unlinkSync(tempPath); } catch (e) {}
    if (uploadPath !== tempPath) {
      try { fs.unlinkSync(uploadPath); } catch (e) {}
    }
    
    return mediaId;
  } catch (error: any) {
    logger.error('[MediaUtil] Error procesando media de localhost:', error.message);
    return null;
  }
}
