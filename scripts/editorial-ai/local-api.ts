import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { editorialPromptForDate, editorialReferenceDate, generateEditorial, parseEditorialInput } from './editorial-generation';
import { contextFits, groundedCompletion, prepareGrounding, verifyEditorialClaims } from './editorial-grounding';
import { research } from '../legal-research';
import type { EditorialGrounding, EditorialResearchPhase } from '../../client/src/lib/editorialAiTypes';
import type { Complete } from './editorial-generation';

const SESSION_COOKIE = 'editorial_ai_session';
const SESSION_TTL_MS = 15 * 60 * 1000;
const MAX_BODY_BYTES = 8 * 1024;
const MAX_DIAGNOSTIC_PER_MINUTE = 5;
const DIAGNOSTIC_PROMPT = 'Responda em português brasileiro, em uma frase curta, com uma orientação geral para organizar documentos bancários. Use somente conteúdo genérico e não faça promessas.';

export interface LocalAiApiOptions {
  allowedHost: string;
  aiHost?: '127.0.0.1';
  aiPort?: number;
  apiKey?: string;
  modelId?: string;
  sessionTtlMs?: number;
  requestTimeoutMs?: number;
  verifyAdminToken?: (idToken: string) => Promise<boolean>;
  verifySessionProof?: (refreshToken: string, idToken: string) => Promise<boolean>;
  fetchImpl?: typeof fetch;
  tokenFactory?: () => string;
  now?: () => number;
  researcher?: typeof research;
}

interface LocalSession {
  idToken: string;
  expiresAt: number;
  diagnosticTimes: number[];
  inFlight: boolean;
  grounding: Map<string, EditorialGrounding>;
}

interface ApiResponse {
  status: number;
  body: Record<string, unknown>;
  headers?: Record<string, string>;
}

const jsonResponse = (status: number, body: Record<string, unknown>, headers?: Record<string, string>): ApiResponse => ({ status, body, headers });

const parseCookies = (header: string | undefined): Record<string, string> => Object.fromEntries(
  (header || '').split(';').map((part) => part.trim().split('=' as const)).filter(([key, value]) => key && value).map(([key, ...value]) => [key, decodeURIComponent(value.join('='))]),
);

const readBody = async (request: IncomingMessage): Promise<string> => {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > MAX_BODY_BYTES) throw new Error('payload-too-large');
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
};

const isLoopbackRequest = (request: IncomingMessage, allowedHost: string): boolean => {
  const remote = request.socket.remoteAddress;
  if (remote !== '127.0.0.1') return false;
  if (request.headers.host !== allowedHost) return false;
  const origin = request.headers.origin;
  if (origin && origin !== `http://${allowedHost}`) return false;
  const fetchSite = request.headers['sec-fetch-site'];
  return !fetchSite || fetchSite === 'same-origin' || fetchSite === 'none';
};

const isStateChanging = (method: string): boolean => method === 'POST' || method === 'DELETE';

export class LocalAiApi {
  private readonly sessions = new Map<string, LocalSession>();
  private readonly options: Required<Pick<LocalAiApiOptions, 'allowedHost' | 'aiHost' | 'aiPort' | 'sessionTtlMs' | 'requestTimeoutMs' | 'fetchImpl' | 'tokenFactory' | 'now' | 'modelId' | 'researcher'>> & Pick<LocalAiApiOptions, 'apiKey' | 'verifyAdminToken' | 'verifySessionProof'>;
  private inferenceActive = false;
  private generationTimes: number[] = [];

  constructor(options: LocalAiApiOptions) {
    this.options = {
      allowedHost: options.allowedHost,
      aiHost: options.aiHost || '127.0.0.1',
      aiPort: options.aiPort || 12401,
      modelId: options.modelId || 'editorial-local',
      sessionTtlMs: options.sessionTtlMs || SESSION_TTL_MS,
      requestTimeoutMs: options.requestTimeoutMs || 60_000,
      fetchImpl: options.fetchImpl || fetch,
      tokenFactory: options.tokenFactory || (() => randomBytes(32).toString('base64url')),
      now: options.now || Date.now,
      apiKey: options.apiKey,
      verifyAdminToken: options.verifyAdminToken,
      verifySessionProof: options.verifySessionProof,
      researcher: options.researcher || research,
    };
  }

  async handle(request: IncomingMessage, response: ServerResponse, next: () => void): Promise<void> {
    const pathname = new URL(request.url || '/', `http://${this.options.allowedHost}`).pathname;
    if (!pathname.startsWith('/api/editorial-ai')) return next();

    const controller = new AbortController();
    const abort = () => controller.abort();
    response.once('close', abort);
    let streaming = false;
    const progress = (phase: EditorialResearchPhase) => {
      if (request.headers.accept !== 'application/x-ndjson' || response.destroyed) return;
      if (!streaming) {
        response.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        streaming = true;
      }
      response.write(JSON.stringify({ type: 'progress', phase }) + '\n');
    };
    let result: ApiResponse;
    try { result = await this.process(request, pathname, controller.signal, progress); }
    catch { result = jsonResponse(400, { error: 'Solicitação inválida.' }); }
    finally { response.off('close', abort); }
    if (response.destroyed) return;
    if (streaming) {
      response.end(JSON.stringify({ type: 'result', status: result.status, body: result.body }) + '\n');
      return;
    }
    response.statusCode = result.status;
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    if (result.headers) Object.entries(result.headers).forEach(([name, value]) => response.setHeader(name, value));
    response.end(JSON.stringify(result.body));
  }

  private async process(request: IncomingMessage, pathname: string, signal: AbortSignal, progress: (phase: EditorialResearchPhase) => void): Promise<ApiResponse> {
    const method = request.method || 'GET';
    if (!isLoopbackRequest(request, this.options.allowedHost)) return jsonResponse(403, { error: 'Acesso local não autorizado.' });
    if (isStateChanging(method) && request.headers.origin !== `http://${this.options.allowedHost}`) {
      return jsonResponse(403, { error: 'Origem não autorizada.' });
    }

    if (pathname === '/api/editorial-ai/session' && method === 'POST') return this.createSession(request);
    if (pathname === '/api/editorial-ai/session' && method === 'DELETE') {
      const session = this.getSession(request);
      if (!session) return jsonResponse(401, { error: 'Sessão editorial local ausente.' });
      this.deleteSession(request);
      return jsonResponse(204, {}, { 'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/api/editorial-ai; Max-Age=0` });
    }

    const session = this.getSession(request);
    if (!session) return jsonResponse(401, { error: 'Sessão editorial local ausente.' });
    if (pathname === '/api/editorial-ai/status' && method === 'GET') return this.status();
    if (pathname === '/api/editorial-ai/diagnostic' && method === 'POST') return this.diagnostic(request, session);
    if (pathname === '/api/editorial-ai/generate' && method === 'POST') {
      const authorized = await this.options.verifyAdminToken?.(session.idToken).catch(() => false);
      if (!authorized) return jsonResponse(403, { error: 'Autorização administrativa não confirmada.' });
      return this.generate(request, session, signal, progress);
    }
    return jsonResponse(404, { error: 'Operação editorial local inexistente.' });
  }

  private async createSession(request: IncomingMessage): Promise<ApiResponse> {
    if (!this.options.verifyAdminToken) return jsonResponse(503, { error: 'Assistente editorial local indisponível.' });
    let body: { idToken?: unknown; refreshToken?: unknown };
    try {
      body = JSON.parse(await readBody(request) || '{}') as typeof body;
    } catch (error) {
      return jsonResponse(error instanceof Error && error.message === 'payload-too-large' ? 413 : 400, { error: 'Dados de sessão inválidos.' });
    }
    if (typeof body.idToken !== 'string' || body.idToken.length < 20 || body.idToken.length > 8_000) {
      return jsonResponse(401, { error: 'Sessão administrativa não confirmada.' });
    }
    let authorized = false;
    try {
      const proof = this.options.verifySessionProof;
      authorized = (!proof || (typeof body.refreshToken === 'string' && body.refreshToken.length <= 2048 &&
        await proof(body.refreshToken, body.idToken))) && await this.options.verifyAdminToken(body.idToken);
    } catch { authorized = false; }
    if (!authorized) return jsonResponse(403, { error: 'Autorização administrativa não confirmada.' });

    const token = this.options.tokenFactory();
    this.deleteSession(request);
    for (const [key, session] of this.sessions) if (session.expiresAt <= this.options.now()) this.sessions.delete(key);
    if (this.sessions.size >= 64) return jsonResponse(429, { error: 'Limite de sessões locais atingido.' });
    this.sessions.set(token, { idToken: body.idToken, expiresAt: this.options.now() + this.options.sessionTtlMs, diagnosticTimes: [], inFlight: false, grounding: new Map() });
    return jsonResponse(201, { authenticated: true }, { 'Set-Cookie': `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/api/editorial-ai; Max-Age=${Math.floor(this.options.sessionTtlMs / 1000)}` });
  }

  private getSession(request: IncomingMessage): LocalSession | null {
    const token = parseCookies(request.headers.cookie)[SESSION_COOKIE];
    if (!token) return null;
    const session = this.sessions.get(token);
    if (!session || session.expiresAt <= this.options.now()) {
      this.sessions.delete(token);
      return null;
    }
    return session;
  }

  private deleteSession(request: IncomingMessage): void {
    const token = parseCookies(request.headers.cookie)[SESSION_COOKIE];
    if (token) this.sessions.delete(token);
  }

  private async status(): Promise<ApiResponse> {
    const available = await this.executorAvailable();
    return jsonResponse(200, { available, label: available ? 'Assistente editorial disponível.' : 'Assistente editorial indisponível.' });
  }

  private async generate(request: IncomingMessage, session: LocalSession, disconnected: AbortSignal, progress: (phase: EditorialResearchPhase) => void): Promise<ApiResponse> {
    if (!this.options.apiKey) return jsonResponse(503, { error: 'Assistente editorial indisponível.' });
    let input;
    try { input = parseEditorialInput(JSON.parse(await readBody(request))); }
    catch { return jsonResponse(400, { error: 'Dados de geração inválidos ou acima do limite.' }); }
    if (!input) return jsonResponse(400, { error: 'Informe o tema ou título do artigo para continuar.' });
    const now = this.options.now();
    const referenceDate = editorialReferenceDate(now);
    const systemPrompt = editorialPromptForDate(referenceDate);
    this.generationTimes = this.generationTimes.filter(timestamp => now - timestamp < 60_000);
    if (this.inferenceActive || this.generationTimes.length >= 5) {
      return jsonResponse(429, { error: 'Assistente ocupado. Aguarde antes de tentar novamente.' });
    }
    this.inferenceActive = true;
    this.generationTimes.push(now);
    const searching = input.operation === 'article' && input.search !== false;
    const timeout = this.options.requestTimeoutMs * (input.operation === 'article' ? 2 : 1) + (searching ? 20_000 : 0);
    const signal = AbortSignal.any([disconnected, AbortSignal.timeout(timeout)]);
    try {
      let grounding: EditorialGrounding | undefined;
      if (searching && input.operation === 'article') {
        progress('researching');
        try {
          const recovered = await this.options.researcher(input.theme, {
            signal, now: new Date(now), onSelecting: () => progress('selecting'),
          });
          grounding = await prepareGrounding(input, recovered, now) ?? undefined;
        } catch {
          signal.throwIfAborted();
        }
        signal.throwIfAborted();
        if (!grounding) return jsonResponse(422, { reason: 'insufficient-research', error: 'Não foram encontradas evidências oficiais suficientes.' });
      } else if ('researchId' in input && input.researchId) {
        const saved = session.grounding.get(input.researchId);
        if (!saved || saved.id !== input.researchId || saved.expiresAt <= now || saved.area !== input.area || saved.theme !== input.theme.trim()) {
          return jsonResponse(409, { reason: 'expired-research', error: 'As referências da pesquisa não estão mais disponíveis.' });
        }
        grounding = { ...saved, references: {} };
      }
      progress('generating');
      const complete: Complete = async (instruction, data, maxTokens, output, systemOverride) => {
        signal.throwIfAborted();
        const userContent = instruction + '\nDados editoriais: ' + JSON.stringify(data);
        // Limite conservador em bytes UTF-8, com margem para o template local.
        const activeSystemPrompt = systemOverride ?? systemPrompt;
        if (!contextFits(instruction, data, maxTokens, activeSystemPrompt)) throw new Error('editorial-budget');
        const upstream = await this.options.fetchImpl(`http://${this.options.aiHost}:${this.options.aiPort}/v1/chat/completions`, {
          method: 'POST', redirect: 'error', signal,
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.options.apiKey}` },
          body: JSON.stringify({
            model: this.options.modelId, temperature: 0.15, max_tokens: maxTokens,
            response_format: output
              ? { type: 'json_schema', json_schema: { ...output, strict: true } }
              : { type: 'json_object' },
            messages: [{ role: 'system', content: activeSystemPrompt }, { role: 'user', content: userContent }],
          }),
        });
        if (!upstream.ok) throw new Error('editorial-unavailable');
        const payload = await upstream.json();
        const choice = payload?.choices?.[0];
        if (choice?.finish_reason !== 'stop' || typeof choice.message?.content !== 'string') throw new Error('invalid-editorial-output');
        return JSON.parse(choice.message.content);
      };
      const result = await generateEditorial(input, grounding ? groundedCompletion(complete, grounding, input.operation, systemPrompt) : complete);
      signal.throwIfAborted();
      if (input.operation === 'article' && grounding && 'article' in result) {
        const review = await verifyEditorialClaims(complete, result.article, grounding, referenceDate);
        grounding.reviewWarnings = review.warnings;
        grounding.reviewCoverage = review.coverage;
        signal.throwIfAborted();
      }
      progress('preparing');
      if (input.operation === 'article' && grounding) {
        for (const [id, previous] of session.grounding) if (previous.expiresAt <= now) session.grounding.delete(id);
        session.grounding.set(grounding.id, grounding);
        if (session.grounding.size > 4) session.grounding.delete(session.grounding.keys().next().value!);
      }
      return jsonResponse(200, { ...result, ...(grounding ? { grounding } : {}) });
    } catch (error) {
      if (signal.aborted) return jsonResponse(504, { error: 'A geração foi interrompida ou excedeu o tempo disponível.' });
      if (error instanceof Error && error.message === 'editorial-budget') return jsonResponse(422, { error: 'Reduza o material de referência ou o texto de entrada para gerar a sugestão.' });
      if (error instanceof TypeError || (error instanceof Error && error.message === 'editorial-unavailable')) return jsonResponse(503, { error: 'Assistente editorial indisponível.' });
      return jsonResponse(502, { error: 'A sugestão veio incompleta ou fora do formato esperado. Tente novamente.' });
    } finally {
      this.inferenceActive = false;
    }
  }

  private async diagnostic(request: IncomingMessage, session: LocalSession): Promise<ApiResponse> {
    let body: unknown = {};
    try { body = JSON.parse(await readBody(request) || '{}'); } catch (error) {
      return jsonResponse(error instanceof Error && error.message === 'payload-too-large' ? 413 : 400, { error: 'Diagnóstico inválido.' });
    }
    if (!body || typeof body !== 'object' || Object.keys(body as object).length > 0) return jsonResponse(400, { error: 'O diagnóstico local não aceita prompts personalizados.' });
    const now = this.options.now();
    session.diagnosticTimes = session.diagnosticTimes.filter((timestamp) => now - timestamp < 60_000);
    if (session.diagnosticTimes.length >= MAX_DIAGNOSTIC_PER_MINUTE) return jsonResponse(429, { error: 'Limite temporário de diagnósticos atingido.' });
    if (this.inferenceActive || session.inFlight) return jsonResponse(429, { error: 'Já existe uma verificação editorial em andamento.' });
    session.diagnosticTimes.push(now);
    session.inFlight = true;
    this.inferenceActive = true;
    try {
      const response = await this.fetchWithTimeout(`http://${this.options.aiHost}:${this.options.aiPort}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...this.options.apiKey ? { Authorization: `Bearer ${this.options.apiKey}` } : {} },
        body: JSON.stringify({ model: this.options.modelId, messages: [{ role: 'user', content: DIAGNOSTIC_PROMPT }], temperature: 0.1, max_tokens: 96 }),
      });
      if (!response.ok) return jsonResponse(503, { error: 'Assistente editorial indisponível.' });
      const payload = await response.json() as { choices?: Array<{ message?: { content?: unknown }; finish_reason?: unknown }> };
      const content = payload.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || content.trim().length === 0) return jsonResponse(502, { error: 'Resposta do assistente não pôde ser validada.' });
      return jsonResponse(200, { ok: true, response: content.trim().slice(0, 1_000) });
    } catch {
      return jsonResponse(504, { error: 'Tempo de resposta do assistente esgotado.' });
    } finally {
      session.inFlight = false;
      this.inferenceActive = false;
    }
  }

  private async executorAvailable(): Promise<boolean> {
    try {
      const headers = this.options.apiKey ? { Authorization: `Bearer ${this.options.apiKey}` } : undefined;
      const health = await this.fetchWithTimeout(`http://${this.options.aiHost}:${this.options.aiPort}/health`, { headers });
      if (!health.ok) return false;
      const models = await this.fetchWithTimeout(`http://${this.options.aiHost}:${this.options.aiPort}/v1/models`, { headers });
      if (!models.ok) return false;
      const payload = await models.json() as { data?: unknown[] };
      return Array.isArray(payload.data) && payload.data.length > 0;
    } catch {
      return false;
    }
  }

  private async fetchWithTimeout(url: string, init: RequestInit = {}): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.options.requestTimeoutMs);
    return Promise.race([
      this.options.fetchImpl(url, { ...init, signal: controller.signal }),
      new Promise<Response>((_, reject) => setTimeout(() => reject(new Error('timeout')), this.options.requestTimeoutMs)),
    ]).finally(() => clearTimeout(timer));
  }
}

export type EditorialAiAuthMode = 'emulator' | 'production';

export interface EditorialAiAuthConfig {
  mode: EditorialAiAuthMode;
  projectId: string;
  apiKey: string;
  valid: boolean;
}

export const resolveEditorialAiAuthConfig = (env: NodeJS.ProcessEnv = process.env): EditorialAiAuthConfig => {
  const rawMode = env.EDITORIAL_AI_AUTH_MODE?.trim();
  if (!rawMode || rawMode === 'emulator') {
    return { mode: 'emulator', projectId: 'demo-lodi-advocacia', apiKey: 'demo-api-key', valid: true };
  }
  if (rawMode === 'production') {
    const projectId = env.FIREBASE_PROJECT_ID?.trim() || '';
    const apiKey = env.FIREBASE_API_KEY?.trim() || '';
    return { mode: 'production', projectId, apiKey, valid: Boolean(projectId && apiKey) };
  }
  return { mode: 'emulator', projectId: '', apiKey: '', valid: false };
};

export const verifyEditorialAdminToken = async (
  idToken: string,
  config: EditorialAiAuthConfig,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> => {
  if (!idToken || !config.valid) return false;
  const firestoreOrigin = config.mode === 'production' ? 'https://firestore.googleapis.com' : 'http://127.0.0.1:8085';
  try {
    const authUrl = config.mode === 'production'
      ? `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(config.apiKey)}`
      : `http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(config.apiKey)}`;
    const authResponse = await fetchImpl(authUrl, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    if (!authResponse.ok) return false;
    const authPayload = await authResponse.json() as { users?: Array<{ localId?: string; email?: string }> };
    const user = authPayload.users?.[0];
    if (!user?.localId) return false;
    if (config.mode === 'emulator' && !user.email?.endsWith('@demo.test')) return false;
    const profileUrl = `${firestoreOrigin}/v1/projects/${encodeURIComponent(config.projectId)}/databases/(default)/documents/users/${encodeURIComponent(user.localId)}`;
    const profile = await fetchImpl(profileUrl, {
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!profile.ok) return false;
    const profilePayload = await profile.json() as { fields?: { role?: { stringValue?: string } } };
    return profilePayload.fields?.role?.stringValue === 'admin';
  } catch {
    return false;
  }
};

export const verifyEditorialSessionProof = async (
  refreshToken: string,
  idToken: string,
  config: EditorialAiAuthConfig,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> => {
  if (!refreshToken || !idToken || !config.valid) return false;
  const tokenUrl = config.mode === 'production'
    ? `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(config.apiKey)}`
    : `http://127.0.0.1:9099/securetoken.googleapis.com/v1/token?key=${encodeURIComponent(config.apiKey)}`;
  try {
    const response = await fetchImpl(tokenUrl, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken }),
    });
    if (!response.ok) return false;
    const session = await response.json() as { user_id?: unknown };
    const parts = idToken.split('.');
    if (parts.length !== 3) return false;
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      sub?: unknown;
      aud?: unknown;
      exp?: unknown;
    };
    return typeof session.user_id === 'string'
      && session.user_id === claims.sub
      && claims.aud === config.projectId
      && typeof claims.exp === 'number'
      && claims.exp * 1000 > Date.now();
  } catch {
    return false;
  }
};

export const verifyDemoAdminToken = (idToken: string, fetchImpl: typeof fetch = fetch): Promise<boolean> =>
  verifyEditorialAdminToken(idToken, resolveEditorialAiAuthConfig({}), fetchImpl);

export { DIAGNOSTIC_PROMPT };

export const verifyLocalSessionProof = (refreshToken: string, idToken: string, fetchImpl: typeof fetch = fetch): Promise<boolean> =>
  verifyEditorialSessionProof(refreshToken, idToken, resolveEditorialAiAuthConfig({}), fetchImpl);
