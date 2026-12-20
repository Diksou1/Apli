import ffmpeg from 'fluent-ffmpeg';
import ffmpegPath from 'ffmpeg-static';
import path from 'path';
import { logger } from './logger.js';

// Configurar el path del binario
if (ffmpegPath) {
    ffmpeg.setFfmpegPath(ffmpegPath);
}

/**
 * Convierte un archivo de audio a MP3 compatible con WhatsApp
 * @param inputPath Ruta del archivo original
 * @returns Ruta del archivo convertido (.mp3)
 */
export const convertToMp3 = async (inputPath: string): Promise<string> => {
    const outputDir = path.dirname(inputPath);
    const outputFileName = `converted_${Date.now()}.mp3`;
    const outputPath = path.join(outputDir, outputFileName);

    return new Promise((resolve, reject) => {
        logger.info('Iniciando conversión a MP3', { inputPath, outputPath });

        ffmpeg(inputPath)
            .toFormat('mp3')
            .audioCodec('libmp3lame')
            .audioBitrate('64k') // MP3 at 64k is good for voice
            .audioChannels(1)    // Mono for voice
            .on('end', () => {
                logger.info('Conversión a MP3 finalizada con éxito');
                resolve(outputPath);
            })
            .on('error', (err: any) => {
                logger.error('Error en la conversión a MP3', err);
                reject(err);
            })
            .save(outputPath);
    });
};

/**
 * Audio para Instagram / Messenger DM: Meta lista formatos como m4a/aac, wav, mp4 — no webm/opus ni siempre mp3.
 */
export const convertToM4aAac = async (inputPath: string): Promise<string> => {
    const outputDir = path.dirname(inputPath);
    const outputFileName = `converted_${Date.now()}.m4a`;
    const outputPath = path.join(outputDir, outputFileName);

    return new Promise((resolve, reject) => {
        logger.info('Iniciando conversión a M4A (AAC) para Meta DM', { inputPath, outputPath });

        ffmpeg(inputPath)
            .outputOptions([
                '-vn',
                '-c:a',
                'aac',
                '-b:a',
                '64k',
                '-ac',
                '1',
                '-movflags',
                '+faststart',
            ])
            .on('end', () => {
                logger.info('Conversión a M4A (AAC) finalizada');
                resolve(outputPath);
            })
            .on('error', (err: any) => {
                logger.error('Error en la conversión a M4A', err);
                reject(err);
            })
            .save(outputPath);
    });
};
