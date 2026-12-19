/**
 * SDK universal de auto-reporte de errores runtime y silenciosos para apps AgenorSoft.
 * Envía errores sanitizados a `hub-error-ingest` (deduplicados por fingerprint en backend y sessionStorage).
 * Cero dependencias externas: compatible con React 18/19, Vite y TypeScript estricto.
 */

export interface AgenorErrorContextSnapshot {
  tenantId?: string | number | null;
  tenantName?: string | null;
  userId?: string | null;
  userName?: string | null;
  userEmail?: string | null;
  accessToken?: string | null;
  vendifySessionToken?: string | null;
  realstateSessionToken?: string | null;
  moduleKey?: string | null;
  submoduleKey?: string | null;
}

export interface AgenorErrorReporterConfig {
  product: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  appVersion?: string;
  getContext: () => AgenorErrorContextSnapshot;
  inferModule?: (pathname: string) => { moduleKey: string; submoduleKey?: string };
  onSilentErrorUserFeedback?: (message: string) => void;
  enableInDev?: boolean;
}

export interface ReportRuntimeErrorOptions {
  moduleKey?: string;
  submoduleKey?: string;
  operation?: string;
  httpStatus?: number;
  silentError?: boolean;
  severity?: 'HIGH' | 'BLOCKED';
  componentName?: string;
  userDescription?: string;
}

const DEDUP_WINDOW_MS = 5 * 60 * 1000;
const USER_FEEDBACK_DEBOUNCE_MS = 6000;
const DEDUP_PREFIX = 'agenor_auto_err:';
const IGNORED_PATH_PARTS = [
  '/functions/v1/hub-error-ingest',
  '/functions/v1/hub-api',
  '/auth/v1/',
  '/realtime/',
  'version.json',
  'release-news',
];

const SENSITIVE_PATTERNS: [RegExp, string][] = [
  [/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [omitido]'],
  [/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[jwt-omitido]'],
  [/(?:sb_secret_|sbp_|service_role|sk_live_|sk_test_)[A-Za-z0-9_-]+/gi, '[secreto-omitido]'],
  [/(["']?(?:password|passwd|secret|api_?key|access_?token|refresh_?token|token|cookie|authorization)["']?\s*[:=]\s*["']?)([^"'\s,;}\]]+)/gi, '$1[omitido]'],
  [/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[correo-omitido]'],
];

let activeConfig: AgenorErrorReporterConfig | null = null;
let installedListeners = false;
let isReporting = false;
let lastFeedbackAt = 0;

export function sanitizeErrorText(value: unknown, maxLen = 1000): string {
  let text = String(value ?? '').trim();
  for (const [pattern, replacement] of SENSITIVE_PATTERNS) {
    text = text.replace(pattern, replacement);
  }
  return text.slice(0, maxLen);
}

export function defaultInferModule(pathname: string): { moduleKey: string; submoduleKey?: string } {
  const parts = pathname
    .split('/')
    .map((p) => p.trim())
    .filter((p) => p && p !== 'app' && !/^\d+$/.test(p) && !/^[0-9a-f]{8}-/i.test(p));
  if (parts.length === 0) return { moduleKey: 'home' };
  if (parts.length === 1) return { moduleKey: parts[0] };
  return { moduleKey: parts[0], submoduleKey: parts[1] };
}

export function shouldIgnoreRuntimeError(error: unknown, httpStatus?: number): boolean {
  if (httpStatus === 401) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const obj = error && typeof error === 'object' ? (error as Record<string, unknown>) : null;
  const name = String(obj?.name ?? '');
  const message = String(obj?.message ?? error ?? '');
  if (name === 'AbortError' || name === 'ChunkLoadError') return true;
  if (
    message.includes('Failed to fetch dynamically imported module') ||
    message.includes('Importing a module script failed') ||
    message.includes('ResizeObserver loop') ||
    message.includes('The user aborted a request')
  ) {
    return true;
  }
  return false;
}

function isDuplicateInSession(key: string, now = Date.now()): boolean {
  if (typeof window === 'undefined' || !window.sessionStorage) return false;
  try {
    const raw = window.sessionStorage.getItem(`${DEDUP_PREFIX}${key}`);
    if (raw && now - Number(raw) < DEDUP_WINDOW_MS) return true;
    window.sessionStorage.setItem(`${DEDUP_PREFIX}${key}`, String(now));
  } catch {
    // Ignore storage quota errors
  }
  return false;
}

function safeStringify(obj: unknown): string {
  try {
    return JSON.stringify(obj) ?? '';
  } catch {
    return '[unserializable-error]';
  }
}

function extractErrorDetails(error: unknown): { name: string; message: string; code: string; stack: string } {
  if (error instanceof Error) {
    const ext = error as Error & { code?: unknown };
    return {
      name: sanitizeErrorText(error.name || 'Error', 120),
      message: sanitizeErrorText(error.message || 'Error inesperado', 1500),
      code: sanitizeErrorText(ext.code ?? '', 80),
      stack: sanitizeErrorText(error.stack ?? '', 1500),
    };
  }
  if (error && typeof error === 'object') {
    const rec = error as Record<string, unknown>;
    return {
      name: sanitizeErrorText(rec.name ?? 'RuntimeError', 120),
      message: sanitizeErrorText(rec.message ?? rec.error_description ?? rec.hint ?? safeStringify(rec), 1500),
      code: sanitizeErrorText(rec.code ?? '', 80),
      stack: sanitizeErrorText(rec.stack ?? '', 1500),
    };
  }
  return {
    name: 'RuntimeError',
    message: sanitizeErrorText(error, 1500) || 'Error inesperado',
    code: '',
    stack: '',
  };
}

function notifySilentFeedback(config: AgenorErrorReporterConfig, userMessage: string, now = Date.now()) {
  if (!config.onSilentErrorUserFeedback) return;
  if (now - lastFeedbackAt < USER_FEEDBACK_DEBOUNCE_MS) return;
  lastFeedbackAt = now;
  config.onSilentErrorUserFeedback(userMessage);
}

export async function reportAgenorRuntimeError(
  error: unknown,
  options: ReportRuntimeErrorOptions = {},
): Promise<boolean> {
  const config = activeConfig;
  if (!config || isReporting) return false;
  isReporting = true;
  try {
    if (shouldIgnoreRuntimeError(error, options.httpStatus)) return false;

    const ctx = config.getContext();
    if (!ctx.tenantId) return false;

    const hasAuth = Boolean(ctx.accessToken || ctx.vendifySessionToken || ctx.realstateSessionToken);
    if (!hasAuth) return false;

    const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
    const inferred = (config.inferModule ?? defaultInferModule)(pathname);
    const moduleKey = options.moduleKey || ctx.moduleKey || inferred.moduleKey || 'general';
    const submoduleKey = options.submoduleKey || ctx.submoduleKey || inferred.submoduleKey || '';
    const details = extractErrorDetails(error);
    if (!details.message) return false;

    const dedupKey = `${config.product}:${ctx.tenantId}:${moduleKey}:${details.name}:${details.message.slice(0, 120)}`;
    if (isDuplicateInSession(dedupKey)) return false;

    if (options.silentError) {
      notifySilentFeedback(
        config,
        options.httpStatus && options.httpStatus >= 500
          ? 'Hubo un problema de comunicación con el servidor. Ya generamos el aviso automático para soporte.'
          : 'Ocurrió un error inesperado al procesar tu acción. Ya lo reportamos automáticamente a soporte.',
      );
    }

    const headers: Record<string, string> = {
      'content-type': 'application/json',
      apikey: config.supabaseAnonKey,
    };
    if (ctx.accessToken) headers.authorization = `Bearer ${ctx.accessToken}`;
    if (ctx.vendifySessionToken) headers['x-vendify-session-token'] = ctx.vendifySessionToken;
    if (ctx.realstateSessionToken) headers['x-realstate-session-token'] = ctx.realstateSessionToken;

    const endpointUrl = `${config.supabaseUrl.replace(/\/+$/, '')}/functions/v1/hub-error-ingest`;
    const payload = {
      product_reference: config.product,
      tenant_reference: String(ctx.tenantId),
      tenant_name: ctx.tenantName ?? null,
      user_reference: ctx.userId ? String(ctx.userId) : undefined,
      user_name: ctx.userName ?? 'Usuario',
      user_email: ctx.userEmail ?? undefined,
      module_key: moduleKey,
      submodule_key: submoduleKey || undefined,
      route: pathname,
      app_version: config.appVersion ?? undefined,
      error_name: details.name,
      error_code: details.code || undefined,
      error_message: options.userDescription ? `${details.message} (${sanitizeErrorText(options.userDescription, 300)})` : details.message,
      rpc_or_endpoint: options.operation || options.componentName || undefined,
      http_status: options.httpStatus ?? undefined,
      stack_excerpt: details.stack || undefined,
      silent_error: Boolean(options.silentError),
      severity: options.severity ?? 'HIGH',
      browser: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 120) : undefined,
      viewport: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : undefined,
    };

    const res = await fetch(endpointUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    isReporting = false;
  }
}

function shouldMonitorUrl(url: string): boolean {
  if (!url) return false;
  if (IGNORED_PATH_PARTS.some((part) => url.includes(part))) return false;
  return url.includes('/rest/v1/') || url.includes('/functions/v1/');
}

export function initAgenorErrorReporter(config: AgenorErrorReporterConfig): void {
  activeConfig = config;
  if (typeof window === 'undefined' || installedListeners) return;
  installedListeners = true;

  window.addEventListener('error', (event) => {
    void reportAgenorRuntimeError(event.error ?? event.message, {
      severity: 'BLOCKED',
      operation: event.filename ? `${event.filename}:${event.lineno}` : undefined,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    if (shouldIgnoreRuntimeError(event.reason)) return;
    void reportAgenorRuntimeError(event.reason, { silentError: true, severity: 'HIGH' });
  });

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const response = await originalFetch(input, init);
    if (response.status >= 400 && shouldMonitorUrl(url)) {
      const cleanUrl = url.split('?')[0];
      void response
        .clone()
        .text()
        .then((raw) => {
          let parsedErr: unknown = `HTTP ${response.status} en ${cleanUrl}`;
          try {
            const jsonBody = JSON.parse(raw) as Record<string, unknown>;
            parsedErr = {
              name: `Http${response.status}Error`,
              message: jsonBody.message || jsonBody.error || jsonBody.hint || `HTTP ${response.status}`,
              code: jsonBody.code || String(response.status),
            };
          } catch {
            if (raw) parsedErr = `HTTP ${response.status}: ${raw.slice(0, 300)}`;
          }
          return reportAgenorRuntimeError(parsedErr, {
            operation: cleanUrl,
            httpStatus: response.status,
            silentError: true,
            severity: response.status >= 500 ? 'BLOCKED' : 'HIGH',
          });
        })
        .catch(() => undefined);
    }
    return response;
  };
}
