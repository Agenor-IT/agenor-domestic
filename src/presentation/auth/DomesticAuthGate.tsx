import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Landmark,
  LockKeyhole,
  LogIn,
  Mail,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { supabase } from '../../infrastructure/supabaseClient';

interface DomesticAccess {
  email: string;
  personaPadreId: number;
  signOut: () => Promise<void>;
}

type GateState =
  | { status: 'checking' | 'signed-out' | 'error'; message?: string }
  | { status: 'denied'; email: string }
  | { status: 'authorized'; email: string; personaPadreId: number };

type AuthView = 'login' | 'recover' | 'reset';

const DomesticAccessContext = createContext<DomesticAccess | null>(null);

const loginInputClass =
  'h-12 w-full rounded-xl border border-[#353a45] bg-[#191c22] pl-11 text-sm text-[#f3f4f7] shadow-none placeholder:text-[#6b7280] focus-visible:border-[#a2baff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a2baff]/20 disabled:opacity-60';

const readAuthError = (err: unknown): { code?: string | number; status?: number; message: string } => {
  if (err instanceof Error) {
    const details = err as Error & { code?: string | number; status?: number; error_description?: string };
    return {
      code: details.code,
      status: details.status,
      message: details.message || details.error_description || 'Error desconocido',
    };
  }
  if (typeof err === 'object' && err !== null) {
    const details = err as { code?: string | number; status?: number; message?: unknown; error_description?: unknown };
    const msg = details.message || details.error_description;
    return {
      code: details.code,
      status: details.status,
      message: typeof msg === 'string' ? msg : String(err),
    };
  }
  return { message: String(err) };
};

export const useDomesticAccess = (): DomesticAccess => {
  const access = useContext(DomesticAccessContext);
  if (!access) throw new Error('Domestic requiere una sesión autorizada.');
  return access;
};

export const DomesticAuthGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<GateState>({ status: 'checking' });
  const [authView, setAuthView] = useState<AuthView>(() => {
    const search = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    if (search.get('auth') === 'recovery' || hash.get('type') === 'recovery') {
      return 'reset';
    }
    return 'login';
  });
  const [submitting, setSubmitting] = useState(false);

  // Standard email/password login
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Password recovery
  const [recoverEmail, setRecoverEmail] = useState('');
  const [recoverSentEmail, setRecoverSentEmail] = useState('');
  const [recoverError, setRecoverError] = useState('');
  const [recoverLoading, setRecoverLoading] = useState(false);

  // Password reset
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSuccess, setResetSuccess] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  const verificationSeqRef = useRef(0);
  const stateRef = useRef<GateState>(state);
  stateRef.current = state;
  const authViewRef = useRef<AuthView>(authView);
  authViewRef.current = authView;

  const withTimeout = <T,>(promise: PromiseLike<T>, ms: number, label: string): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        reject(new Error(`Tiempo de espera agotado (${label}).`));
      }, ms);
      Promise.resolve(promise).then(
        (value) => {
          window.clearTimeout(timer);
          resolve(value);
        },
        (err) => {
          window.clearTimeout(timer);
          reject(err);
        }
      );
    });

  const cleanAuthUrl = () => {
    const url = new URL(window.location.href);
    const hasAuthQuery =
      url.searchParams.has('code') ||
      url.searchParams.has('auth') ||
      url.searchParams.has('error') ||
      url.searchParams.has('error_code') ||
      url.searchParams.has('error_description');
    const hasAuthHash =
      url.hash.includes('access_token=') ||
      url.hash.includes('error=') ||
      url.hash.includes('type=recovery');
    if (!hasAuthQuery && !hasAuthHash) return;
    url.searchParams.delete('code');
    url.searchParams.delete('state');
    url.searchParams.delete('auth');
    url.searchParams.delete('error');
    url.searchParams.delete('error_code');
    url.searchParams.delete('error_description');
    const cleanHash = hasAuthHash ? '' : url.hash;
    window.history.replaceState({}, document.title, `${url.pathname}${url.search}${cleanHash}`);
  };

  const verifySession = useCallback(async (session: Session | null) => {
    const seq = ++verificationSeqRef.current;

    if (authViewRef.current === 'reset') {
      setSubmitting(false);
      setState({ status: 'signed-out' });
      return;
    }

    if (!session) {
      setSubmitting(false);
      setState({ status: 'signed-out' });
      return;
    }

    const current = stateRef.current;
    const sessionEmail = session.user?.email ?? '';
    const alreadyAuthorizedSameUser =
      current.status === 'authorized' && sessionEmail && current.email.toLowerCase() === sessionEmail.toLowerCase();

    if (!alreadyAuthorizedSameUser) {
      setState({ status: 'checking' });
    }

    try {
      const { data: userData, error: userError } = await withTimeout(
        supabase.auth.getUser(),
        12000,
        'validación de usuario'
      );
      if (seq !== verificationSeqRef.current) return;
      if (userError || !userData.user?.email) {
        throw userError ?? new Error('Sesión no válida.');
      }

      const { data: personaPadreId, error: accessError } = await withTimeout(
        supabase.rpc('dom_current_persona_padre_id'),
        12000,
        'verificación de tenant'
      );
      if (seq !== verificationSeqRef.current) return;
      if (accessError) throw accessError;

      if (typeof personaPadreId !== 'number' || !Number.isInteger(personaPadreId) || personaPadreId <= 0) {
        setSubmitting(false);
        setState({ status: 'denied', email: userData.user.email });
        return;
      }

      setSubmitting(false);
      setState({ status: 'authorized', email: userData.user.email, personaPadreId });
      cleanAuthUrl();
    } catch (err: unknown) {
      if (seq !== verificationSeqRef.current) return;
      setSubmitting(false);
      const detail = err instanceof Error ? err.message : '';
      setState({
        status: 'error',
        message: detail
          ? `No pudimos verificar tu acceso (${detail}). Intentá de nuevo.`
          : 'No pudimos verificar tu acceso. Intentá de nuevo.',
      });
    }
  }, []);

  const retryVerification = useCallback(async () => {
    setState({ status: 'checking' });
    try {
      const { data, error } = await withTimeout(supabase.auth.getSession(), 12000, 'lectura de sesión');
      if (error) throw error;
      await verifySession(data.session);
    } catch (err: unknown) {
      const detail = err instanceof Error ? err.message : '';
      setState({
        status: 'error',
        message: detail ? `No pudimos verificar tu acceso (${detail}). Intentá de nuevo.` : 'No pudimos verificar tu acceso. Intentá de nuevo.',
      });
    }
  }, [verifySession]);

  useEffect(() => {
    let active = true;

    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const errorCode = hashParams.get('error_code') || searchParams.get('error_code');
    const oauthError =
      searchParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error_description') ||
      hashParams.get('error');
    const isRecoveryUrl = searchParams.get('auth') === 'recovery' || hashParams.get('type') === 'recovery';

    if (errorCode === 'otp_expired') {
      cleanAuthUrl();
      setAuthView('recover');
      setRecoverError('El enlace de recuperación expiró. Solicitá un nuevo enlace para crear otra contraseña.');
      setState({ status: 'signed-out' });
    } else if (oauthError) {
      cleanAuthUrl();
      setSubmitting(false);
      setState({ status: 'error', message: `Autenticación: ${oauthError}` });
    }

    if (isRecoveryUrl && !oauthError) {
      setAuthView('reset');
      setState({ status: 'signed-out' });
    }

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') {
        verificationSeqRef.current += 1;
        setAuthView('reset');
        setResetError('');
        setState({ status: 'signed-out' });
        return;
      }
      if (event === 'SIGNED_OUT') {
        verificationSeqRef.current += 1;
        setSubmitting(false);
        setState({ status: 'signed-out' });
        return;
      }
      if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        if (authViewRef.current === 'reset') return;
        if (!oauthError || session) {
          void verifySession(session);
        }
      }
    });

    if (!oauthError && !isRecoveryUrl) {
      void withTimeout(supabase.auth.getSession(), 12000, 'lectura inicial de sesión')
        .then(({ data: sessionData, error }) => {
          if (!active) return;
          if (error) throw error;
          if (stateRef.current.status === 'checking' && verificationSeqRef.current === 0) {
            void verifySession(sessionData.session);
          }
        })
        .catch((err: unknown) => {
          if (!active) return;
          if (stateRef.current.status === 'checking') {
            const detail = err instanceof Error ? err.message : '';
            setState({
              status: 'error',
              message: detail ? `No pudimos verificar tu acceso (${detail}). Intentá de nuevo.` : 'No pudimos verificar tu acceso. Intentá de nuevo.',
            });
          }
        });
    }

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [verifySession]);

  const signOut = async () => {
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) {
      setState({ status: 'error', message: 'No pudimos cerrar la sesión. Intentá de nuevo.' });
      return;
    }
    setAuthView('login');
    setState({ status: 'signed-out' });
  };

  const signInWithGoogle = async () => {
    setSubmitting(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
      },
    });
    if (error) {
      setState({ status: 'error', message: 'No pudimos abrir el acceso con Google. Intentá de nuevo.' });
      setSubmitting(false);
    }
  };

  const signInWithPassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const email = emailInput.trim().toLowerCase();
    if (!email || !passwordInput) return;
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password: passwordInput,
      });
      if (error) throw error;
    } catch (err: unknown) {
      const { message } = readAuthError(err);
      const lower = message.toLowerCase();
      setState({
        status: 'error',
        message:
          lower.includes('invalid login credentials') || lower.includes('invalid_credentials')
            ? 'Correo o contraseña incorrectos. Verificá tus datos o recuperá tu contraseña.'
            : 'No pudimos iniciar sesión. Revisá tu correo y contraseña.',
      });
    } finally {
      setPasswordInput('');
      setSubmitting(false);
    }
  };

  const handleRecoverPassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedEmail = recoverEmail.trim().toLowerCase();
    if (!normalizedEmail || recoverLoading) return;
    setRecoverError('');
    setRecoverSentEmail('');
    setRecoverLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${window.location.origin}/?auth=recovery`,
      });
      if (error) throw error;
      setRecoverSentEmail(normalizedEmail);
    } catch (err: unknown) {
      const { code, status, message } = readAuthError(err);
      const lower = message.toLowerCase();
      const isRateLimit = code === 'over_email_send_rate_limit' || (status === 429 && lower.includes('rate limit'));
      if (isRateLimit) {
        setRecoverError('El sistema está procesando muchas solicitudes en este momento. Intentá nuevamente en unos minutos.');
      } else if (lower.includes('user not found') || lower.includes('no user found')) {
        setRecoverError('No se encontró un usuario con ese correo electrónico.');
      } else if (lower.includes('invalid email')) {
        setRecoverError('El correo electrónico ingresado no es válido.');
      } else {
        setRecoverError(message || 'No pudimos enviar el correo de recuperación. Intentá nuevamente.');
      }
    } finally {
      setRecoverLoading(false);
    }
  };

  const handleResetPassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setResetError('');
    setResetSuccess(false);

    if (newPassword !== confirmNewPassword) {
      setResetError('Las contraseñas no coinciden.');
      return;
    }
    if (newPassword.length < 6) {
      setResetError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setResetLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        throw new Error('El enlace no tiene una sesión válida o ya venció. Solicitá uno nuevo.');
      }
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword('');
      setConfirmNewPassword('');
      setResetSuccess(true);
      cleanAuthUrl();
    } catch (err: unknown) {
      const { message } = readAuthError(err);
      setResetError(message || 'No pudimos actualizar la contraseña. Intentá de nuevo.');
    } finally {
      setResetLoading(false);
    }
  };

  if (state.status === 'authorized') {
    return (
      <DomesticAccessContext.Provider
        value={{ email: state.email, personaPadreId: state.personaPadreId, signOut }}
      >
        {children}
      </DomesticAccessContext.Provider>
    );
  }

  return (
    <div className="flex min-h-dvh bg-[#101216] text-[#f3f4f7]">
      <aside className="relative hidden min-h-dvh w-[58%] shrink-0 overflow-hidden border-r border-[#353a45] lg:flex">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center scale-[1.02]"
          style={{ backgroundImage: "url('/login/domestic-hero.jpg')" }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(155deg, rgba(16,18,22,.58) 0%, rgba(16,18,22,.36) 45%, rgba(16,18,22,.92) 100%)',
          }}
        />
        <div className="relative flex w-full flex-col justify-between gap-12 p-[clamp(48px,5vw,88px)]">
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#3b507a] bg-[#1b2437] text-[#a2baff] shadow-lg">
              <Wallet className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <span className="block text-xl font-semibold tracking-tight text-[#f3f4f7]">Agenor Domestic</span>
              <span className="block text-xs font-medium text-[#8fcab2]">Finanzas personales y del hogar</span>
            </div>
          </div>

          <div className="max-w-xl space-y-4">
            <p className="inline-flex items-center gap-2 rounded-full border border-[#353a45] bg-[#14171c]/85 px-3 py-1 text-xs font-medium text-[#f1c27b] backdrop-blur-sm">
              Bimoneda ARS / USD · Flujo y Patrimonio
            </p>
            <h2 className="text-4xl font-semibold leading-[1.08] tracking-tight text-[#f3f4f7] xl:text-5xl">
              Tu economía personal, clara en un solo lugar.
            </h2>
            <p className="max-w-lg text-sm leading-relaxed text-[#adb4c4] xl:text-base">
              Seguí liquidez real, presupuesto mensual, tarjetas, deudas y libros diarios sin planillas dispersas.
            </p>
          </div>

          <ul className="grid w-full max-w-2xl grid-cols-3 gap-5 border-t border-white/15 pt-6 text-xs font-medium uppercase tracking-wider text-[#adb4c4]">
            <li className="flex flex-col gap-2">
              <Wallet className="h-6 w-6 text-[#8fcab2]" aria-hidden="true" />
              <span>Billetera & Diarios</span>
            </li>
            <li className="flex flex-col gap-2">
              <CalendarDays className="h-6 w-6 text-[#a2baff]" aria-hidden="true" />
              <span>Flujo & Presupuesto</span>
            </li>
            <li className="flex flex-col gap-2">
              <Landmark className="h-6 w-6 text-[#f1c27b]" aria-hidden="true" />
              <span>Patrimonio & Deudas</span>
            </li>
          </ul>
        </div>
      </aside>

      <section className="relative flex min-h-dvh min-w-0 flex-1 flex-col bg-[#101216]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#1b2437]/25 via-transparent to-transparent" />
        <div className="relative flex min-h-dvh flex-1 flex-col px-[clamp(24px,4.2vw,72px)] py-[clamp(28px,4vw,64px)]">
          <div className="flex items-center gap-3 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#3b507a] bg-[#1b2437] text-[#a2baff]">
              <Wallet className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <span className="block text-lg font-semibold leading-tight">Agenor Domestic</span>
              <span className="block text-[11px] text-[#8fcab2]">Finanzas del hogar</span>
            </div>
          </div>

          <main className="flex flex-1 items-center justify-center py-8">
            <div className="w-full max-w-[460px] rounded-2xl border border-[#353a45] bg-[#14171c]/90 p-6 shadow-2xl sm:p-8">
              {authView === 'recover' ? (
                <div className="space-y-5">
                  <header>
                    <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#3b507a] bg-[#1b2437] text-[#a2baff]">
                      <KeyRound className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h1 className="text-2xl font-semibold tracking-tight text-[#f3f4f7]">Recuperar contraseña</h1>
                    <p className="mt-1.5 text-sm text-[#adb4c4]">
                      Ingresá tu correo y te enviaremos un enlace para restablecer tu clave.
                    </p>
                  </header>

                  {recoverError && (
                    <div role="alert" className="flex items-start gap-3 rounded-xl border border-[#dcabaa]/40 bg-[#351d20] p-3.5 text-sm text-[#dcabaa]">
                      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                      <p>{recoverError}</p>
                    </div>
                  )}

                  {recoverSentEmail ? (
                    <div className="space-y-4 rounded-xl border border-[#8fcab2]/40 bg-[#173028] p-4 text-sm text-[#8fcab2]">
                      <div className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                        <p>
                          Enviamos un enlace de recuperación a <strong className="text-white">{recoverSentEmail}</strong>. Revisá tu bandeja de entrada o spam.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setRecoverSentEmail('');
                          setRecoverError('');
                        }}
                        className="text-xs font-medium text-[#a2baff] hover:underline"
                      >
                        Enviar a otro correo
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={(e) => void handleRecoverPassword(e)} className="space-y-4">
                      <div className="space-y-1.5">
                        <label htmlFor="dom-recover-email" className="block text-[11px] font-medium uppercase tracking-wider text-[#adb4c4]">
                          Correo electrónico
                        </label>
                        <div className="relative">
                          <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#adb4c4]" aria-hidden="true" />
                          <input
                            id="dom-recover-email"
                            type="email"
                            required
                            autoComplete="email"
                            placeholder="tu-correo@ejemplo.com"
                            value={recoverEmail}
                            disabled={recoverLoading}
                            onChange={(e) => setRecoverEmail(e.target.value)}
                            className={`${loginInputClass} pr-4`}
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={recoverLoading || !recoverEmail.trim()}
                        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#3b507a] bg-[#1b2437] px-4 text-sm font-semibold text-[#f3f4f7] hover:bg-[#26334e] disabled:opacity-50"
                      >
                        {recoverLoading ? 'Enviando...' : 'Enviar enlace de recuperación'}
                        <ArrowRight className="h-4 w-4 text-[#a2baff]" aria-hidden="true" />
                      </button>
                    </form>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setAuthView('login');
                      setRecoverError('');
                      setRecoverSentEmail('');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#adb4c4] hover:text-white"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Volver a iniciar sesión
                  </button>
                </div>
              ) : authView === 'reset' ? (
                <div className="space-y-5">
                  <header>
                    <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#3b507a] bg-[#1b2437] text-[#8fcab2]">
                      <LockKeyhole className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h1 className="text-2xl font-semibold tracking-tight text-[#f3f4f7]">Nueva contraseña</h1>
                    <p className="mt-1.5 text-sm text-[#adb4c4]">
                      Definí una nueva contraseña para tu cuenta de Agenor Domestic.
                    </p>
                  </header>

                  {resetError && (
                    <div role="alert" className="flex items-start gap-3 rounded-xl border border-[#dcabaa]/40 bg-[#351d20] p-3.5 text-sm text-[#dcabaa]">
                      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                      <p>{resetError}</p>
                    </div>
                  )}

                  {resetSuccess ? (
                    <div className="space-y-4 rounded-xl border border-[#8fcab2]/40 bg-[#173028] p-4 text-sm text-[#8fcab2]">
                      <div className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                        <p>Contraseña actualizada correctamente. Ya podés ingresar a la aplicación.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthView('login');
                          setResetSuccess(false);
                          void retryVerification();
                        }}
                        className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#3b507a] bg-[#1b2437] text-xs font-semibold text-white hover:bg-[#26334e]"
                      >
                        Continuar a Agenor Domestic <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={(e) => void handleResetPassword(e)} className="space-y-4">
                      <div className="space-y-1.5">
                        <label htmlFor="dom-reset-password" className="block text-[11px] font-medium uppercase tracking-wider text-[#adb4c4]">
                          Nueva contraseña
                        </label>
                        <div className="relative">
                          <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#adb4c4]" aria-hidden="true" />
                          <input
                            id="dom-reset-password"
                            type={showNewPassword ? 'text' : 'password'}
                            required
                            minLength={6}
                            autoComplete="new-password"
                            value={newPassword}
                            disabled={resetLoading}
                            onChange={(e) => setNewPassword(e.target.value)}
                            className={`${loginInputClass} pr-11`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPassword((v) => !v)}
                            aria-label={showNewPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                            className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[#adb4c4] hover:text-white"
                          >
                            {showNewPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="dom-reset-confirm" className="block text-[11px] font-medium uppercase tracking-wider text-[#adb4c4]">
                          Confirmar contraseña
                        </label>
                        <div className="relative">
                          <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#adb4c4]" aria-hidden="true" />
                          <input
                            id="dom-reset-confirm"
                            type={showConfirmNewPassword ? 'text' : 'password'}
                            required
                            minLength={6}
                            autoComplete="new-password"
                            value={confirmNewPassword}
                            disabled={resetLoading}
                            onChange={(e) => setConfirmNewPassword(e.target.value)}
                            className={`${loginInputClass} pr-11`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmNewPassword((v) => !v)}
                            aria-label={showConfirmNewPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                            className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[#adb4c4] hover:text-white"
                          >
                            {showConfirmNewPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={resetLoading}
                        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#3b507a] bg-[#1b2437] px-4 text-sm font-semibold text-[#f3f4f7] hover:bg-[#26334e] disabled:opacity-50"
                      >
                        {resetLoading ? 'Guardando...' : 'Guardar nueva contraseña'}
                        <ArrowRight className="h-4 w-4 text-[#8fcab2]" aria-hidden="true" />
                      </button>
                    </form>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      cleanAuthUrl();
                      setAuthView('login');
                      setResetError('');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#adb4c4] hover:text-white"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Volver a iniciar sesión
                  </button>
                </div>
              ) : (
                <>
                  <header className="mb-6">
                    <h1 className="text-2xl font-semibold tracking-tight text-[#f3f4f7] sm:text-3xl">
                      {state.status === 'denied' ? 'Cuenta no autorizada' : 'Bienvenido'}
                    </h1>
                    <p className="mt-2 text-sm leading-5 text-[#adb4c4]">
                      {state.status === 'denied'
                        ? `La sesión de ${state.email} no tiene acceso a este hogar. Usá una cuenta autorizada.`
                        : 'Ingresá a tu tablero financiero personal.'}
                    </p>
                  </header>

                  {state.status === 'checking' ? (
                    <p role="status" className="flex items-center gap-2 text-sm text-[#adb4c4]">
                      <RefreshCw className="h-4 w-4 animate-spin text-[#a2baff]" aria-hidden="true" />
                      Verificando acceso...
                    </p>
                  ) : (
                    <>
                      {state.status === 'error' && (
                        <div role="alert" className="mb-5 flex items-start gap-3 rounded-xl border border-[#dcabaa]/40 bg-[#351d20] p-3.5 text-sm text-[#dcabaa]">
                          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                          <p>{state.message}</p>
                        </div>
                      )}

                      {state.status !== 'denied' && (
                        <>
                          <form className="space-y-4" onSubmit={(event) => void signInWithPassword(event)} aria-labelledby="dom-login-title">
                            <span id="dom-login-title" className="sr-only">Iniciar sesión con correo y contraseña</span>
                            <div className="space-y-1.5">
                              <label htmlFor="dom-login-email" className="block text-[11px] font-medium uppercase tracking-wider text-[#adb4c4]">
                                Correo electrónico
                              </label>
                              <div className="relative">
                                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#adb4c4]" aria-hidden="true" />
                                <input
                                  id="dom-login-email"
                                  type="email"
                                  autoComplete="username"
                                  placeholder="tu-correo@ejemplo.com"
                                  value={emailInput}
                                  required
                                  disabled={submitting}
                                  onChange={(event) => setEmailInput(event.target.value)}
                                  className={`${loginInputClass} pr-4`}
                                />
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <label htmlFor="dom-login-password" className="block text-[11px] font-medium uppercase tracking-wider text-[#adb4c4]">
                                  Contraseña
                                </label>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRecoverEmail(emailInput);
                                    setRecoverError('');
                                    setRecoverSentEmail('');
                                    setAuthView('recover');
                                  }}
                                  className="text-xs font-medium text-[#a2baff] hover:underline"
                                >
                                  ¿Olvidaste tu contraseña?
                                </button>
                              </div>
                              <div className="relative">
                                <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#adb4c4]" aria-hidden="true" />
                                <input
                                  id="dom-login-password"
                                  type={showPassword ? 'text' : 'password'}
                                  autoComplete="current-password"
                                  placeholder="••••••••"
                                  value={passwordInput}
                                  required
                                  disabled={submitting}
                                  onChange={(event) => setPasswordInput(event.target.value)}
                                  className={`${loginInputClass} pr-11`}
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowPassword((visible) => !visible)}
                                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                                  className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[#adb4c4] hover:text-white focus-visible:ring-2 focus-visible:ring-[#a2baff]"
                                >
                                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                                </button>
                              </div>
                            </div>

                            <button
                              type="submit"
                              disabled={submitting}
                              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#3b507a] bg-[#1b2437] px-4 text-sm font-semibold text-[#f3f4f7] shadow-lg shadow-black/25 hover:bg-[#26334e] disabled:opacity-50 transition-colors"
                            >
                              Iniciar sesión <ArrowRight className="h-4 w-4 text-[#8fcab2]" aria-hidden="true" />
                            </button>
                          </form>

                          <div className="my-5 flex items-center gap-3">
                            <span className="h-px flex-1 bg-[#353a45]" />
                            <span className="text-[11px] font-medium uppercase tracking-wider text-[#6b7280]">o continuá con</span>
                            <span className="h-px flex-1 bg-[#353a45]" />
                          </div>

                          <button
                            type="button"
                            onClick={() => void signInWithGoogle()}
                            disabled={submitting}
                            className="flex min-h-11 w-full items-center justify-center gap-3 rounded-xl border border-[#353a45] bg-[#191c22] px-4 text-sm font-semibold text-[#f3f4f7] hover:bg-[#20252f] disabled:opacity-60 transition-colors"
                          >
                            <LogIn className="h-4 w-4 text-[#a2baff]" aria-hidden="true" /> Continuar con Google
                          </button>
                        </>
                      )}

                      {state.status === 'denied' && (
                        <button
                          type="button"
                          onClick={() => void signInWithGoogle()}
                          disabled={submitting}
                          className="flex min-h-11 w-full items-center justify-center gap-3 rounded-xl border border-[#3b507a] bg-[#1b2437] px-4 text-sm font-semibold hover:bg-[#26334e] disabled:opacity-60"
                        >
                          <LogIn className="h-4 w-4 text-[#a2baff]" aria-hidden="true" /> Continuar con Google
                        </button>
                      )}

                      {(state.status === 'error' || state.status === 'denied') && (
                        <button
                          type="button"
                          onClick={() => (state.status === 'denied' ? void signOut() : void retryVerification())}
                          className="mt-3 min-h-10 w-full rounded-lg text-xs font-medium text-[#adb4c4] hover:text-white"
                        >
                          {state.status === 'denied' ? 'Usar otra cuenta' : 'Reintentar'}
                        </button>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          </main>
          <footer className="flex flex-wrap items-center justify-between gap-4 text-[11px] font-medium uppercase tracking-wider text-[#6b7280]">
            <span>© {new Date().getFullYear()} Agenor Domestic</span>
            <span>Finanzas del Hogar</span>
          </footer>
        </div>
      </section>
    </div>
  );
};
