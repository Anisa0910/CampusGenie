export type SupportedLanguage = 'auto' | 'en' | 'hi' | 'kn' | 'ur';
export type ThemeMode = 'light' | 'dark';

export type DatabaseStatus = 'connected' | 'not_configured' | 'unavailable';

export interface SystemHealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  timestamp: string;
  environment: string;
  database: {
    configured: boolean;
    status: DatabaseStatus;
    databaseName: string | null;
    message: string;
  };
  pinecone?: {
    configured: boolean;
    status: DatabaseStatus;
    indexName: string;
    namespace: string;
    embeddingModel: string;
    dimension: number;
    metric: string;
    textField: string;
    recordCount: number | null;
    message: string;
  };
  capabilities: {
    aiConfigured: boolean;
    pineconeConfigured?: boolean;
  };
}
