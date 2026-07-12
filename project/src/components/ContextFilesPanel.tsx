import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useFilesStore } from '../store';
import { Checkbox } from './ui/checkbox';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { ScrollArea } from './ui/scroll-area';
import {
  FileText,
  FileCode,
  FileSpreadsheet,
  Loader2,
  FileIcon
} from 'lucide-react';
import { cn } from '../lib/utils';
import type { SessionContextFile } from '../api';

interface ContextFilesPanelProps {
  sessionId: string;
  className?: string;
}

const fileTypeIcons: Record<string, React.ElementType> = {
  pdf: FileText,
  docx: FileText,
  txt: FileText,
  md: FileText,
  code: FileCode,
  json: FileCode,
  csv: FileSpreadsheet
};

const fileTypeColors: Record<string, string> = {
  pdf: 'text-red-500',
  docx: 'text-blue-500',
  txt: 'text-muted-foreground',
  md: 'text-purple-500',
  code: 'text-green-500',
  json: 'text-yellow-600',
  csv: 'text-emerald-500'
};

const FILE_USAGE_REFRESH_INTERVAL_MS = 3000;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatNumber(num: number): string {
  if (num >= 1000) return `${(num / 1000).toFixed(1)}k`;
  return num.toString();
}

export function ContextFilesPanel({ sessionId, className }: ContextFilesPanelProps) {
  const { sessionFiles, loadSessionFiles, toggleSessionFile, isLoading } = useFilesStore();
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const contextSessionId = sessionId && sessionId !== 'default' ? sessionId : 'default';

  useEffect(() => {
    loadSessionFiles(contextSessionId);

    if (contextSessionId === 'default') {
      return;
    }

    const interval = setInterval(() => {
      loadSessionFiles(contextSessionId).catch(() => undefined);
    }, FILE_USAGE_REFRESH_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [contextSessionId, loadSessionFiles]);

  const selectedFiles = sessionFiles.filter(f => f.isSelected);

  const handleToggle = async (file: SessionContextFile) => {
    if (!file.isGloballyLoaded) return;
    setTogglingId(file.id);
    try {
      await toggleSessionFile(contextSessionId, file.id);
    } finally {
      setTogglingId(null);
    }
  };

  const isLoadingFiles = isLoading && sessionFiles.length === 0;

  return (
    <div className={cn("flex flex-col h-full min-h-0", className)}>
      <div className="p-4 border-b border-border">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-foreground">Context Files</h3>
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm" className="h-7 px-2 text-xs">
              <Link to="/files">Load or Add Files</Link>
            </Button>
            <Badge variant="secondary" className="text-xs">
              {selectedFiles.length}/{sessionFiles.length}
            </Badge>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          Select loaded files for this chat context.
        </p>
      </div>

      <ScrollArea className="flex-1">
        {isLoadingFiles ? (
          <div className="flex items-center justify-center h-32">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="p-2 space-y-1">
            {sessionFiles.map((file) => {
              const Icon = fileTypeIcons[file.type] || FileIcon;
              const iconColor = fileTypeColors[file.type] || 'text-muted-foreground';
              const isDisabled = !file.isGloballyLoaded;
              const isToggling = togglingId === file.id;

              return (
                <div
                  key={file.id}
                  className={cn(
                    "group flex items-center gap-2 p-2 rounded-lg transition-colors",
                    isDisabled
                      ? "opacity-50 cursor-not-allowed"
                      : "hover:bg-accent/50 cursor-pointer"
                  )}
                  onClick={() => !isDisabled && handleToggle(file)}
                >
                  <Checkbox
                    checked={file.isSelected}
                    disabled={isDisabled}
                  />

                  <Icon className={cn("h-4 w-4 shrink-0", iconColor)} />

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">
                      {file.name}
                    </p>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{formatNumber(file.tokenCount)} tokens</span>
                      <span className="text-border">·</span>
                      <span>{formatBytes(file.size)}</span>
                      <span className="text-border">·</span>
                      <span>{file.usageCount} users</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {isToggling && (
                      <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    )}
                    {file.status === 'processing' ? (
                      <Badge className="text-xs bg-blue-500/10 text-blue-500 border-blue-500/20">
                        Loading
                      </Badge>
                    ) : !file.isGloballyLoaded ? (
                      <Badge variant="secondary" className="text-xs">
                        Not loaded
                      </Badge>
                    ) : (
                      <Badge className="text-xs bg-green-500/10 text-green-600 border-green-500/20">
                        Loaded
                      </Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </ScrollArea>

      <div className="p-3 border-t border-border">
        <p className="text-xs text-muted-foreground text-center">
          Load files to select them here
        </p>
      </div>
    </div>
  );
}
