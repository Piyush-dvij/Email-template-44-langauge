import * as path from 'path';
import { config as loadEnv } from 'dotenv';

export const ENV_PATH = path.resolve(__dirname, '.env');
const fromFile =
  loadEnv({ path: ENV_PATH, override: true, quiet: true }).parsed || {};

export function env(key: string, fallback = ''): string {
  const fileValue = fromFile[key];
  if (typeof fileValue === 'string' && fileValue.trim() !== '') {
    return fileValue.trim();
  }
  const processValue = process.env[key];
  if (typeof processValue === 'string' && processValue.trim() !== '') {
    return processValue.trim();
  }
  return fallback;
}

export function envInt(key: string, fallback: number): number {
  const n = parseInt(env(key, String(fallback)), 10);
  return Number.isFinite(n) ? n : fallback;
}

export function envBool(key: string): boolean {
  return env(key).toLowerCase() === 'true';
}