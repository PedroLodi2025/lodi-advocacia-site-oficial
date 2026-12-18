import { publicQuery, relevance, selectEvidence, type Documento } from './model';
import { sources, type Source } from './sources';
import { createTransport, type Read } from './transport';

export async function research(topic: string, options: { read?: Read; adapters?: Source[]; now?: Date; signal?: AbortSignal; onSelecting?: () => void } = {}) {
  const now = options.now ?? new Date();
  const query = publicQuery(topic, now);
  const read = options.read ?? createTransport();
  const deadline = AbortSignal.any([AbortSignal.timeout(18_000), ...(options.signal ? [options.signal] : [])]);
  const start = performance.now();
  const outcomes = await Promise.all((options.adapters ?? sources).map(async adapter => {
    try {
      const result = await adapter.search(query, read, now.toISOString().slice(0, 10), deadline);
      return { source: adapter.id, ...result };
    } catch (error) {
      return { source: adapter.id, documents: [], limitations: [error instanceof Error ? error.message : 'Falha na fonte.'] };
    }
  }));
  options.signal?.throwIfAborted();
  options.onSelecting?.();
  const unique = new Map<string, Documento>();
  for (const item of outcomes.flatMap(outcome => outcome.documents)) {
    const previous = unique.get(item.id);
    if (!previous || (!previous.publicadoEm && item.publicadoEm)) unique.set(item.id, item);
  }
  const documents = [...unique.values()].sort((a, b) => {
    const rank = (item: Documento) => Math.max(relevance(item.titulo, query), ...item.trechos.map(part => relevance(part.texto, query)));
    return rank(b) - rank(a) || (b.publicadoEm ?? '').localeCompare(a.publicadoEm ?? '');
  });
  return {
    terms: query.terms, year: query.year, elapsedMs: Math.round(performance.now() - start),
    sources: outcomes.map(({ source, documents: items, limitations }) => ({
      source, recovered: [...new Set(items.map(item => item.id))], limitations,
    })),
    documents, evidence: selectEvidence(documents, query),
  };
}
