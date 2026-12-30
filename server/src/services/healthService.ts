import { getDatabaseHealth, type DatabaseHealth } from '../config/database.ts';
import { getServerConfig } from '../config/env.ts';
import { getPineconeHealth, type PineconeHealth } from './rag/pineconeService.ts';

export interface SystemHealthResponse {
  status: 'ok' | 'degraded';
  service: 'CampusGenie API';
  timestamp: string;
  environment: 'development' | 'production' | 'test';
  database: DatabaseHealth;
  pinecone: PineconeHealth;
  capabilities: {
    aiConfigured: boolean;
    pineconeConfigured: boolean;
  };
}

export async function checkSystemHealth(): Promise<SystemHealthResponse> {
  const config = getServerConfig();
  const [database, pinecone] = await Promise.all([
    getDatabaseHealth(),
    getPineconeHealth(),
  ]);

  const degraded =
    database.status === 'unavailable' || pinecone.status === 'unavailable';

  return {
    status: degraded ? 'degraded' : 'ok',
    service: 'CampusGenie API',
    timestamp: new Date().toISOString(),
    environment: config.nodeEnv,
    database,
    pinecone,
    capabilities: {
      aiConfigured: Boolean(config.geminiApiKey),
      pineconeConfigured: pinecone.configured,
    },
  };
}
