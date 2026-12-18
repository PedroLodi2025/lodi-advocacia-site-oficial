import type { EditorialGrounding } from './editorialAiTypes';
import type { EditorialArticleDraft } from './editorialTypes';

export type EditorialResearchReceipt = {
  key: string;
  owner: string;
  draftId: string;
  revision: number;
  savedAt: string;
  grounding: Omit<EditorialGrounding, 'theme'>;
  generatedFieldHashes: Record<string, string>;
  reviewState: Record<string, 'confirmed' | 'needs-review'>;
};

// Registro local por revisão. Conserva somente evidências públicas, vínculos e
// impressões digitais dos campos ainda correspondentes à geração.
export async function createEditorialResearchReceipt(
  owner: string, draftId: string, draft: EditorialArticleDraft, grounding: EditorialGrounding, marks: Record<string, string>,
  reviewState: Record<string, 'confirmed' | 'needs-review'> = {},
) {
  const fields = {
    title: draft.title, summary: draft.summary,
    ...Object.fromEntries(draft.blocks.flatMap((block, index) => [
      [`block-${index}-subtitle`, block.subtitle], [`block-${index}-text`, block.text],
    ])),
    ...Object.fromEntries(draft.faq.flatMap((faq, index) => [
      [`faq-${index}-question`, faq.question], [`faq-${index}-answer`, faq.answer],
    ])),
  };
  const hashes = await Promise.all(Object.entries(fields).filter(([key, value]) => marks[key] === value && value).map(async ([key, value]) => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return [key, Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')] as const;
  }));
  const { theme: _privateTheme, ...publicGrounding } = grounding;
  return { key: JSON.stringify([owner, draftId, draft.revision]), owner, draftId, revision: draft.revision,
    savedAt: new Date().toISOString(), grounding: publicGrounding, generatedFieldHashes: Object.fromEntries(hashes), reviewState };
}

export async function saveEditorialResearchReceipt(receipt: Awaited<ReturnType<typeof createEditorialResearchReceipt>>): Promise<void> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('lodi-editorial-research', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('receipts', { keyPath: 'key' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Armazenamento de referências bloqueado.'));
  });
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction('receipts', 'readwrite');
      transaction.objectStore('receipts').put(receipt);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally { database.close(); }
}

export async function getEditorialResearchReceipt(
  owner: string,
  draftId: string,
  revision: number,
): Promise<EditorialResearchReceipt | null> {
  if (typeof indexedDB === 'undefined') return null;
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('lodi-editorial-research', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('receipts', { keyPath: 'key' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<EditorialResearchReceipt | null>((resolve, reject) => {
      const request = database.transaction('receipts', 'readonly').objectStore('receipts')
        .get(JSON.stringify([owner, draftId, revision]));
      request.onsuccess = () => resolve((request.result as EditorialResearchReceipt | undefined) ?? null);
      request.onerror = () => reject(request.error);
    });
  } finally { database.close(); }
}
