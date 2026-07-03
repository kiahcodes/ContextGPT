import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useSessionsStore, useAuthStore } from '../store';
import { Button } from './ui/button';
import { ScrollArea } from './ui/scroll-area';
import { Input } from './ui/input';
import { Badge } from './ui/badge';
import {
  MessageSquare,
  Plus,
  Trash2,
  Settings,
  LogOut,
  FileText,
  Activity,
  X
} from 'lucide-react';
import { useState } from 'react';
import { cn } from '../lib/utils';

interface SidebarProps {
  isOpen: boolean;
  onToggle: () => void;
}

export function Sidebar({ isOpen, onToggle }: SidebarProps) {
  const navigate = useNavigate();
  const { sessionId } = useParams();
  const { sessions, currentSession, loadSessions, createSession, deleteSession, setCurrentSession } = useSessionsStore();
  const { user, logout } = useAuthStore();
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const handleNewChat = async () => {
    setIsCreating(true);
    try {
      const session = await createSession();
      setCurrentSession(session);
      navigate(`/chat/${session.id}`);
    } finally {
      setIsCreating(false);
    }
  };

  const handleDeleteSession = async (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    await deleteSession(id);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days} days ago`;
    return date.toLocaleDateString();
  };

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-20 lg:hidden"
          onClick={onToggle}
        />
      )}

      <aside
        className={cn(
          "fixed lg:relative inset-y-0 left-0 z-30 w-72 bg-card border-r border-border flex flex-col transform transition-transform duration-200 ease-in-out lg:transform-none",
          isOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        <div className="p-4 border-b border-border">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="bg-primary p-2 rounded-lg shadow-sm">
                <MessageSquare className="h-5 w-5 text-primary-foreground" />
              </div>
              <h1 className="text-lg font-bold text-foreground">ContextGPT</h1>
            </div>
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={onToggle}>
              <X className="h-5 w-5" />
            </Button>
          </div>

          <Button
            onClick={handleNewChat}
            disabled={isCreating}
            className="w-full"
          >
            <Plus className="mr-2 h-4 w-4" />
            New Chat
          </Button>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-2">
            <div className="px-2 py-2">
              <Input
                placeholder="Search chats..."
                className="text-sm"
              />
            </div>

            <div className="mt-4 space-y-1">
              {sessions.map((session) => (
                <Link
                  key={session.id}
                  to={`/chat/${session.id}`}
                  onClick={() => setCurrentSession(session)}
                  className={cn(
                    "flex items-center gap-3 px-3 py-3 rounded-lg group transition-all duration-200",
                    currentSession?.id === session.id || sessionId === session.id
                      ? "bg-accent"
                      : "hover:bg-accent/50"
                  )}
                >
                  <MessageSquare className={cn(
                    "h-4 w-4 shrink-0",
                    currentSession?.id === session.id || sessionId === session.id
                      ? "text-primary"
                      : "text-muted-foreground"
                  )} />
                  <div className="flex-1 min-w-0">
                    <p className={cn(
                      "text-sm font-medium truncate",
                      currentSession?.id === session.id || sessionId === session.id
                        ? "text-foreground"
                        : "text-foreground/80"
                    )}>
                      {session.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(session.updatedAt)} · {session.messageCount} messages
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="opacity-0 group-hover:opacity-100 h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-opacity"
                    onClick={(e) => handleDeleteSession(session.id, e)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </Link>
              ))}
            </div>
          </div>
        </ScrollArea>

        <div className="border-t border-border p-4">
          <div className="space-y-1 mb-4">
            <Link
              to="/files"
              className="flex items-center gap-3 px-3 py-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            >
              <FileText className="h-4 w-4" />
              <span className="text-sm">Files</span>
            </Link>
            <Link
              to="/monitoring"
              className="flex items-center gap-3 px-3 py-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            >
              <Activity className="h-4 w-4" />
              <span className="text-sm">Monitoring</span>
            </Link>
          </div>

          <div className="flex items-center gap-3 p-2 rounded-lg bg-accent/50">
            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-sm font-medium">
              {user?.name.charAt(0)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground truncate">{user?.name}</p>
              <Badge variant="secondary" className="text-xs">
                {user?.role}
              </Badge>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <Link to="/settings" className="flex-1">
              <Button variant="ghost" size="sm" className="w-full">
                <Settings className="mr-2 h-4 w-4" />
                Settings
              </Button>
            </Link>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              className="text-muted-foreground hover:text-destructive"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>
    </>
  );
}
