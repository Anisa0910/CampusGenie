import { MongoClient, ServerApiVersion, type Db } from 'mongodb';
import { getServerConfig } from './env.ts';

export type DatabaseStatus = 'connected' | 'not_configured' | 'unavailable';

export interface DatabaseHealth {
  configured: boolean;
  status: DatabaseStatus;
  databaseName: string | null;
  message: string;
}

let client: MongoClient | null = null;
let connectingPromise: Promise<MongoClient> | null = null;
let lastFailureAt = 0;
let lastFailureError: Error | null = null;
let outageLogged = false;
const RETRY_COOLDOWN_MS = 20_000;

function isValidMongoUri(uri: string): boolean {
  return uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://');
}

function sanitizeErrorSummary(err: unknown): string {
  if (!(err instanceof Error)) {
    return 'UnknownError';
  }
  const name = err.name || 'DatabaseError';
  // Strip any embedded URIs or credentials if present in the message
  const msg = err.message || '';
  if (/tlsv1 alert internal error|SSL alert number 80/i.test(msg)) {
    return `${name}: TLS handshake rejected (check MongoDB Atlas Network Access IP allowlist)`;
  }
  if (/auth/i.test(msg) && /fail|invalid/i.test(msg)) {
    return `${name}: Authentication failed (verify database username and password)`;
  }
  if (/ENOTFOUND|querySrv/i.test(msg)) {
    return `${name}: DNS lookup failed for MongoDB cluster host`;
  }
  if (/ETIMEDOUT|timed out|ServerSelection/i.test(msg)) {
    return `${name}: Connection timed out`;
  }
  return name;
}

function logOutageOnce(_err: unknown): void {
  if (outageLogged) {
    return;
  }
  outageLogged = true;
  console.info(
    '[CampusGenie] Storage mode: server_memory (Atlas Network Access allowlist pending). Health details available at /api/health.',
  );
}

export async function connectToDatabase(options?: { forceRetry?: boolean }): Promise<Db | null> {
  const { mongodbUri, mongodbDbName } = getServerConfig();

  if (!mongodbUri || !isValidMongoUri(mongodbUri)) {
    return null;
  }

  if (client) {
    return client.db(mongodbDbName);
  }

  if (
    !options?.forceRetry &&
    lastFailureError &&
    Date.now() - lastFailureAt < RETRY_COOLDOWN_MS
  ) {
    throw lastFailureError;
  }

  if (!connectingPromise) {
    const newClient = new MongoClient(mongodbUri, {
      serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
      },
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
      maxPoolSize: 10,
    });

    newClient.on('close', () => {
      if (client === newClient) {
        client = null;
      }
    });

    connectingPromise = newClient
      .connect()
      .then((connected) => {
        client = connected;
        lastFailureAt = 0;
        lastFailureError = null;
        if (outageLogged) {
          outageLogged = false;
          console.info('[database] Reconnected to MongoDB Atlas.');
        }
        return connected;
      })
      .catch(async (error) => {
        client = null;
        lastFailureAt = Date.now();
        lastFailureError = error instanceof Error ? error : new Error('DatabaseConnectionError');
        logOutageOnce(lastFailureError);
        try {
          await newClient.close();
        } catch {
          // Ignore cleanup errors
        }
        throw lastFailureError;
      })
      .finally(() => {
        connectingPromise = null;
      });
  }

  const connectedClient = await connectingPromise;
  return connectedClient.db(mongodbDbName);
}

export async function tryConnectToDatabase(): Promise<Db | null> {
  try {
    return await connectToDatabase();
  } catch {
    return null;
  }
}

export async function getDatabaseHealth(): Promise<DatabaseHealth> {
  const { mongodbUri, mongodbDbName } = getServerConfig();

  if (!mongodbUri) {
    return {
      configured: false,
      status: 'not_configured',
      databaseName: null,
      message: 'MongoDB Atlas connection string is not configured on the server.',
    };
  }

  if (!isValidMongoUri(mongodbUri)) {
    return {
      configured: true,
      status: 'unavailable',
      databaseName: null,
      message: 'Configured MongoDB URI format is invalid.',
    };
  }

  try {
    const db = await connectToDatabase({ forceRetry: true });
    if (!db) {
      return {
        configured: false,
        status: 'not_configured',
        databaseName: null,
        message: 'MongoDB Atlas connection string is not configured on the server.',
      };
    }

    await db.command({ ping: 1 });
    return {
      configured: true,
      status: 'connected',
      databaseName: mongodbDbName,
      message: 'Connected to MongoDB Atlas.',
    };
  } catch (err) {
    const summary = sanitizeErrorSummary(err);
    logOutageOnce(err);
    const detail = summary.includes('IP allowlist')
      ? 'MongoDB Atlas rejected the TLS handshake. Ensure the container egress IP (or 0.0.0.0/0 for cloud previews) is allowed in Atlas Network Access.'
      : 'MongoDB Atlas is currently unreachable. Verify credentials and network access.';
    return {
      configured: true,
      status: 'unavailable',
      databaseName: null,
      message: detail,
    };
  }
}

export async function closeDatabaseConnection(): Promise<void> {
  if (client) {
    await client.close();
    client = null;
  }
}
