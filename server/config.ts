import { supabaseVerifier } from './auth.ts';
import { connect } from './database.ts';

export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`The ${name} setting is missing.`);
  return value;
}

export const openDatabase = () => connect(env('DATABASE_URL'), env('DATABASE_PASSWORD'));
export const openVerifier = () => supabaseVerifier(env('VITE_SUPABASE_URL').replace(/\/$/, ''));
