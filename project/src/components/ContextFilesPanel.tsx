import { useEffect, useState } from 'react';
import { useFilesStore } from '../store';
import { Checkbox } from './ui/checkbox';
import { Badge } from './ui/badge';
import { ScrollArea } from './ui/scroll-area';
import { Progress } from './ui/progress';
import {
  FileText,
  FileCode,
  FileSpreadsheet,
  AlertTriangle,
  Loader2,
  FileIcon
} from 'lucide-react';
import { cn } from '../lib/utils';
import type { SessionContextFile } from '../api';

interface ContextFilesPanelProps {
  sessionId: string;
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

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatNumber(num: number): string {
  if (num >= 1000) return `${(num / 1000).toFixed(1)}k`;
  return num.toString();
}

export function ContextFilesPanel({ sessionId }: ContextFilesPanelProps) {
  const { sessionFiles, loadSessionFiles, toggleSessionFile, isLoading } = useFilesStore();
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    if (sessionId && sessionId !== 'default') {
      loadSessionFiles(sessionId);
    } else {
      // Load default files for new sessions
      loadSessionFiles('default');
    }
  }, [sessionId, loadSessionFiles]);

  const selectedFiles = sessionFiles.filter(f => f.isSelected);
  const selectedTokens = selectedFiles.reduce((sum, f) => sum + f.tokenCount, 0);
  const maxTokens = 128000;
  const tokenPercentage = (selectedTokens / maxTokens) * 100;
  const isOverLimit = selectedTokens > 100000;

  const handleToggle = async (file: SessionContextFile) => {
    if (!file.isGloballyLoaded) return;
    setTogglingId(file.id);
    try {
      await toggleSessionFile(sessionId, file.id);
    } finally {
      setTogglingId(null);
    }
  };

  const isLoadingFiles = isLoading && sessionFiles.length === 0;

  return (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-border">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-foreground">Context Files</h3>
          <Badge variant="secondary" className="text-xs">
            {selectedFiles.length}/{sessionFiles.length}
          </Badge>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Context Usage</span>
            <span className={cn(
              "font-medium",
              isOverLimit ? "text-destructive" : "text-foreground"
            )}>
              {formatNumber(selectedTokens)}/{formatNumber(maxTokens)}
            </span>
          </div>
          <Progress
            value={tokenPercentage}
            className={cn(
              "h-2",
              isOverLimit && "[&>div]:bg-destructive"
            )}
          />
          {isOverLimit && (
            <div className="flex items-center gap-2 text-xs text-destructive">
              <AlertTriangle className="h-3 w-3" />
              <span>Exceeds 100k token limit</span>
            </div>
          )}
        </div>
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
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {isToggling && (
                      <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    )}
                    {file.status === 'processing' ? (
                      <Badge className="text-xs bg-yellow-500/10 text-yellow-600 border-yellow-500/20">
                        Processing
                      </Badge>
                    ) : !file.isGloballyLoaded ? (
                      <Badge variant="secondary" className="text-xs">
                        Unloaded
                      </Badge>
                    ) : (
                      <Badge className="text-xs bg-green-500/10 text-green-600 border-green-500/20">
                        Ready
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
          Process and load files from Files before selecting them here
        </p>
      </div>
    </div>
  );
}
