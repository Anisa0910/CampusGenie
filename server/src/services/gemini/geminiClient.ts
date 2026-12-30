import { GoogleGenAI } from '@google/genai';
import { getServerConfig } from '../../config/env.ts';

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey = '';

export const CAMPUSGENIE_CHAT_MODEL = 'gemini-3.5-flash-lite';

export function getGeminiClient(): GoogleGenAI | null {
  const { geminiApiKey } = getServerConfig();
  if (!geminiApiKey) {
    return null;
  }

  if (!cachedClient || cachedApiKey !== geminiApiKey) {
    cachedClient = new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = geminiApiKey;
  }

  return cachedClient;
}
