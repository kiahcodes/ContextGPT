export interface User {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  avatar?: string;
}

export interface ForgotPasswordResponse {
  message: string;
  resetToken?: string;
  resetUrl?: string;
}

export interface Session {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
}

export interface Message {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  tokens?: number;
}

export interface ContextFile {
  id: string;
  name: string;
  type: 'pdf' | 'docx' | 'txt' | 'md' | 'code' | 'json' | 'csv';
  status: 'pending' | 'processing' | 'ready' | 'error';
  tokenCount: number;
  usageCount: number;
  isGloballyLoaded: boolean;
  lastUpdated: string;
  size: number;
}

export interface SessionContextFile extends ContextFile {
  isSelected: boolean;
}

export interface GPUMetrics {
  gpuName: string;
  totalVRAM: number;
  usedVRAM: number;
  freeVRAM: number;
  modelMemory: number;
  kvCacheMemory: number;
  runningRequests: number;
  waitingRequests: number;
  activeRequests: number;
  activeSessions: number;
  promptTokensTotal: number;
  generationTokensTotal: number;
  loadedContextTokens: number;
  prefixCacheHitRate: number;
  tokensPerSecond: number;
  averageLatency: number;
  timestamp: string;
  isStale?: boolean;
  staleReason?: string;
  lastSuccessfulTimestamp?: string;
}
