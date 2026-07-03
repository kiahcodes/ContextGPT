import { useEffect, useState, useRef } from 'react';
import { useFilesStore } from '../store';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Badge } from '../components/ui/badge';
import { Card, CardContent } from '../components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';
import {
  Upload,
  FileText,
  FileCode,
  FileSpreadsheet,
  MoreHorizontal,
  Trash2,
  Play,
  CheckCircle,
  XCircle,
  Loader2,
  Download,
  RefreshCw,
  ArrowUpDown,
  Search,
  HardDrive,
  AlertCircle
} from 'lucide-react';
import { cn } from '../lib/utils';
import type { ContextFile } from '../api';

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

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

const statusConfig = {
  pending: { className: 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20', label: 'Pending' },
  processing: { className: 'bg-blue-500/10 text-blue-500 border-blue-500/20', label: 'Processing' },
  ready: { className: 'bg-green-500/10 text-green-600 border-green-500/20', label: 'Ready' },
  error: { className: 'bg-destructive/10 text-destructive border-destructive/20', label: 'Error' }
};

export function FilesPage() {
  const { files, loadFiles, uploadFile, processFile, loadFile, unloadFile, deleteFile, isLoading, error } = useFilesStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<keyof ContextFile>('lastUpdated');
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedFile, setSelectedFile] = useState<ContextFile | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadFiles().catch(() => undefined);
  }, [loadFiles]);

  const handleSort = (field: keyof ContextFile) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      await uploadFile(file);
    } catch {
      // Error is displayed from the files store.
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleProcess = async (fileId: string) => {
    setActionInProgress(fileId);
    try {
      await processFile(fileId);
    } catch {
      // Error is displayed from the files store.
    } finally {
      setActionInProgress(null);
    }
  };

  const handleLoad = async (fileId: string) => {
    setActionInProgress(fileId);
    try {
      await loadFile(fileId);
    } catch {
      // Error is displayed from the files store.
    } finally {
      setActionInProgress(null);
    }
  };

  const handleUnload = async (fileId: string) => {
    setActionInProgress(fileId);
    try {
      await unloadFile(fileId);
    } catch {
      // Error is displayed from the files store.
    } finally {
      setActionInProgress(null);
    }
  };

  const handleDelete = async (fileId: string) => {
    setActionInProgress(fileId);
    try {
      await deleteFile(fileId);
      setSelectedFile(null);
    } catch {
      // Error is displayed from the files store.
    } finally {
      setActionInProgress(null);
    }
  };

  const filteredFiles = files
    .filter(f => f.name.toLowerCase().includes(searchQuery.toLowerCase()))
    .sort((a, b) => {
      let aVal = a[sortField];
      let bVal = b[sortField];
      if (typeof aVal === 'string') aVal = aVal.toLowerCase();
      if (typeof bVal === 'string') bVal = bVal.toLowerCase();
      if (aVal < bVal) return sortAsc ? -1 : 1;
      if (aVal > bVal) return sortAsc ? 1 : -1;
      return 0;
    });

  const totalSize = files.reduce((sum, f) => sum + f.size, 0);
  const loadedCount = files.filter(f => f.isGloballyLoaded).length;
  const readyCount = files.filter(f => f.status === 'ready').length;

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="py-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold text-foreground">Context Files</h1>
                <p className="text-sm text-muted-foreground mt-1">
                  Upload and manage files for AI context
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => loadFiles()}
                >
                  <RefreshCw className="mr-2 h-4 w-4" />
                  Refresh
                </Button>
                <Button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                >
                  {isUploading ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="mr-2 h-4 w-4" />
                  )}
                  {isUploading ? 'Uploading...' : 'Upload File'}
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={handleUpload}
                  accept=".pdf,.docx,.txt,.md,.json,.csv,.py,.js,.ts,.tsx"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">Total Files</p>
              <p className="text-3xl font-bold text-foreground">{files.length}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">Ready</p>
              <p className="text-3xl font-bold text-green-600">{readyCount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">Loaded</p>
              <p className="text-3xl font-bold text-primary">{loadedCount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2">
                <HardDrive className="h-5 w-5 text-muted-foreground" />
                <div>
                  <p className="text-sm text-muted-foreground">Total Size</p>
                  <p className="text-3xl font-bold text-foreground">{formatBytes(totalSize)}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Search */}
        <div className="mb-6">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search files..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          {error && (
            <div className="mt-3 flex max-w-3xl items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Files table */}
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-muted-foreground font-medium">
                    <button
                      onClick={() => handleSort('name')}
                      className="flex items-center gap-1 hover:text-foreground transition-colors"
                    >
                      Name
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </TableHead>
                  <TableHead className="text-muted-foreground font-medium">Type</TableHead>
                  <TableHead className="text-muted-foreground font-medium">Status</TableHead>
                  <TableHead className="text-muted-foreground font-medium">
                    <button
                      onClick={() => handleSort('tokenCount')}
                      className="flex items-center gap-1 hover:text-foreground transition-colors"
                    >
                      Tokens
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </TableHead>
                  <TableHead className="text-muted-foreground font-medium">
                    <button
                      onClick={() => handleSort('usageCount')}
                      className="flex items-center gap-1 hover:text-foreground transition-colors"
                    >
                      Usage
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </TableHead>
                  <TableHead className="text-muted-foreground font-medium">Loaded</TableHead>
                  <TableHead className="text-muted-foreground font-medium">
                    <button
                      onClick={() => handleSort('lastUpdated')}
                      className="flex items-center gap-1 hover:text-foreground transition-colors"
                    >
                      Updated
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </TableHead>
                  <TableHead className="text-muted-foreground font-medium text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground mx-auto" />
                    </TableCell>
                  </TableRow>
                ) : filteredFiles.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                      No files found. Upload a file to get started.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredFiles.map((file) => {
                    const Icon = fileTypeIcons[file.type] || FileText;
                    const iconColor = fileTypeColors[file.type] || 'text-muted-foreground';
                    const isProcessing = actionInProgress === file.id;

                    return (
                      <TableRow
                        key={file.id}
                        className="group"
                      >
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Icon className={cn("h-5 w-5", iconColor)} />
                            <div>
                              <p className="font-medium text-foreground">{file.name}</p>
                              <p className="text-xs text-muted-foreground">{formatBytes(file.size)}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">
                            {file.type.toUpperCase()}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn("font-medium", statusConfig[file.status].className)}
                          >
                            {file.status === 'processing' && (
                              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                            )}
                            {statusConfig[file.status].label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-foreground">
                          {file.tokenCount > 0 ? file.tokenCount.toLocaleString() : '-'}
                        </TableCell>
                        <TableCell className="text-foreground">
                          {file.usageCount}
                        </TableCell>
                        <TableCell>
                          {file.isGloballyLoaded ? (
                            <CheckCircle className="h-5 w-5 text-green-600" />
                          ) : (
                            <XCircle className="h-5 w-5 text-muted-foreground" />
                          )}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">
                          {formatDate(file.lastUpdated)}
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                disabled={isProcessing}
                              >
                                {isProcessing ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <MoreHorizontal className="h-4 w-4" />
                                )}
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                              {file.status === 'pending' && (
                                <DropdownMenuItem
                                  onClick={() => handleProcess(file.id)}
                                >
                                  <Play className="mr-2 h-4 w-4" />
                                  Process
                                </DropdownMenuItem>
                              )}
                              {file.status === 'ready' && !file.isGloballyLoaded && (
                                <DropdownMenuItem
                                  onClick={() => handleLoad(file.id)}
                                >
                                  <CheckCircle className="mr-2 h-4 w-4 text-green-600" />
                                  Load to Context
                                </DropdownMenuItem>
                              )}
                              {file.isGloballyLoaded && (
                                <DropdownMenuItem
                                  onClick={() => handleUnload(file.id)}
                                >
                                  <Download className="mr-2 h-4 w-4" />
                                  Unload
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem
                                onClick={() => setSelectedFile(file)}
                                className="text-destructive focus:text-destructive"
                              >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* Delete confirmation dialog */}
      <Dialog open={!!selectedFile} onOpenChange={() => setSelectedFile(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete File</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete <span className="font-medium text-foreground">{selectedFile?.name}</span>? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setSelectedFile(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => selectedFile && handleDelete(selectedFile.id)}
              disabled={actionInProgress === selectedFile?.id}
            >
              {actionInProgress === selectedFile?.id && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
