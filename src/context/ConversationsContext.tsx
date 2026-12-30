import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ApiClientError,
  deleteConversationById,
  fetchConversationById,
  fetchConversations,
  renameConversationById,
  streamChatMessage,
} from '../services/apiClient';
import type {
  ChatAttachmentMeta,
  ChatMessage,
  Conversation,
  ConversationSummary,
  StorageMode,
} from '../types/chat';
import { useSession } from './SessionContext';

interface ConversationsContextValue {
  conversations: ConversationSummary[];
  filteredConversations: ConversationSummary[];
  activeConversation: Conversation | null;
  activeConversationId: string | null;
  storageMode: StorageMode | null;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  loadingHistory: boolean;
  historyError: string | null;
  loadingConversation: boolean;
  isGenerating: boolean;
  processingStatus: string | null;
  chatError: string | null;
  lastFailedPrompt: string | null;
  refreshConversations: () => Promise<void>;
  selectConversation: (id: string) => Promise<void>;
  startNewChat: () => void;
  renameConversation: (id: string, title: string) => Promise<void>;
  deleteConversation: (id: string) => Promise<void>;
  sendMessage: (content: string, files?: File[]) => Promise<void>;
  retryLastFailed: () => Promise<void>;
  retryAssistantMessage: (assistantMessageId: string) => Promise<void>;
  stopGenerating: () => void;
  clearChatError: () => void;
}

const ConversationsContext = createContext<ConversationsContextValue | undefined>(undefined);

export function ConversationsProvider({ children }: { children: ReactNode }) {
  const { user, refreshSession } = useSession();

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [storageMode, setStorageMode] = useState<StorageMode | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [processingStatus, setProcessingStatus] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const lastFailedFilesRef = useRef<File[]>([]);

  const abortRef = useRef<AbortController | null>(null);

  const abortActiveRequest = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  const refreshConversations = useCallback(async () => {
    if (!user) {
      setConversations([]);
      return;
    }
    setLoadingHistory(true);
    setHistoryError(null);
    try {
      const data = await fetchConversations();
      setConversations(data.conversations);
      setStorageMode(data.storageMode);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        void refreshSession();
        return;
      }
      setHistoryError(
        err instanceof ApiClientError ? err.message : 'Unable to load conversation history.',
      );
    } finally {
      setLoadingHistory(false);
    }
  }, [user, refreshSession]);

  useEffect(() => {
    abortActiveRequest();
    setIsGenerating(false);
    setProcessingStatus(null);
    setActiveConversation(null);
    setChatError(null);
    setLastFailedPrompt(null);
    lastFailedFilesRef.current = [];
    if (user) {
      void refreshConversations();
    } else {
      setConversations([]);
    }
  }, [user?.id, abortActiveRequest, refreshConversations]);

  const stopGenerating = useCallback(() => {
    abortActiveRequest();
    setIsGenerating(false);
    setProcessingStatus(null);
    setActiveConversation((prev) =>
      prev
        ? {
            ...prev,
            messages: prev.messages.map((m) =>
              m.isStreaming ? { ...m, isStreaming: false } : m,
            ),
          }
        : null,
    );
  }, [abortActiveRequest]);

  const startNewChat = useCallback(() => {
    abortActiveRequest();
    setIsGenerating(false);
    setProcessingStatus(null);
    setActiveConversation(null);
    setChatError(null);
    setLastFailedPrompt(null);
    lastFailedFilesRef.current = [];
  }, [abortActiveRequest]);

  const selectConversation = useCallback(
    async (id: string) => {
      abortActiveRequest();
      setIsGenerating(false);
      setChatError(null);
      setLastFailedPrompt(null);
      setLoadingConversation(true);
      try {
        const data = await fetchConversationById(id);
        setStorageMode(data.storageMode);
        setActiveConversation({
          id: data.conversation.id,
          userId: data.conversation.userId,
          title: data.conversation.title,
          updatedAt: data.conversation.updatedAt,
          createdAt: data.conversation.createdAt,
          messages: data.messages,
        });
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          void refreshSession();
          return;
        }
        setChatError(
          err instanceof ApiClientError ? err.message : 'Unable to load the selected conversation.',
        );
      } finally {
        setLoadingConversation(false);
      }
    },
    [abortActiveRequest, refreshSession],
  );

  const renameConversation = useCallback(async (id: string, title: string) => {
    const data = await renameConversationById(id, title);
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: data.conversation.title } : c)),
    );
    setActiveConversation((prev) =>
      prev && prev.id === id ? { ...prev, title: data.conversation.title } : prev,
    );
  }, []);

  const deleteConversation = useCallback(
    async (id: string) => {
      await deleteConversationById(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversation?.id === id) {
        abortActiveRequest();
        setIsGenerating(false);
        setActiveConversation(null);
        setChatError(null);
      }
    },
    [activeConversation?.id, abortActiveRequest],
  );

  const sendMessage = useCallback(
    async (content: string, files: File[] = []) => {
      const hasFiles = files.length > 0;
      const trimmed =
        content.trim() ||
        (hasFiles ? 'Please analyze and summarize the attached file(s).' : '');
      if (!trimmed || isGenerating) {
        return;
      }

      abortActiveRequest();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsGenerating(true);
      setProcessingStatus(
        hasFiles
          ? `Uploading and processing ${files.length} file${files.length === 1 ? '' : 's'}...`
          : null,
      );
      setChatError(null);
      setLastFailedPrompt(null);
      lastFailedFilesRef.current = [];

      const targetConversationId =
        activeConversation?.id && activeConversation.id !== 'pending'
          ? activeConversation.id
          : undefined;
      const tempUserMsgId = `temp-user-${Date.now()}`;
      const tempAssistantMsgId = `temp-assistant-${Date.now()}`;
      const nowIso = new Date().toISOString();

      const optimisticAttachments: ChatAttachmentMeta[] | undefined = hasFiles
        ? files.map((file, idx) => {
            const dotIdx = file.name.lastIndexOf('.');
            const ext = (dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '.pdf') as ChatAttachmentMeta['extension'];
            const isImage = ext === '.png' || ext === '.jpg' || ext === '.jpeg' || ext === '.webp';
            return {
              id: `temp-att-${Date.now()}-${idx}`,
              name: file.name,
              extension: ext,
              mimeType: file.type || (isImage ? 'image/png' : 'application/pdf'),
              sizeBytes: file.size,
              kind: isImage ? 'image' : 'document',
            };
          })
        : undefined;

      const optimisticUserMsg: ChatMessage = {
        id: tempUserMsgId,
        role: 'user',
        content: trimmed,
        attachments: optimisticAttachments,
        createdAt: nowIso,
      };

      const optimisticAssistantMsg: ChatMessage = {
        id: tempAssistantMsgId,
        role: 'assistant',
        content: '',
        createdAt: nowIso,
        isStreaming: true,
      };

      const titleFallback =
        hasFiles && !content.trim()
          ? `File: ${files[0].name}`.slice(0, 48)
          : trimmed.length <= 48
            ? trimmed
            : `${trimmed.slice(0, 48)}...`;

      if (activeConversation) {
        setActiveConversation((prev) =>
          prev
            ? {
                ...prev,
                messages: [...prev.messages, optimisticUserMsg, optimisticAssistantMsg],
              }
            : null,
        );
      } else {
        setActiveConversation({
          id: 'pending',
          title: titleFallback,
          updatedAt: nowIso,
          messages: [optimisticUserMsg, optimisticAssistantMsg],
        });
      }

      let realConversationId = targetConversationId;

      try {
        await streamChatMessage({
          conversationId: targetConversationId,
          message: trimmed,
          language: 'auto',
          files: hasFiles ? files : undefined,
          signal: controller.signal,
          onEvent: (event) => {
            if (event.type === 'meta') {
              realConversationId = event.conversation.id;
              if (hasFiles) {
                setProcessingStatus('Analyzing attached file(s) with Gemini...');
              }
              setActiveConversation((prev) => {
                if (!prev) {
                  return null;
                }
                return {
                  ...prev,
                  id: event.conversation.id,
                  title: event.conversation.title,
                  updatedAt: event.conversation.updatedAt,
                  messages: prev.messages.map((m) =>
                    m.id === tempUserMsgId ? event.userMessage : m,
                  ),
                };
              });

              setConversations((prev) => {
                const exists = prev.some((c) => c.id === event.conversation.id);
                if (exists) {
                  return [
                    event.conversation,
                    ...prev.filter((c) => c.id !== event.conversation.id),
                  ];
                }
                return [event.conversation, ...prev];
              });
            } else if (event.type === 'delta') {
              setProcessingStatus(null);
              setActiveConversation((prev) => {
                if (!prev) {
                  return null;
                }
                return {
                  ...prev,
                  messages: prev.messages.map((m) =>
                    m.id === tempAssistantMsgId
                      ? { ...m, content: m.content + event.text }
                      : m,
                  ),
                };
              });
            } else if (event.type === 'done') {
              setProcessingStatus(null);
              setActiveConversation((prev) => {
                if (!prev) {
                  return null;
                }
                return {
                  ...prev,
                  id: event.conversation.id,
                  updatedAt: event.conversation.updatedAt,
                  messages: prev.messages.map((m) =>
                    m.id === tempAssistantMsgId ? event.assistantMessage : m,
                  ),
                };
              });
              setConversations((prev) => [
                event.conversation,
                ...prev.filter((c) => c.id !== event.conversation.id),
              ]);
            } else if (event.type === 'error') {
              setProcessingStatus(null);
              setChatError(event.message);
              setLastFailedPrompt(trimmed);
              lastFailedFilesRef.current = hasFiles ? files : [];
              setActiveConversation((prev) =>
                prev
                  ? {
                      ...prev,
                      messages: prev.messages.filter((m) => m.id !== tempAssistantMsgId),
                    }
                  : null,
              );
            }
          },
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (err instanceof ApiClientError && err.status === 401) {
          void refreshSession();
        }
        const message =
          err instanceof ApiClientError
            ? err.message
            : 'Unable to complete the chat request. Please try again.';
        setChatError(message);
        setLastFailedPrompt(trimmed);
        lastFailedFilesRef.current = hasFiles ? files : [];
        setActiveConversation((prev) => {
          if (!prev) {
            return null;
          }
          const filtered = prev.messages.filter(
            (m) => m.id !== tempAssistantMsgId && (realConversationId ? true : m.id !== tempUserMsgId),
          );
          if (filtered.length === 0) {
            return null;
          }
          return realConversationId
            ? { ...prev, id: realConversationId, messages: filtered }
            : { ...prev, messages: filtered };
        });
      } finally {
        setIsGenerating(false);
        setProcessingStatus(null);
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [activeConversation, isGenerating, abortActiveRequest, refreshSession],
  );

  const retryLastFailed = useCallback(async () => {
    if (!lastFailedPrompt || isGenerating) {
      return;
    }
    const prompt = lastFailedPrompt;
    const filesToRetry = lastFailedFilesRef.current;
    setLastFailedPrompt(null);
    lastFailedFilesRef.current = [];
    await sendMessage(prompt, filesToRetry);
  }, [lastFailedPrompt, isGenerating, sendMessage]);

  const retryAssistantMessage = useCallback(
    async (assistantMessageId: string) => {
      if (!activeConversation || isGenerating) {
        return;
      }
      const index = activeConversation.messages.findIndex((m) => m.id === assistantMessageId);
      if (index <= 0) {
        return;
      }
      const precedingUserMsg = [...activeConversation.messages.slice(0, index)]
        .reverse()
        .find((m) => m.role === 'user');
      if (!precedingUserMsg) {
        return;
      }
      await sendMessage(precedingUserMsg.content);
    },
    [activeConversation, isGenerating, sendMessage],
  );

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return conversations;
    }
    return conversations.filter((conv) => conv.title.toLowerCase().includes(q));
  }, [conversations, searchQuery]);

  return (
    <ConversationsContext.Provider
      value={{
        conversations,
        filteredConversations,
        activeConversation,
        activeConversationId: activeConversation?.id ?? null,
        storageMode,
        searchQuery,
        setSearchQuery,
        loadingHistory,
        historyError,
        loadingConversation,
        isGenerating,
        processingStatus,
        chatError,
        lastFailedPrompt,
        refreshConversations,
        selectConversation,
        startNewChat,
        renameConversation,
        deleteConversation,
        sendMessage,
        retryLastFailed,
        retryAssistantMessage,
        stopGenerating,
        clearChatError: () => setChatError(null),
      }}
    >
      {children}
    </ConversationsContext.Provider>
  );
}

export function useConversations(): ConversationsContextValue {
  const ctx = useContext(ConversationsContext);
  if (!ctx) {
    throw new Error('useConversations must be used within a ConversationsProvider');
  }
  return ctx;
}
