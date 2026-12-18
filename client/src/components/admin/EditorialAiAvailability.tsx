import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AlertCircle, Circle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { auth } from '@/lib/firebase';
import type { EditorialAiInput, EditorialAiResult, EditorialResearchPhase } from '@/lib/editorialAiTypes';

type Suggestion = { input: EditorialAiInput; apply: (value: EditorialAiResult) => void; replaces: boolean; target?: string };
const messages = {
  starting: 'Inicializando assistente editorial.',
  available: 'Assistente editorial disponível.',
  unavailable: 'Assistente editorial indisponível.',
};
const notices = {
  theme: { title: 'Tema obrigatório', description: 'Informe o tema ou título do artigo para continuar.' },
  unavailable: { title: 'Assistente indisponível', description: 'O assistente está temporariamente indisponível.' },
  timeout: { title: 'Tempo excedido', description: 'A geração ultrapassou o tempo previsto. Seus dados foram preservados.' },
  incomplete: { title: 'Resposta incompleta', description: 'Não foi possível concluir a geração. O assistente não conseguiu produzir um artigo completo. Seus dados foram preservados. Tente novamente.' },
  unexpected: { title: 'Falha na geração', description: 'Não foi possível gerar o conteúdo neste momento. Seus dados foram preservados.' },
  insufficient: { title: 'Fundamentação insuficiente', description: 'A pesquisa não encontrou evidências oficiais suficientes. Altere o tema ou opte pela geração sem pesquisa, que exigirá revisão jurídica.' },
  expired: { title: 'Pesquisa expirada', description: 'Realize uma nova geração com pesquisa para atualizar as referências deste artigo.' },
};
const progressLabels: Record<EditorialResearchPhase, string> = {
  researching: 'Pesquisando fontes oficiais.',
  selecting: 'Selecionando referências.',
  generating: 'Gerando conteúdo.',
  preparing: 'Preparando artigo para revisão.',
};

async function assistantRequest(path: string, signal: AbortSignal, body?: object): Promise<Response> {
  const send = () => fetch('/api/editorial-ai/' + path, {
    signal, credentials: 'same-origin', method: body ? 'POST' : 'GET',
    ...(body ? { headers: { 'Content-Type': 'application/json', ...(path === 'generate' ? { Accept: 'application/x-ndjson' } : {}) }, body: JSON.stringify(body) } : {}),
  });
  const response = await send();
  if (response.status !== 401) return response;
  const user = auth.currentUser;
  if (!user) return response;
  const idToken = await user.getIdToken();
  const session = await fetch('/api/editorial-ai/session', {
    method: 'POST', signal, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken, refreshToken: user.refreshToken }),
  });
  return session.ok ? send() : response;
}

async function readGeneration(response: Response, onProgress: (phase: EditorialResearchPhase) => void) {
  if (!response.headers.get('Content-Type')?.includes('application/x-ndjson') || !response.body) {
    return { status: response.status, result: await response.json().catch(() => undefined) };
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) throw new Error('Resposta interrompida.');
      pending += value;
      const lines = pending.split('\n');
      pending = lines.pop()!;
      for (const line of lines) {
        const event = JSON.parse(line);
        if (event.type === 'progress' && Object.hasOwn(progressLabels, event.phase)) onProgress(event.phase);
        if (event.type === 'result') return { status: event.status as number, result: event.body };
      }
    }
  } finally { await reader.cancel().catch(() => {}); }
}

interface EditorialConfirmationModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function EditorialConfirmationModal({ open, title, description, confirmLabel, onCancel, onConfirm }: EditorialConfirmationModalProps) {
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    confirmRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onCancel]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4" role="presentation">
      <div role="dialog" aria-modal="true" aria-labelledby="editorial-confirmation-title" aria-describedby="editorial-confirmation-description" className="w-full max-w-md rounded-lg border border-primary/40 bg-background p-5 text-foreground shadow-2xl">
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <div className="space-y-2">
            <h2 id="editorial-confirmation-title" className="font-display text-xl">{title}</h2>
            <p id="editorial-confirmation-description" className="text-sm leading-relaxed text-muted-foreground">{description}</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
          <Button ref={confirmRef} type="button" onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  );
}

export function useEditorialAssistant(snapshot: object, draftId: string | undefined, step: number, enabled: boolean) {
  const [status, setStatus] = useState<keyof typeof messages>('starting');
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<EditorialResearchPhase>();
  const [insufficient, setInsufficient] = useState(false);
  const [notice, setNotice] = useState<{ title: string; description: string }>();
  const [target, setTarget] = useState<string>();
  const [review, setReview] = useState<{ job: Suggestion; result: EditorialAiResult }>();
  const request = useRef<AbortController>();
  const cancel = () => {
    request.current?.abort();
    request.current = undefined;
    setBusy(false);
    setPhase(undefined);
    setInsufficient(false);
    setReview(undefined);
    setNotice(undefined);
    setTarget(undefined);
  };
  useLayoutEffect(() => {
    cancel();
    return () => request.current?.abort();
  }, [snapshot, draftId, step, enabled]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const response = await assistantRequest('status', AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]));
        const available = response.ok && (await response.json()).available === true;
        if (!controller.signal.aborted) setStatus(available ? 'available' : 'unavailable');
      } catch {
        if (!controller.signal.aborted) setStatus('unavailable');
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(poll, 10_000);
      }
    };
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [enabled]);

  const run = async (job?: Suggestion) => {
    if (request.current || !enabled) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setPhase(undefined);
    setInsufficient(false);
    setTarget(job?.target ?? 'diagnostic');
    setReview(undefined);
    setNotice(undefined);
    let generationSignal: AbortSignal | undefined;
    try {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(job?.input.operation === 'article' ? 155_000 : 70_000)]);
      generationSignal = signal;
      const response = await assistantRequest(job ? 'generate' : 'diagnostic', signal, job?.input ?? {});
      if (controller.signal.aborted) return;
      const { status: code, result } = await readGeneration(response, value => {
        if (!controller.signal.aborted) setPhase(value);
      });
      if (controller.signal.aborted) return;
      if (code >= 400) {
        const noEvidence = result?.reason === 'insufficient-research';
        setInsufficient(noEvidence);
        const message = noEvidence ? notices.insufficient : result?.reason === 'expired-research' ? notices.expired
          : code === 400 ? notices.theme
          : code === 429 ? { title: 'Assistente ocupado', description: 'A geração está em andamento. Aguarde antes de tentar novamente.' }
          : code === 502 ? notices.incomplete
          : code === 504 ? notices.timeout
          : code === 422 ? notices.unexpected : notices.unavailable;
        setNotice(message);
        return;
      }
      if (job?.input.operation === 'article') {
        if (result?.article) job.apply(result);
        else setNotice(notices.incomplete);
      } else if (job?.input.operation === 'category') {
        if (result?.category_id) job.apply(result);
        else setNotice(notices.incomplete);
      }
      else if (job) setReview({ job, result });
      else setNotice({ title: 'Assistente disponível', description: 'O teste do assistente foi concluído com sucesso.' });
    } catch {
      if (controller.signal.aborted) return;
      setNotice(generationSignal?.aborted ? notices.timeout : notices.unexpected);
    } finally {
      if (request.current === controller) { request.current = undefined; setBusy(false); }
    }
  };

  return { status, busy, phase, insufficient, notice, target, review, run, cancel };
}

export function EditorialAiAvailability({ assistant }: { assistant: ReturnType<typeof useEditorialAssistant> }) {
  const { status, busy, run } = assistant;
  return (
    <div className="space-y-3 rounded-md border border-border p-3 text-sm text-muted-foreground">
      <div className="flex flex-wrap items-center gap-3">
        <p role="status" className="flex items-center gap-2">
          <Circle className={`h-3 w-3 fill-current ${busy || status === 'starting' ? 'text-amber-500' : status === 'available' ? 'text-emerald-500' : 'text-red-500'}`} aria-hidden="true" />
          {messages[status]}
        </p>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void run()}>Testar assistente</Button>
      </div>
      <EditorialAiActionFeedback assistant={assistant} target="diagnostic" />
    </div>
  );
}

export function EditorialAiActionFeedback({ assistant, target }: { assistant: ReturnType<typeof useEditorialAssistant>; target: string }) {
  const [confirming, setConfirming] = useState(false);
  if (assistant.target !== target) return null;
  const { busy, notice, review, run, cancel } = assistant;
  const faq = review && 'faq' in review.result ? review.result.faq : undefined;
  return (
    <>
    <div className="space-y-2 text-sm text-muted-foreground">
      {busy && <div className="flex flex-wrap items-center gap-2">
        <p role="status">{target === 'diagnostic' ? 'Testando assistente.' : assistant.phase ? progressLabels[assistant.phase] : 'Preparando solicitação.'}</p>
        <Button type="button" variant="ghost" size="sm" onClick={cancel}>Cancelar</Button>
      </div>}
      {notice && <div role="alert" className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary/5 p-3 text-sm text-muted-foreground">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <div><p className="font-semibold text-foreground">{notice.title}</p><p>{notice.description}</p></div>
      </div>}
      {review && (
        <section aria-label="Sugestão para este campo" className="space-y-3 break-words rounded-md border border-border p-3">
          {faq && <dl className="space-y-2">{faq.map(item => <div key={item.question}><dt className="font-semibold text-foreground">{item.question}</dt><dd>{item.answer}</dd></div>)}</dl>}
          {'text' in review.result && <p className="whitespace-pre-wrap">{review.result.text}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={busy} onClick={() => {
              if (review.job.replaces) setConfirming(true);
              else {
                review.job.apply(review.result);
                cancel();
              }
            }}>Aplicar sugestão</Button>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void run(review.job)}>Gerar novamente</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => { setConfirming(false); cancel(); }}>Descartar</Button>
          </div>
        </section>
      )}
    </div>
    <EditorialConfirmationModal
      open={confirming && Boolean(review)}
      title="Substituir conteúdo do artigo?"
      description="Os textos atuais serão substituídos pelo conteúdo gerado. Você poderá desfazer essa alteração."
      confirmLabel="Substituir conteúdo"
      onCancel={() => setConfirming(false)}
      onConfirm={() => {
        if (!review) return;
        review.job.apply(review.result);
        setConfirming(false);
        cancel();
      }}
    />
    </>
  );
}
