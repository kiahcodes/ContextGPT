import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from './ui/button';
import { cn } from '../lib/utils';

interface AppBackButtonProps {
  fallback?: string;
  className?: string;
}

export function AppBackButton({ fallback = '/chat/new', className }: AppBackButtonProps) {
  const navigate = useNavigate();

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }

    navigate(fallback);
  };

  return (
    <Button
      variant="ghost"
      size="icon"
      className={cn('h-9 w-9 shrink-0', className)}
      onClick={handleBack}
      aria-label="Go back"
    >
      <ArrowLeft className="h-5 w-5" />
    </Button>
  );
}
