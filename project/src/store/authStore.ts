import { create } from 'zustand';
import type { User, Session, Message, ContextFile, SessionContextFile, GPUMetrics } from '../api';
import * as api from '../api';

interface AuthState {
  user: User | null;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, name: string) => Promise<void>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isLoading: false,
  error: null,
  login: async (email, password) => {
    set({ isLoading: true, error: null });
    try {
      const user = await api.login(email, password);
      set({ user, isLoading: false });
    } catch (error) {
      const message = (error as Error).message;
      set({ error: message, isLoading: false });
      throw new Error(message);
    }
  },
  signup: async (email, password, name) => {
    set({ isLoading: true, error: null });
    try {
      const user = await api.signup(email, password, name);
      set({ user, isLoading: false });
    } catch (error) {
      const message = (error as Error).message;
      set({ error: message, isLoading: false });
      throw new Error(message);
    }
  },
  logout: async () => {
    await api.logout();
    set({ user: null });
  },
  checkAuth: async () => {
    set({ isLoading: true });
    try {
      const user = await api.getCurrentUser();
      set({ user, isLoading: false });
    } catch {
      set({ user: null, isLoading: false });
    }
  }
}));

interface SessionsState {
  sessions: Session[];
  currentSession: Session | null;
  messages: Message[];
  isLoading: boolean;
  error: string | null;
  loadSessions: () => Promise<void>;
  createSession: (title?: string) => Promise<Session>;
  deleteSession: (id: string) => Promise<void>;
  setCurrentSession: (session: Session | null) => void;
  loadMessages: (sessionId: string) => Promise<void>;
  sendMessage: (sessionId: string, content: string) => Promise<void>;
}

export const useSessionsStore = create<SessionsState>((set) => ({
  sessions: [],
  currentSession: null,
  messages: [],
  isLoading: false,
  error: null,
  loadSessions: async () => {
    set({ isLoading: true });
    const sessions = await api.getSessions();
    set({ sessions, isLoading: false });
  },
  createSession: async (title) => {
    const session = await api.createSession(title || 'New Chat');
    set((state) => ({ sessions: [session, ...state.sessions] }));
    return session;
  },
  deleteSession: async (id) => {
    await api.deleteSession(id);
    set((state) => ({
      sessions: state.sessions.filter(s => s.id !== id),
      currentSession: state.currentSession?.id === id ? null : state.currentSession
    }));
  },
  setCurrentSession: (session) => set({ currentSession: session, messages: [] }),
  loadMessages: async (sessionId) => {
    set({ isLoading: true });
    const messages = await api.getSessionMessages(sessionId);
    set({ messages, isLoading: false });
  },
  sendMessage: async (sessionId, content) => {
    const message = await api.sendMessage(sessionId, content);
    set((state) => ({ messages: [...state.messages, message] }));
  }
}));

interface FilesState {
  files: ContextFile[];
  sessionFiles: SessionContextFile[];
  isLoading: boolean;
  error: string | null;
  loadFiles: () => Promise<void>;
  uploadFile: (file: File) => Promise<void>;
  processFile: (id: string) => Promise<void>;
  loadFile: (id: string) => Promise<void>;
  unloadFile: (id: string) => Promise<void>;
  deleteFile: (id: string) => Promise<void>;
  loadSessionFiles: (sessionId: string) => Promise<void>;
  toggleSessionFile: (sessionId: string, fileId: string) => Promise<void>;
}

export const useFilesStore = create<FilesState>((set) => ({
  files: [],
  sessionFiles: [],
  isLoading: false,
  error: null,
  loadFiles: async () => {
    set({ isLoading: true, error: null });
    try {
      const files = await api.getFiles();
      set({ files, isLoading: false });
    } catch (error) {
      set({ error: (error as Error).message, isLoading: false });
      throw error;
    }
  },
  uploadFile: async (file) => {
    set({ error: null });
    try {
      const newFile = await api.uploadFile(file);
      set((state) => ({ files: [newFile, ...state.files] }));
    } catch (error) {
      set({ error: (error as Error).message });
      throw error;
    }
  },
  processFile: async (id) => {
    set({ error: null });
    try {
      const file = await api.processFile(id);
      set((state) => ({
        files: state.files.map(f => f.id === id ? file : f)
      }));
    } catch (error) {
      set({ error: (error as Error).message });
      throw error;
    }
  },
  loadFile: async (id) => {
    set({ error: null });
    try {
      const file = await api.loadFile(id);
      set((state) => ({
        files: state.files.map(f => f.id === id ? file : f)
      }));
    } catch (error) {
      set({ error: (error as Error).message });
      throw error;
    }
  },
  unloadFile: async (id) => {
    set({ error: null });
    try {
      const file = await api.unloadFile(id);
      set((state) => ({
        files: state.files.map(f => f.id === id ? file : f)
      }));
    } catch (error) {
      set({ error: (error as Error).message });
      throw error;
    }
  },
  deleteFile: async (id) => {
    set({ error: null });
    try {
      await api.deleteFile(id);
      set((state) => ({
        files: state.files.filter(f => f.id !== id)
      }));
    } catch (error) {
      set({ error: (error as Error).message });
      throw error;
    }
  },
  loadSessionFiles: async (sessionId) => {
    set({ isLoading: true, error: null });
    try {
      const sessionFiles = await api.getSessionContextFiles(sessionId);
      set({ sessionFiles, isLoading: false });
    } catch (error) {
      set({ error: (error as Error).message, isLoading: false });
      throw error;
    }
  },
  toggleSessionFile: async (sessionId, fileId) => {
    set({ error: null });
    try {
      const file = await api.toggleSessionContextFile(sessionId, fileId);
      set((state) => ({
        sessionFiles: state.sessionFiles.map(f => f.id === fileId ? file : f)
      }));
    } catch (error) {
      set({ error: (error as Error).message });
      throw error;
    }
  }
}));

interface MetricsState {
  currentMetrics: GPUMetrics | null;
  metricsHistory: GPUMetrics[];
  isLoading: boolean;
  loadCurrentMetrics: () => Promise<void>;
  loadMetricsHistory: () => Promise<void>;
}

export const useMetricsStore = create<MetricsState>((set) => ({
  currentMetrics: null,
  metricsHistory: [],
  isLoading: false,
  loadCurrentMetrics: async () => {
    const currentMetrics = await api.getCurrentMetrics();
    set({ currentMetrics });
  },
  loadMetricsHistory: async () => {
    set({ isLoading: true });
    const metricsHistory = await api.getMetricsHistory();
    set({ metricsHistory, isLoading: false });
  }
}));
