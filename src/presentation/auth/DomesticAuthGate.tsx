import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AlertCircle, ArrowRight, CalendarDays, Clipboard, Eye, EyeOff, Landmark, LockKeyhole, LogIn, Mail, RefreshCw, Wallet } from 'lucide-react';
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

const DomesticAccessContext = createContext<DomesticAccess | null>(null);

const loginInputClass = 'h-12 w-full rounded-xl border border-[#353a45] bg-[#191c22] pl-11 text-sm text-[#f3f4f7] shadow-none placeholder:text-[#6b7280] focus-visible:border-[#a2baff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a2baff]/20 disabled:opacity-60';

export const useDomesticAccess = (): DomesticAccess => {
  const access = useContext(DomesticAccessContext);
  if (!access) throw new Error('Domestic requiere una sesión autorizada.');
  return access;
};

export const DomesticAuthGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<GateState>({ status: 'checking' });
  const [submitting, setSubmitting] = useState(false);
  const [sessionInput, setSessionInput] = useState('');
  const [sessionLoading, setSessionLoading] = useState(false);
  const [demoEmail, setDemoEmail] = useState('');
  const [demoPassword, setDemoPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const verificationSeqRef = useRef(0);
  const stateRef = useRef<GateState>(state);
  stateRef.current = state;

  const handleApplySession = async (raw: string) => {
    if (!raw.trim()) return;
    setSessionLoading(true);
    try {
      let token = raw.trim();
      let accessToken = '';
      let refreshToken = '';

      if (token.startsWith('{')) {
        const parsed = JSON.parse(token);
        accessToken = parsed.access_token || parsed.currentSession?.access_token || '';
        refreshToken = parsed.refresh_token || parsed.currentSession?.refresh_token || '';
      } else if (token.includes('access_token=')) {
        const hash = token.includes('#') ? token.split('#')[1] : token;
        const params = new URLSearchParams(hash);
        accessToken = params.get('access_token') || '';
        refreshToken = params.get('refresh_token') || '';
      } else {
        accessToken = token;
      }

      if (!accessToken) {
        throw new Error('No se encontró un access_token válido.');
      }

      const { error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken || accessToken,
      });

      if (error) throw error;
      const { data: sessionData } = await supabase.auth.getSession();
      await verifySession(sessionData.session);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Token inválido';
      setState({ status: 'error', message: 'Error al vincular sesión: ' + message });
    } finally {
      setSessionLoading(false);
    }
  };

  const handlePasteAndApply = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setSessionInput(text);
        await handleApplySession(text);
      }
    } catch {
      setState({ status: 'error', message: 'Pegá manualmente el token en el recuadro inferior.' });
    }
  };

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

  const cleanOAuthUrl = () => {
    const url = new URL(window.location.href);
    const hasAuthQuery = url.searchParams.has('code') || url.searchParams.has('error') || url.searchParams.has('error_description');
    const hasAuthHash = url.hash.includes('access_token=') || url.hash.includes('error=');
    if (!hasAuthQuery && !hasAuthHash) return;
    url.searchParams.delete('code');
    url.searchParams.delete('state');
    url.searchParams.delete('error');
    url.searchParams.delete('error_code');
    url.searchParams.delete('error_description');
    const cleanHash = hasAuthHash ? '' : url.hash;
    window.history.replaceState({}, document.title, `${url.pathname}${url.search}${cleanHash}`);
  };

  const verifySession = useCallback(async (session: Session | null) => {
    const seq = ++verificationSeqRef.current;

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
      cleanOAuthUrl();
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
    const oauthError =
      searchParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error_description') ||
      hashParams.get('error');

    if (oauthError) {
      cleanOAuthUrl();
      setSubmitting(false);
      setState({ status: 'error', message: `Google OAuth: ${oauthError}` });
    }

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'SIGNED_OUT') {
        verificationSeqRef.current += 1;
        setSubmitting(false);
        setState({ status: 'signed-out' });
        return;
      }
      if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        if (!oauthError || session) {
          void verifySession(session);
        }
      }
    });

    if (!oauthError) {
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
    setState({ status: 'signed-out' });
  };

  const signIn = async () => {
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

  const signInDemo = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const email = demoEmail.trim().toLowerCase();
    if (email !== 'admin.demo@agenor-domestic.com' && email !== 'admin.demo2@agenor-domestic.com') {
      setDemoPassword('');
      setState({ status: 'error', message: 'Usá una de las cuentas DEMO habilitadas de Domestic.' });
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password: demoPassword,
      });
      if (error) throw error;
    } catch {
      setState({ status: 'error', message: 'No pudimos iniciar sesión en DEMO. Revisá el correo y la contraseña.' });
    } finally {
      setDemoPassword('');
      setSubmitting(false);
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
          style={{ background: 'linear-gradient(155deg, rgba(16,18,22,.58) 0%, rgba(16,18,22,.36) 45%, rgba(16,18,22,.92) 100%)' }}
        />
        <div className="relative flex w-full flex-col justify-between gap-12 p-[clamp(48px,5vw,88px)]">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#3b507a] bg-[#1b2437] text-[#a2baff] shadow-lg">
                <Wallet className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <span className="block text-xl font-semibold tracking-tight text-[#f3f4f7]">Agenor Domestic</span>
                <span className="block text-xs font-medium text-[#8fcab2]">Finanzas personales y del hogar</span>
              </div>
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
              <header className="mb-6">
                <h1 className="text-2xl font-semibold tracking-tight text-[#f3f4f7] sm:text-3xl">
                  {state.status === 'denied' ? 'Cuenta no autorizada' : 'Bienvenido'}
                </h1>
                <p className="mt-2 text-sm leading-5 text-[#adb4c4]">
                  {state.status === 'denied'
                    ? `La sesión de ${state.email} no tiene acceso. Usá una cuenta habilitada de Domestic.`
                    : 'Ingresá con tu cuenta personal o explorá el entorno DEMO.'}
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
                    <div className="mb-5">
                      <button type="button" onClick={() => void signIn()} disabled={submitting}
                        className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-[#3b507a] bg-[#1b2437] px-4 text-sm font-semibold text-[#f3f4f7] shadow-lg shadow-black/25 hover:bg-[#26334e] disabled:opacity-60 transition-colors">
                        <LogIn className="h-5 w-5 text-[#a2baff]" aria-hidden="true" /> Continuar con Google
                      </button>
                    </div>
                  )}

                  {state.status !== 'denied' && (
                    <form className="space-y-4 border-t border-[#353a45] pt-5" onSubmit={event => void signInDemo(event)} aria-labelledby="dom-demo-login">
                      <p id="dom-demo-login" className="text-xs font-semibold uppercase tracking-wider text-[#adb4c4]">Ingresar a DEMO con contraseña</p>
                      <div className="space-y-1.5">
                        <label htmlFor="dom-demo-email" className="block text-[11px] font-medium uppercase tracking-wider text-[#adb4c4]">Correo DEMO</label>
                        <div className="relative">
                          <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#adb4c4]" aria-hidden="true" />
                          <input id="dom-demo-email" type="email" autoComplete="username" value={demoEmail} required disabled={submitting}
                            onChange={event => setDemoEmail(event.target.value)} className={`${loginInputClass} pr-4`} />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="dom-demo-password" className="block text-[11px] font-medium uppercase tracking-wider text-[#adb4c4]">Contraseña DEMO</label>
                        <div className="relative">
                          <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#adb4c4]" aria-hidden="true" />
                          <input id="dom-demo-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={demoPassword}
                            required disabled={submitting} onChange={event => setDemoPassword(event.target.value)} className={`${loginInputClass} pr-11`} />
                          <button type="button" onClick={() => setShowPassword(visible => !visible)}
                            aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                            className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[#adb4c4] hover:text-white focus-visible:ring-2 focus-visible:ring-[#a2baff]">
                            {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                          </button>
                        </div>
                      </div>

                      <button type="submit" disabled={submitting}
                        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#353a45] bg-[#191c22] px-4 text-sm font-semibold text-[#f3f4f7] hover:bg-[#20252f] disabled:opacity-50 transition-colors">
                        Entrar a DEMO <ArrowRight className="h-4 w-4 text-[#8fcab2]" aria-hidden="true" />
                      </button>
                    </form>
                  )}

                  <div className="mt-4 space-y-3">
                    {state.status === 'denied' && (
                      <button type="button" onClick={() => void signIn()} disabled={submitting}
                        className="flex min-h-11 w-full items-center justify-center gap-3 rounded-xl border border-[#3b507a] bg-[#1b2437] px-4 text-sm font-semibold hover:bg-[#26334e] disabled:opacity-60">
                        <LogIn className="h-4 w-4 text-[#a2baff]" aria-hidden="true" /> Continuar con Google
                      </button>
                    )}

                    <details className="rounded-xl border border-[#353a45] bg-[#191c22]/60 px-3 py-2">
                      <summary className="cursor-pointer py-1 text-xs font-medium text-[#adb4c4] hover:text-[#f3f4f7]">Vincular sesión existente</summary>
                      <div className="mt-2 space-y-2">
                        <button type="button" onClick={() => void handlePasteAndApply()} disabled={sessionLoading}
                          className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#353a45] bg-[#191c22] px-3 text-xs font-semibold hover:bg-[#20252f] disabled:opacity-60">
                          <Clipboard className="h-4 w-4 text-[#a2baff]" aria-hidden="true" />
                          {sessionLoading ? 'Vinculando...' : 'Pegar sesión del portapapeles'}
                        </button>
                        <form onSubmit={event => { event.preventDefault(); void handleApplySession(sessionInput); }} className="flex gap-2">
                          <input type="text" aria-label="Token o URL de sesión" placeholder="O pegar token / URL aquí..." value={sessionInput}
                            onChange={event => setSessionInput(event.target.value)}
                            className="min-w-0 flex-1 rounded-lg border border-[#353a45] bg-[#101216] px-3 py-2 text-xs placeholder:text-[#6b7280] focus-visible:border-[#a2baff] focus-visible:outline-none" />
                          <button type="submit" disabled={sessionLoading || !sessionInput.trim()}
                            className="min-h-10 rounded-lg border border-[#3b507a] bg-[#1b2437] px-4 text-xs font-semibold text-[#f3f4f7] hover:bg-[#26334e] disabled:opacity-50">
                            Usar
                          </button>
                        </form>
                      </div>
                    </details>
                  </div>

                  {(state.status === 'error' || state.status === 'denied') && (
                    <button type="button"
                      onClick={() => state.status === 'denied' ? void signOut() : void retryVerification()}
                      className="mt-3 min-h-10 w-full rounded-lg text-xs font-medium text-[#adb4c4] hover:text-white">
                      {state.status === 'denied' ? 'Usar otra cuenta' : 'Reintentar'}
                    </button>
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
