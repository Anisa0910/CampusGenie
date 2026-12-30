import crypto from 'node:crypto';

export interface ServerConfig {
  port: number;
  nodeEnv: 'development' | 'production' | 'test';
  mongodbUri: string;
  mongodbDbName: string;
  geminiApiKey: string;
  pineconeApiKey: string;
  pineconeIndexName: string;
  pineconeHost: string;
  pineconeNamespace: string;
  appUrl: string;
  sessionSecret: string;
  adminPasscode: string;
}

let cachedSessionSecret: string | null = null;

function resolveSessionSecret(): string {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv) {
    return fromEnv;
  }
  if (!cachedSessionSecret) {
    cachedSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return cachedSessionSecret;
}

export function getServerConfig(): ServerConfig {
  const rawPort = Number(process.env.PORT || 3000);
  const port = Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : 3000;

  const rawEnv = process.env.NODE_ENV;
  const nodeEnv: ServerConfig['nodeEnv'] =
    rawEnv === 'production' || rawEnv === 'test' ? rawEnv : 'development';

  return {
    port,
    nodeEnv,
    mongodbUri: (process.env.MONGODB_URI ?? '').trim(),
    mongodbDbName: (process.env.MONGODB_DB_NAME ?? 'campusgenie').trim() || 'campusgenie',
    geminiApiKey: (process.env.GEMINI_API_KEY ?? '').trim(),
    pineconeApiKey: (process.env.PINECONE_API_KEY ?? '').trim(),
    pineconeIndexName:
      (process.env.PINECONE_INDEX_NAME ?? 'campusgenie-knowledge').trim() ||
      'campusgenie-knowledge',
    pineconeHost: (process.env.PINECONE_HOST ?? '').trim(),
    pineconeNamespace:
      (process.env.PINECONE_NAMESPACE ?? 'campusgenie-docs').trim() || 'campusgenie-docs',
    appUrl: (process.env.APP_URL ?? '').trim(),
    sessionSecret: resolveSessionSecret(),
    adminPasscode: (process.env.ADMIN_PASSCODE ?? '').trim(),
  };
}

export function isDemoMode(): boolean {
  if (process.env.DEMO_LOGIN_ENABLED?.trim().toLowerCase() === 'false') {
    return false;
  }
  const rawEnv = process.env.NODE_ENV;
  if (rawEnv === 'production' && process.env.DEMO_LOGIN_ENABLED?.trim().toLowerCase() !== 'true') {
    return false;
  }
  return true;
}

