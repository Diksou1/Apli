import fs from 'fs';
import path from 'path';

const logFile = path.join(process.cwd(), 'server.log');

const writeToFile = (msg: string) => {
  try {
    fs.appendFileSync(logFile, `${msg}\n`);
  } catch (e) {
    // console.error('Error writing to log file', e);
  }
};

export const logger = {
  info: (message: string, data?: any) => {
    const formatted = `[INFO] ${new Date().toISOString()} - ${message} ${data ? JSON.stringify(data) : ''}`;
    console.log(formatted);
    writeToFile(formatted);
  },
  error: (message: string, error?: any) => {
    const formatted = `[ERROR] ${new Date().toISOString()} - ${message} ${error ? (error.stack || JSON.stringify(error)) : ''}`;
    console.error(formatted);
    writeToFile(formatted);
  },
  warn: (message: string, data?: any) => {
    const formatted = `[WARN] ${new Date().toISOString()} - ${message} ${data ? JSON.stringify(data) : ''}`;
    console.warn(formatted);
    writeToFile(formatted);
  },
  debug: (message: string, data?: any) => {
    if (process.env.NODE_ENV === 'development') {
      const formatted = `[DEBUG] ${new Date().toISOString()} - ${message} ${data ? JSON.stringify(data) : ''}`;
      console.log(formatted);
      writeToFile(formatted);
    }
  },
};

