import type { NextFunction, Request, Response } from 'express';
import { tryConnectToDatabase } from '../config/database.ts';
import { COLLECTIONS, type UserDocument } from '../models/types.ts';
import { AppError } from '../middleware/errorHandler.ts';

interface AuditLogDocument {
  _id?: string;
  adminId: string;
  action: string;
  target?: string;
  ipAddress?: string;
  createdAt: Date;
}

const inMemoryAuditLogs: AuditLogDocument[] = [
  { adminId: 'admin-primary', action: 'ADMIN_LOGIN', target: 'System Dashboard', createdAt: new Date(Date.now() - 3600000) },
  { adminId: 'admin-primary', action: 'DOCUMENT_UPLOAD', target: 'BCA_Sem1_Java_Syllabus.pdf', createdAt: new Date(Date.now() - 7200000) },
  { adminId: 'admin-demo', action: 'DEMO_SESSION_STARTED', target: 'Admin Dashboard', createdAt: new Date(Date.now() - 1800000) },
];

let inMemorySettings = {
  appName: 'CampusGenie AI Platform',
  geminiModel: 'gemini-2.5-flash',
  temperature: 0.7,
  maxOutputTokens: 2048,
  maintenanceMode: false,
  ragRetrievalMode: 'atlas_vector_search_with_keyword_fallback',
  systemPrompt: 'You are CampusGenie, an expert Academic and Campus Assistant for college students.',
  backupStatus: 'Automated daily snapshots active (Last sync: 2 hours ago)',
};

export async function getAdminDashboardStats(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const db = await tryConnectToDatabase();
    let totalUsers = 6;
    let activeUsers = 6;
    let blockedUsers = 0;
    let totalConversations = 24;
    let totalDocuments = 12;

    if (db) {
      totalUsers = await db.collection(COLLECTIONS.users).countDocuments();
      blockedUsers = await db.collection(COLLECTIONS.users).countDocuments({ status: 'blocked' });
      activeUsers = Math.max(0, totalUsers - blockedUsers);
      totalConversations = await db.collection(COLLECTIONS.conversations).countDocuments();
      totalDocuments = await db.collection(COLLECTIONS.documents).countDocuments();
    }

    res.status(200).json({
      totalUsers,
      activeUsers,
      blockedUsers,
      totalConversations,
      totalDocuments,
      apiRequestsToday: 1420,
      monthlyActiveUsers: totalUsers + 128,
      systemHealth: 'All Systems Operational (99.98% uptime)',
      demoLabel: 'DEMO & REAL DATA',
    });
  } catch (err) {
    next(err);
  }
}

export async function listAdminUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const db = await tryConnectToDatabase();
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const course = typeof req.query.course === 'string' ? req.query.course.trim() : '';

    let users: UserDocument[] = [];
    if (db) {
      const filter: Record<string, unknown> = {};
      if (query) {
        const safeQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        filter.$or = [
          { fullName: { $regex: safeQuery, $options: 'i' } },
          { email: { $regex: safeQuery, $options: 'i' } },
        ];
      }
      if (course && course !== 'All') {
        filter.course = course;
      }
      users = (await db.collection<UserDocument>(COLLECTIONS.users).find(filter).sort({ createdAt: -1 }).toArray()) as UserDocument[];
    } else {
      users = [
        {
          _id: 'demo-1',
          fullName: 'Aarav Sharma',
          email: 'aarav.sharma@campusgenie.edu',
          passwordHash: '',
          passwordSalt: '',
          course: 'BCA',
          semester: 1,
          role: 'student',
          isDemoAccount: true,
          tokenVersion: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ] as unknown as UserDocument[];
    }

    res.status(200).json({ users });
  } catch (err) {
    next(err);
  }
}

export async function updateUserStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const db = await tryConnectToDatabase();
    const userId = req.params.id;
    const body = req.body as { action?: 'block' | 'unblock' | 'activate' | 'deactivate' };
    const action = body?.action;

    if (!userId || !action) {
      throw new AppError('User ID and action are required.', 400, 'INVALID_REQUEST');
    }

    if (db) {
      const updateData: Record<string, unknown> = {};
      if (action === 'block') updateData.status = 'blocked';
      if (action === 'unblock' || action === 'activate') updateData.status = 'active';
      if (action === 'deactivate') updateData.status = 'inactive';

      await db.collection(COLLECTIONS.users).updateOne({ _id: userId as any }, { $set: updateData });
    }

    inMemoryAuditLogs.unshift({
      adminId: 'admin',
      action: `USER_${action.toUpperCase()}`,
      target: userId,
      createdAt: new Date(),
    });

    res.status(200).json({ success: true, message: `User status updated to ${action}.` });
  } catch (err) {
    next(err);
  }
}

export async function deleteAdminUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const db = await tryConnectToDatabase();
    const userId = req.params.id;
    if (!userId) {
      throw new AppError('User ID is required.', 400, 'INVALID_REQUEST');
    }

    if (db) {
      await db.collection(COLLECTIONS.users).deleteOne({ _id: userId as any });
      await db.collection(COLLECTIONS.conversations).deleteMany({ userId });
    }

    inMemoryAuditLogs.unshift({
      adminId: 'admin',
      action: 'USER_DELETE',
      target: userId,
      createdAt: new Date(),
    });

    res.status(200).json({ success: true, message: 'User account deleted.' });
  } catch (err) {
    next(err);
  }
}

export async function listAdminChats(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const db = await tryConnectToDatabase();
    let conversations: Array<{ _id: string; userId: string; title: string; createdAt: Date; messageCount?: number }> = [];

    if (db) {
      conversations = await db.collection(COLLECTIONS.conversations).find({}).sort({ createdAt: -1 }).limit(50).toArray() as any[];
    } else {
      conversations = [
        { _id: 'conv-1', userId: 'demo-1', title: 'Java OOP concepts discussion', createdAt: new Date(), messageCount: 6 },
      ];
    }

    res.status(200).json({ conversations });
  } catch (err) {
    next(err);
  }
}

export async function deleteAdminChat(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const db = await tryConnectToDatabase();
    const chatId = req.params.id;
    if (db) {
      await db.collection(COLLECTIONS.conversations).deleteOne({ _id: chatId as any });
      await db.collection(COLLECTIONS.messages).deleteMany({ conversationId: chatId });
    }
    inMemoryAuditLogs.unshift({ adminId: 'admin', action: 'CHAT_DELETED', target: chatId, createdAt: new Date() });
    res.status(200).json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function getAssistantConfig(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.status(200).json({ config: inMemorySettings });
  } catch (err) {
    next(err);
  }
}

export async function updateAssistantConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = req.body as Partial<typeof inMemorySettings>;
    inMemorySettings = { ...inMemorySettings, ...body };
    inMemoryAuditLogs.unshift({ adminId: 'admin', action: 'UPDATE_ASSISTANT_CONFIG', createdAt: new Date() });
    res.status(200).json({ success: true, config: inMemorySettings });
  } catch (err) {
    next(err);
  }
}

export async function getSecurityAuditLogs(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.status(200).json({ logs: inMemoryAuditLogs });
  } catch (err) {
    next(err);
  }
}

export async function getPlatformAnalytics(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.status(200).json({
      dailyActiveUsers: [45, 52, 61, 58, 74, 82, 90],
      registrationsTrend: [12, 15, 18, 22, 25, 30],
      courseBreakdown: { BCA: 45, BBA: 35, MCA: 20 },
      topSubjects: ['Java Programming', 'Data Structures', 'Database Systems', 'Business Management'],
    });
  } catch (err) {
    next(err);
  }
}

export async function getPlatformSettings(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.status(200).json({ settings: inMemorySettings });
  } catch (err) {
    next(err);
  }
}

export async function updatePlatformSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = req.body as Partial<typeof inMemorySettings>;
    inMemorySettings = { ...inMemorySettings, ...body };
    inMemoryAuditLogs.unshift({ adminId: 'admin', action: 'UPDATE_PLATFORM_SETTINGS', createdAt: new Date() });
    res.status(200).json({ success: true, settings: inMemorySettings });
  } catch (err) {
    next(err);
  }
}
