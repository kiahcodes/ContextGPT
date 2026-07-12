import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, CardContent, CardHeader } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { useAuthStore } from '../store';
import { Loader2, AlertCircle, CheckCircle2, LockKeyhole, Sparkles } from 'lucide-react';
import { ThemeToggle } from '../components/theme-toggle';
import { ContextGPTLogo } from '../components/ContextGPTLogo';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const resetTokenFromUrl = searchParams.get('token') || '';
  const { login, signup, forgotPassword, resetPassword, clearAuthMessages, isLoading, error, resetLink, resetToken } = useAuthStore();
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot' | 'reset'>(
    resetTokenFromUrl ? 'reset' : 'signin'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage('');
    try {
      if (mode === 'signup') {
        await signup(email, password, name);
        navigate('/chat/new');
        return;
      }
      if (mode === 'forgot') {
        await forgotPassword(email);
        setStatusMessage('Reset link generated. Set your new password below.');
        setMode('reset');
        return;
      }
      if (mode === 'reset') {
        const activeToken = resetTokenFromUrl || resetToken || '';
        if (!activeToken) {
          setStatusMessage('Request a reset link before setting a new password.');
          setMode('forgot');
          return;
        }
        if (password !== confirmPassword) {
          setStatusMessage('Passwords do not match.');
          return;
        }
        await resetPassword(activeToken, password);
        setPassword('');
        setConfirmPassword('');
        setMode('signin');
        setStatusMessage('Password updated. Sign in with your new password.');
      } else {
        await login(email, password);
        navigate('/chat/new');
      }
    } catch {
      // Error handled by store
    }
  };

  const switchMode = (nextMode: 'signin' | 'signup' | 'forgot' | 'reset') => {
    clearAuthMessages();
    setStatusMessage('');
    setPassword('');
    setConfirmPassword('');
    setMode(nextMode);
  };

  const cardDescription = {
    signin: 'Welcome back to your workspace',
    signup: 'Create your workspace account',
    forgot: 'Generate a reset link for your account',
    reset: 'Set a new password for your account',
  }[mode];

  const submitLabel = {
    signin: 'Sign in',
    signup: 'Create account',
    forgot: 'Generate reset link',
    reset: 'Update password',
  }[mode];

  const loadingLabel = {
    signin: 'Signing in...',
    signup: 'Creating account...',
    forgot: 'Generating link...',
    reset: 'Updating password...',
  }[mode];

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <div className="login-grid-background absolute inset-0" />
      <div className="login-depth-background absolute inset-0" />

      <div className="absolute right-4 top-4 z-20">
        <ThemeToggle />
      </div>

      <main className="relative z-10 mx-auto grid min-h-screen w-full max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_440px] lg:px-8">
        <section className="hidden lg:block">
          <div className="max-w-xl">
            <h1 className="max-w-lg text-4xl font-semibold leading-tight text-foreground">
              Secure access to your workspace intelligence.
            </h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-muted-foreground">
              Sign in to work with approved company context, loaded files, and monitored model responses in one focused console.
            </p>

            <div className="mt-10 grid max-w-lg gap-3">
              <div className="flex items-center gap-3 border border-border bg-card/70 px-4 py-3 shadow-sm backdrop-blur">
                <LockKeyhole className="h-4 w-4 text-primary" />
                <span className="text-sm text-foreground">Private workspace authentication</span>
              </div>
              <div className="flex items-center gap-3 border border-border bg-card/70 px-4 py-3 shadow-sm backdrop-blur">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                <span className="text-sm text-foreground">Loaded context stays visible and controlled</span>
              </div>
              <div className="flex items-center gap-3 border border-border bg-card/70 px-4 py-3 shadow-sm backdrop-blur">
                <Sparkles className="h-4 w-4 text-primary" />
                <span className="text-sm text-foreground">Formal, fast, and ready for daily operations</span>
              </div>
            </div>
          </div>
        </section>

        <Card className="relative w-full rounded-lg border-border/80 bg-card/95 shadow-2xl shadow-foreground/10 backdrop-blur-xl">
          <CardHeader className="space-y-5 pb-5">
            <div className="flex items-start justify-between gap-4">
              <ContextGPTLogo
                iconClassName="h-12 w-12 shadow-lg shadow-primary/20 [&_svg]:h-6 [&_svg]:w-6"
                titleClassName="text-2xl font-semibold"
                subtitle={cardDescription}
              />
            </div>

            <div className="grid grid-cols-2 border border-border bg-muted/40 p-1">
              <Button
                type="button"
                variant={mode === 'signin' ? 'default' : 'ghost'}
                className="h-9 rounded-[4px]"
                onClick={() => switchMode('signin')}
              >
                Sign in
              </Button>
              <Button
                type="button"
                variant={mode === 'signup' ? 'default' : 'ghost'}
                className="h-9 rounded-[4px]"
                onClick={() => switchMode('signup')}
              >
                Sign up
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="flex items-center gap-2 border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
              {statusMessage && (
                <div className="flex items-center gap-2 border border-primary/20 bg-primary/10 p-3 text-sm text-primary">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{statusMessage}</span>
                </div>
              )}
              {resetLink && mode === 'reset' && (
                <div className="break-all border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
                  Reset URL: {resetLink}
                </div>
              )}
              {mode === 'signup' && (
                <div className="space-y-2">
                  <Label htmlFor="name">Name</Label>
                  <Input
                    id="name"
                    type="text"
                    placeholder="Your name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required={mode === 'signup'}
                    className="h-11 bg-background/80"
                  />
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  disabled={mode === 'reset' && Boolean(resetTokenFromUrl)}
                  className="h-11 bg-background/80"
                />
              </div>
              {mode !== 'forgot' && (
                <div className="space-y-2">
                  <Label htmlFor="password">{mode === 'reset' ? 'New password' : 'Password'}</Label>
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={mode === 'signup' || mode === 'reset' ? 6 : undefined}
                    required
                    className="h-11 bg-background/80"
                  />
                </div>
              )}
              {mode === 'signin' && (
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="link"
                    className="h-auto p-0 text-xs"
                    onClick={() => switchMode('forgot')}
                  >
                    Forgot password?
                  </Button>
                </div>
              )}
              {mode === 'reset' && (
                <div className="space-y-2">
                  <Label htmlFor="confirm-password">Confirm password</Label>
                  <Input
                    id="confirm-password"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    minLength={6}
                    required
                    className="h-11 bg-background/80"
                  />
                </div>
              )}
              <Button
                type="submit"
                className="h-11 w-full shadow-lg shadow-primary/20"
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {loadingLabel}
                  </>
                ) : (
                  submitLabel
                )}
              </Button>
            </form>

            <p className="mt-5 text-center text-xs leading-5 text-muted-foreground">
              {mode === 'signup' && 'Use your company email to create a workspace account.'}
              {mode === 'signin' && 'Use your company credentials to continue.'}
              {mode === 'forgot' && 'Enter your account email to generate a time-limited reset link.'}
              {mode === 'reset' && 'Choose a new password with at least 6 characters.'}
            </p>
            {(mode === 'forgot' || mode === 'reset') && (
              <Button
                type="button"
                variant="link"
                className="mt-2 h-auto w-full p-0 text-xs"
                onClick={() => switchMode('signin')}
              >
                Back to sign in
              </Button>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
