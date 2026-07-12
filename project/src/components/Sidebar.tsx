import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useSessionsStore, useAuthStore } from '../store';
import { Button } from './ui/button';
import { ScrollArea } from './ui/scroll-area';
import { Input } from './ui/input';
import {
  MessageSquare,
  Plus,
  Trash2,
  Settings,
  Activity,
  X
} from 'lucide-react';
import { cn } from '../lib/utils';
import { ContextGPTLogo } from './ContextGPTLogo';

interface SidebarProps {
  isOpen: boolean;
  onToggle: () => void;
}

export function Sidebar({ isOpen, onToggle }: SidebarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { sessionId } = useParams();
  const { sessions, currentSession, loadSessions, createSession, deleteSession, setCurrentSession } = useSessionsStore();
  const { user } = useAuthStore();
  const [isCreating, setIsCreating] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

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

  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const filteredSessions = normalizedSearchQuery
    ? sessions.filter((session) => {
      const searchableText = [
        session.title,
        formatDate(session.updatedAt),
        `${session.messageCount} messages`,
      ].join(' ').toLowerCase();

      return searchableText.includes(normalizedSearchQuery);
    })
    : sessions;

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
            <ContextGPTLogo />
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

          <nav className="mt-3 grid gap-2">
            {[
              { to: '/monitoring', label: 'Monitor', icon: Activity },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.to;

              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors",
                    isActive
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border text-muted-foreground hover:bg-accent hover:text-foreground"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-2">
            <div className="px-2 py-2">
              <Input
                placeholder="Search chats..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="text-sm"
              />
            </div>

            <div className="mt-4 space-y-1">
              {filteredSessions.length === 0 ? (
                <div className="px-3 py-8 text-center text-sm text-muted-foreground">
                  {sessions.length === 0 ? 'No chats yet' : 'No chats match your search'}
                </div>
              ) : filteredSessions.map((session) => (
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
          <div className="flex items-center gap-3 p-2 rounded-lg bg-accent/50">
            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-sm font-medium">
              {user?.name.charAt(0)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground truncate">{user?.name}</p>
            </div>
            <Link to="/settings">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                aria-label="Settings"
              >
                <Settings className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </aside>
    </>
  );
}
