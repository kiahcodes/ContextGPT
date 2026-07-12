import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSessionsStore, useFilesStore } from '../store';
import { Button } from '../components/ui/button';
import { Textarea } from '../components/ui/textarea';
import { Sidebar } from '../components/Sidebar';
import { ContextFilesPanel } from '../components/ContextFilesPanel';
import { LiveStatsPanel } from '../components/LiveStatsPanel';
import { ChatMessage } from '../components/ChatMessage';
import { AppBackButton } from '../components/AppBackButton';
import {
  PanelRightClose,
  PanelRightOpen,
  Loader2,
  Send,
  Menu
} from 'lucide-react';
import { cn } from '../lib/utils';
import { streamChatResponse } from '../api/client';
import type { Message } from '../api';

export function ChatPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const { sessions, currentSession, setCurrentSession, createSession, loadMessages, messages, isLoading: isLoadingMessages } = useSessionsStore();
  const { sessionFiles, loadSessionFiles } = useFilesStore();

  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true);
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true);
  const [inputValue, setInputValue] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingMessage, setStreamingMessage] = useState<Message | null>(null);
  const [allMessages, setAllMessages] = useState<Message[]>([]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Load session on mount or when sessionId changes
  useEffect(() => {
    if (sessionId && sessionId !== 'new') {
      const session = sessions.find(s => s.id === sessionId);
      if (session) {
        setCurrentSession(session);
        loadMessages(sessionId);
        loadSessionFiles(sessionId);
      }
    }
  }, [sessionId, sessions, setCurrentSession, loadMessages, loadSessionFiles]);

  // Update allMessages when messages from store changes
  useEffect(() => {
    setAllMessages(messages);
  }, [messages]);

  // Auto-scroll on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [allMessages, streamingMessage]);

  // Focus input on mount
  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.focus();
    }
  }, []);

  const handleSend = async () => {
    if (!inputValue.trim() || isStreaming) return;

    const content = inputValue.trim();
    const selectedFileIds = sessionFiles.length > 0
      ? sessionFiles
        .filter((file) => file.isSelected && file.isGloballyLoaded)
        .map((file) => file.id)
      : undefined;
    let activeSession = currentSession;
    if (!activeSession || sessionId === 'new') {
      activeSession = await createSession(content.slice(0, 60) || 'New Chat');
      setCurrentSession(activeSession);
      navigate(`/chat/${activeSession.id}`, { replace: true });
    }

    setInputValue('');
    setIsStreaming(true);

    // Add user message immediately
    const userMessage: Message = {
      id: `msg-${Date.now()}`,
      sessionId: activeSession.id,
      role: 'user',
      content,
      createdAt: new Date().toISOString(),
      tokens: content.split(' ').length
    };
    setAllMessages(prev => [...prev, userMessage]);

    // Create placeholder for assistant message
    const assistantMessage: Message = {
      id: `msg-${Date.now()}-response`,
      sessionId: activeSession.id,
      role: 'assistant',
      content: '',
      createdAt: new Date().toISOString(),
      tokens: 0
    };
    setStreamingMessage(assistantMessage);

    try {
      let fullContent = '';
      for await (const chunk of streamChatResponse(activeSession.id, content, selectedFileIds)) {
        fullContent += chunk;
        setStreamingMessage(prev => prev ? { ...prev, content: fullContent } : null);
      }

      // Add completed assistant message
      setAllMessages(prev => [...prev, { ...assistantMessage, content: fullContent }]);
      setStreamingMessage(null);
      loadSessionFiles(activeSession.id).catch(() => undefined);
    } catch (error) {
      console.error('Error streaming response:', error);
    } finally {
      setIsStreaming(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const showWelcome = !currentSession || (sessionId === 'new') || allMessages.length === 0;

  return (
    <div className="flex h-screen bg-background">
      <Sidebar isOpen={leftSidebarOpen} onToggle={() => setLeftSidebarOpen(!leftSidebarOpen)} />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="flex items-center justify-between px-4 py-3 border-b border-border bg-card/50 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setLeftSidebarOpen(!leftSidebarOpen)}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <AppBackButton />
            <div className="min-w-0">
              <h1 className="text-lg font-semibold text-foreground truncate">
                {currentSession?.title || 'New Chat'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="text-muted-foreground hidden lg:flex"
              onClick={() => setRightSidebarOpen(!rightSidebarOpen)}
            >
              {rightSidebarOpen ? (
                <PanelRightClose className="h-5 w-5" />
              ) : (
                <PanelRightOpen className="h-5 w-5" />
              )}
            </Button>
          </div>
        </header>

        {/* Main content */}
        <div className="flex-1 flex overflow-hidden">
          <div className="flex-1 flex flex-col min-w-0">
            {/* Messages */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto">
              {isLoadingMessages ? (
                <div className="flex items-center justify-center h-full">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : showWelcome ? (
                <div className="flex items-center justify-center h-full p-8">
                  <div className="text-center max-w-md">
                    <div className="relative inline-block mb-6">
                      <div className="absolute inset-0 bg-primary/20 blur-3xl rounded-full" />
                      <div className="relative bg-primary p-4 rounded-2xl shadow-lg">
                        <svg
                          className="h-12 w-12 text-primary-foreground"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"
                          />
                        </svg>
                      </div>
                    </div>
                    <h2 className="text-2xl font-bold text-foreground mb-3">
                      Welcome to ContextGPT
                    </h2>
                    <p className="text-muted-foreground mb-6">
                      Select files to enhance ask questions.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                      {[
                        { title: 'Analyze Documents', desc: 'Upload and query company files' },
                        { title: 'Research Help', desc: 'Summarize and compare information' },
                        { title: 'Meeting Prep', desc: 'Generate agendas and notes' },
                      ].map((item, i) => (
                        <button
                          key={i}
                          className="p-3 rounded-lg bg-card border border-border hover:border-primary/50 hover:bg-accent transition-colors text-left"
                          onClick={() => setInputValue(item.title)}
                        >
                          <p className="font-medium text-foreground text-sm">{item.title}</p>
                          <p className="text-xs text-muted-foreground">{item.desc}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="max-w-3xl mx-auto">
                  {allMessages.map((message) => (
                    <ChatMessage key={message.id} message={message} />
                  ))}
                  {streamingMessage && (
                    <ChatMessage message={streamingMessage} isStreaming />
                  )}
                </div>
              )}
            </div>

            {/* Input */}
            <div className="border-t border-border p-4 bg-card/30">
              <div className="max-w-3xl mx-auto">
                <div className="relative">
                  <Textarea
                    ref={inputRef}
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Message ContextGPT..."
                    disabled={isStreaming}
                    className={cn(
                      "min-h-[52px] max-h-[200px] pr-14 resize-none"
                    )}
                    rows={1}
                  />
                  <Button
                    onClick={handleSend}
                    disabled={!inputValue.trim() || isStreaming}
                    size="icon"
                    className="absolute right-2 bottom-2"
                  >
                    {isStreaming ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                  </Button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground text-center">
                  ContextGPT may produce inaccurate information.
                </p>
              </div>
            </div>
          </div>

          {/* Right sidebar */}
          {rightSidebarOpen && (
            <aside className="w-80 border-l border-border bg-card/50 hidden lg:flex flex-col min-h-0">
              <ContextFilesPanel
                sessionId={currentSession?.id || 'default'}
                className="h-[45%] min-h-[260px] border-b border-border"
              />
              <LiveStatsPanel className="flex-1" />
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
