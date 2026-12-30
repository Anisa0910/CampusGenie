import { AppError } from '../../middleware/errorHandler.ts';
import { getGeminiClient } from '../gemini/geminiClient.ts';

export const GEMINI_EMBEDDING_MODEL = 'gemini-embedding-2';
const EMBED_BATCH_SIZE = 20;

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) {
    return [];
  }

  const ai = getGeminiClient();
  if (!ai) {
    throw new AppError(
      'Gemini API key is not configured on the server for document embeddings.',
      503,
      'AI_NOT_CONFIGURED',
    );
  }

  const allVectors: number[][] = [];

  for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
    const batch = texts.slice(i, i + EMBED_BATCH_SIZE);
    try {
      const response = await ai.models.embedContent({
        model: GEMINI_EMBEDDING_MODEL,
        contents: batch.map((text) => ({ parts: [{ text }] })),
      });

      const embeddings = response.embeddings ?? [];
      if (embeddings.length !== batch.length) {
        throw new AppError(
          'Embedding service returned an incomplete set of vectors.',
          502,
          'EMBEDDING_INCOMPLETE',
        );
      }

      for (const item of embeddings) {
        if (!Array.isArray(item.values) || item.values.length === 0) {
          throw new AppError('Embedding vector was empty.', 502, 'EMBEDDING_EMPTY');
        }
        allVectors.push(item.values);
      }
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      const msg = error instanceof Error ? error.message.toUpperCase() : '';
      if (msg.includes('QUOTA') || msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        throw new AppError(
          'Embedding quota reached. Retry processing the document shortly.',
          429,
          'EMBEDDING_QUOTA',
        );
      }
      console.error('[embedding] Failed:', error instanceof Error ? error.name : 'UnknownError');
      throw new AppError(
        'Failed to generate document embeddings.',
        502,
        'EMBEDDING_FAILED',
      );
    }
  }

  return allVectors;
}

export async function embedQuery(queryText: string): Promise<number[]> {
  const vectors = await embedTexts([queryText]);
  return vectors[0] ?? [];
}
