export type Natureza = 'norma' | 'projeto' | 'precedente' | 'comunicado' | 'orientacao';

export interface Documento {
  id: string;
  orgao: string;
  titulo: string;
  natureza: Natureza;
  numero: string | null;
  publicadoEm: string | null;
  vigencia: { inicio: string | null; clausula: string } | null;
  situacao: string | null;
  url: string;
  consultadoEm: string;
  trechos: { localizador: string; texto: string }[];
}

// Apenas termos públicos deste vocabulário podem ser enviados às buscas.
// Cada grupo também reúne grafias e expressões usadas pelos portais.
const vocabulary = [
  { search: 'benefício de prestação continuada', aliases: ['bpc', 'loas', 'beneficio de prestacao continuada', 'beneficio assistencial', 'beneficios assistenciais', 'art 203'] },
  { search: 'autista', aliases: ['tea', 'autismo', 'autista', 'transtorno do espectro autista'] },
  { search: 'seguridade social', aliases: ['seguridade social', 'previdencia social'] },
  { search: 'cadastro único', aliases: ['cadunico', 'cadastro unico'] },
  { search: 'biometria', aliases: ['biometria', 'biometrico'] },
  { search: 'deficiência', aliases: ['deficiencia', 'pessoa com deficiencia'] },
  { search: 'salário mínimo', aliases: ['salario minimo'] },
  { search: 'criança', aliases: ['crianca', 'criancas', 'menor', 'menores', 'adolescentes'] },
  { search: 'assédio moral', aliases: ['assedio moral', 'assedio no trabalho', 'assedio no ambiente de trabalho', 'assedio e outras violencias no trabalho'] },
  { search: 'jornada de trabalho', aliases: ['jornada de trabalho', 'duracao semanal', 'escala 6x1'] },
  { search: 'contrato bancário', aliases: ['contrato bancario', 'contratos bancarios', 'financiamento', 'financiamentos'] },
  { search: 'bloqueio judicial', aliases: ['bloqueio judicial', 'bloqueio de conta', 'sisbajud'] },
  { search: 'guarda compartilhada', aliases: ['guarda compartilhada'] },
  { search: 'pensão alimentícia', aliases: ['pensao alimenticia', 'alimentos'] },
  { search: 'direito do consumidor', aliases: ['direito do consumidor', 'defesa do consumidor'] },
];

const normalize = (value: string) => ' ' + value.normalize('NFD').replace(/\p{M}/gu, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
const matches = (normalized: string, terms: string[]) => terms.some(term => normalized.includes(' ' + term + ' '));
export const cleanText = (value: string) => value.replace(/[\u0000-\u0008\u000b\u000e-\u001f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim();

export function publicQuery(topic: string, asOf: Date) {
  if (topic.length > 500) throw new Error('Tema acima do limite de 500 caracteres.');
  const normalized = normalize(topic);
  const groups = vocabulary.filter(group => matches(normalized, group.aliases));
  if (!groups.length) throw new Error('Informe um assunto jurídico reconhecido pelo vocabulário público.');
  // Só um ano plausível. Números de processo, CPF, nomes e texto livre ficam locais.
  const currentYear = asOf.getUTCFullYear();
  const year = topic.match(/\b(?:em|ano de|para)\s+(20\d\d)(?![\d.\/-])/i)?.[1];
  const terms = groups.flatMap(group => [group.search]);
  return { groups, terms, year: year && Number(year) <= currentYear ? Number(year) : currentYear };
}

export type Consulta = ReturnType<typeof publicQuery>;
export function relevance(value: string, query: Consulta): number {
  const normalized = normalize(value);
  let score = query.groups.reduce((sum, group) => {
    if (!matches(normalized, group.aliases)) return sum;
    return sum + (group.search === 'criança' ? 1 : 4);
  }, 0);
  if (query.terms.includes('benefício de prestação continuada')
    && matches(normalized, ['seguridade social', 'cadastro unico', 'biometria', 'biometrico'])) score += 2;
  return score;
}

const months = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export function dateFrom(value: string): string | null {
  const numeric = value.match(/\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})\b/);
  const written = normalize(value).match(/\b(\d{1,2})(?:o| )? de ([a-z]+) de (\d{4})\b/);
  const iso = value.match(/\b(\d{4})-(\d\d)-(\d\d)\b/);
  const parts = numeric ? [numeric[3], numeric[2], numeric[1]]
    : written ? [written[3], String(months.indexOf(written[2]) + 1), written[1]] : iso?.slice(1);
  if (!parts) return null;
  const result = [parts[0], parts[1].padStart(2, '0'), parts[2].padStart(2, '0')].join('-');
  const date = new Date(result);
  return Number.isFinite(date.valueOf()) && date.toISOString().startsWith(result) ? result : null;
}

export function selectEvidence(documents: Documento[], query: Consulta, byteLimit = 1700, multiple = false) {
  const scored = documents.filter(doc => doc.natureza !== 'projeto').flatMap(doc => doc.trechos
    .filter(trecho => doc.natureza !== 'precedente'
      || (/^(Julgado|Revisado)\b/i.test(doc.situacao ?? '') && trecho.localizador === 'Tese firmada'))
    .map(trecho => {
      const normalized = normalize(trecho.texto);
      let score = relevance(trecho.texto, query);
      if (multiple) {
        // Prioriza dispositivos e orientações substantivos, evitando sumários, preâmbulos e bibliografias.
        if (query.terms.includes('benefício de prestação continuada') && doc.natureza === 'norma'
          && matches(normalized, ['avaliacoes periciais', 'beneficio assistencial', 'beneficios assistenciais', 'reanalise administrativa', 'beneficio de que trata o inciso v'])) score = Math.max(score, 4);
        if (query.terms.includes('assédio moral') && doc.orgao === 'MTE') {
          if (score >= 4 && matches(normalized, ['condutas abusivas', 'violencia psicologica', 'humilhacao', 'por si so'])) score += 3;
          if (matches(normalized, ['provas']) && matches(normalized, ['testemunhas'])) score = Math.max(score, 6);
        }
        if (trecho.texto.length < 105 || /^(?:O SECRET[ÁA]RIO|O MINISTRO|Considerando\b)/i.test(trecho.texto)
          || /https?:\/\//i.test(trecho.texto) || /\b(?:19|20)\d\d\b.*\b(?:OIT|OMS)\b/.test(trecho.texto)) score = 0;
      }
      const recent = doc.publicadoEm?.startsWith(String(query.year)) ? 2 : 0;
      const authority = doc.id.startsWith('br:emc:') && score >= 4 ? 12 : 0;
      return { doc, trecho, score: score >= 4 ? score * 3 + relevance(doc.titulo, query) + recent + authority : 0 };
    })).filter(candidate => candidate.score > 0).sort((a, b) => b.score - a.score);
  const chosen = new Set<string>();
  const sources: Record<string, { documento: string; url: string; localizador: string }> = {};
  const context: { id: string; texto: string }[] = [];
  for (const { doc, trecho } of scored) {
    if (!multiple && chosen.has(doc.id)) continue;
    if (multiple && context.filter(item => sources[item.id].documento === doc.id).length >= (doc.natureza === 'norma' || doc.natureza === 'orientacao' ? 4 : 1)) continue;
    const id = 'F' + (context.length + 1);
    const limit = multiple ? 750 : 380;
    let text = trecho.texto.length <= limit ? trecho.texto : trecho.texto.slice(0, limit).replace(/\s+\S*$/, '');
    if (multiple && text !== trecho.texto) {
      // Evita enviar uma condição legal cortada no meio da frase.
      const end = Math.max(text.lastIndexOf('. '), text.lastIndexOf('; '));
      if (end < 100) continue;
      text = text.slice(0, end + 1);
    }
    const item = { id, texto: text };
    if (Buffer.byteLength(JSON.stringify([...context, item])) > byteLimit) continue;
    context.push(item);
    chosen.add(doc.id);
    sources[id] = { documento: doc.id, url: doc.url, localizador: trecho.localizador };
    if (context.length === (multiple ? 9 : 5)) break;
  }
  return { context, sources, bytes: Buffer.byteLength(JSON.stringify(context)) };
}
