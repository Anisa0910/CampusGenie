import { Router } from 'express';
import {
  deleteAdminChat,
  deleteAdminUser,
  getAdminDashboardStats,
  getAssistantConfig,
  getPlatformAnalytics,
  getPlatformSettings,
  getSecurityAuditLogs,
  listAdminChats,
  listAdminUsers,
  updateAssistantConfig,
  updatePlatformSettings,
  updateUserStatus,
} from '../controllers/adminPlatformController.ts';
import { requireAdminSession } from '../middleware/adminAuth.ts';

const adminPlatformRouter = Router();

adminPlatformRouter.use('/admin', requireAdminSession);

adminPlatformRouter.get('/admin/stats', getAdminDashboardStats);
adminPlatformRouter.get('/admin/users', listAdminUsers);
adminPlatformRouter.patch('/admin/users/:id/status', updateUserStatus);
adminPlatformRouter.delete('/admin/users/:id', deleteAdminUser);

adminPlatformRouter.get('/admin/chats', listAdminChats);
adminPlatformRouter.delete('/admin/chats/:id', deleteAdminChat);

adminPlatformRouter.get('/admin/assistant', getAssistantConfig);
adminPlatformRouter.put('/admin/assistant', updateAssistantConfig);

adminPlatformRouter.get('/admin/security/audit', getSecurityAuditLogs);
adminPlatformRouter.get('/admin/analytics', getPlatformAnalytics);

adminPlatformRouter.get('/admin/settings', getPlatformSettings);
adminPlatformRouter.put('/admin/settings', updatePlatformSettings);

export default adminPlatformRouter;
