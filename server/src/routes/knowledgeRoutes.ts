import { Router } from 'express';
import {
  listKnowledgeDocuments,
  searchKnowledgeDocuments,
} from '../controllers/knowledgeController.ts';
import { requireSession } from '../middleware/session.ts';

const knowledgeRouter = Router();

knowledgeRouter.get('/knowledge/documents', requireSession, listKnowledgeDocuments);
knowledgeRouter.get('/knowledge/search', requireSession, searchKnowledgeDocuments);

export default knowledgeRouter;
