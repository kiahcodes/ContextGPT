import type { User, Session, Message, ContextFile, SessionContextFile, GPUMetrics, ForgotPasswordResponse } from './types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8001/api';
const TOKEN_KEY = 'contextgpt_access_token';
const USER_KEY = 'currentUser';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem(TOKEN_KEY);
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const error = await response.json();
      message = error.detail || message;
    } catch {
      // Keep the default status message.
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return response.json() as Promise<T>;
}

export async function login(email: string, password: string): Promise<User> {
  const result = await request<{ user: User; access_token: string }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  localStorage.setItem(TOKEN_KEY, result.access_token);
  localStorage.setItem(USER_KEY, JSON.stringify(result.user));
  return result.user;
}

export async function signup(email: string, password: string, name?: string): Promise<User> {
  const result = await request<{ user: User; access_token: string }>('/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email, password, name }),
  });
  localStorage.setItem(TOKEN_KEY, result.access_token);
  localStorage.setItem(USER_KEY, JSON.stringify(result.user));
  return result.user;
}

export async function forgotPassword(email: string): Promise<ForgotPasswordResponse> {
  return request<ForgotPasswordResponse>('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function resetPassword(token: string, password: string): Promise<void> {
  await request('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });
}

export async function logout(): Promise<void> {
  await request('/auth/logout', { method: 'POST' }).catch(() => undefined);
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export async function getCurrentUser(): Promise<User | null> {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return null;
  try {
    const user = await request<User>('/auth/me');
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    return user;
  } catch {
    return null;
  }
}

export async function updateCurrentUser(name: string, email: string): Promise<User> {
  const user = await request<User>('/auth/me', {
    method: 'PUT',
    body: JSON.stringify({ name, email }),
  });
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  return user;
}

export async function getSessions(): Promise<Session[]> {
  return request<Session[]>('/sessions');
}

export async function createSession(title: string): Promise<Session> {
  return request<Session>('/sessions', {
    method: 'POST',
    body: JSON.stringify({ title: title || 'New Chat' }),
  });
}

export async function deleteSession(sessionId: string): Promise<void> {
  await request(`/sessions/${sessionId}`, { method: 'DELETE' });
}

export async function getSessionMessages(sessionId: string): Promise<Message[]> {
  return request<Message[]>(`/sessions/${sessionId}/messages`);
}

export async function sendMessage(sessionId: string, content: string, selectedFileIds?: string[]): Promise<Message> {
  return request<Message>('/chat', {
    method: 'POST',
    body: JSON.stringify({ sessionId, content, selectedFileIds }),
  });
}

export async function* streamChatResponse(sessionId: string, content: string, selectedFileIds?: string[]): AsyncGenerator<string> {
  const token = localStorage.getItem(TOKEN_KEY);
  const response = await fetch(`${API_BASE_URL}/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ sessionId, content, selectedFileIds }),
  });

  if (!response.ok || !response.body) {
    let message = `Chat request failed (${response.status})`;
    try {
      const error = await response.json();
      message = error.detail || message;
    } catch {
      // Keep the default status message.
    }
    throw new Error(message);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const events = buffer.split('\n\n');
    buffer = events.pop() || '';

    for (const event of events) {
      const line = event.split('\n').find((item) => item.startsWith('data:'));
      if (!line) continue;
      const payload = JSON.parse(line.replace(/^data:\s*/, ''));
      if (payload.error) throw new Error(payload.error);
      if (payload.content) yield payload.content;
    }
  }
}

export async function getFiles(): Promise<ContextFile[]> {
  return request<ContextFile[]>('/files');
}

export async function uploadFile(file: File): Promise<ContextFile> {
  const form = new FormData();
  form.append('file', file);
  return request<ContextFile>('/files/upload', {
    method: 'POST',
    body: form,
  });
}

export async function loadFile(fileId: string): Promise<ContextFile> {
  return request<ContextFile>(`/files/${fileId}/load`, { method: 'POST' });
}

export async function unloadFile(fileId: string): Promise<ContextFile> {
  return request<ContextFile>(`/files/${fileId}/unload`, { method: 'POST' });
}

export async function deleteFile(fileId: string): Promise<void> {
  await request(`/files/${fileId}`, { method: 'DELETE' });
}

export async function getSessionContextFiles(sessionId: string): Promise<SessionContextFile[]> {
  return request<SessionContextFile[]>(`/sessions/${sessionId}/context-files`);
}

export async function toggleSessionContextFile(sessionId: string, fileId: string): Promise<SessionContextFile> {
  return request<SessionContextFile>(`/sessions/${sessionId}/context-files/${fileId}/toggle`, { method: 'POST' });
}

export async function getCurrentMetrics(): Promise<GPUMetrics> {
  return request<GPUMetrics>('/metrics/current');
}

export async function getMetricsHistory(): Promise<GPUMetrics[]> {
  return request<GPUMetrics[]>('/metrics/history');
}
