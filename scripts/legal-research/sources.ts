import { execFile } from 'node:child_process';
import { JSDOM, VirtualConsole } from 'jsdom';
import { cleanText, dateFrom, relevance, type Consulta, type Documento, type Natureza } from './model';
import { approvedUrl, type Read } from './transport';

export interface SourceResult {
  documents: Documento[];
  limitations: string[];
}

export interface Source {
  id: string;
  search(query: Consulta, read: Read, date: string, signal: AbortSignal): Promise<SourceResult>;
}

export const CJF = 'https://www.cjf.jus.br/cjf/corregedoria-da-justica-federal/turma-nacional-de-uniformizacao/temas-representativos';
const SENADO = 'https://legis.senado.leg.br';
const CAMARA = 'https://dadosabertos.camara.leg.br/api/v2/proposicoes';
const MDS = 'https://www.gov.br/mds/pt-br/acoes-e-programas/beneficio-de-prestacao-continuada-bpc/normativos';
const MDS_INSTRUCTIONS = 'https://www.gov.br/mds/pt-br/acesso-a-informacao/legislacao/instrucoes';
const INSS = 'https://www.gov.br/inss/pt-br/centrais-de-conteudo/legislacao/portarias-conjuntas/';

const withParams = (base: string, values: Record<string, string>) => {
  const url = new URL(base);
  url.search = new URLSearchParams(values).toString();
  return url;
};

type Row = Record<string, unknown>;
const object = (value: unknown): Row => value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
const rows = (value: unknown): Row[] => (Array.isArray(value) ? value : value ? [value] : []).map(object);
const string = (value: unknown) => typeof value === 'string' || typeof value === 'number' ? cleanText(String(value)) : '';
const text = (element: Element | null | undefined) => cleanText(element?.textContent ?? '');
const domain = (host: string) => (url: URL) => url.hostname === host;
const safeLink = (value: string, base: URL, accept: (url: URL) => boolean): URL | null => {
  if (!value) return null;
  try {
    const url = approvedUrl(new URL(value, base));
    return !url.search && accept(url) ? url : null;
  } catch { return null; }
};

const html = <T>(bytes: Buffer, url: URL, type: string, parse: (doc: Document) => T): T => {
  // JSDOM sem execução de scripts e sem carregamento de recursos externos.
  const dom = new JSDOM(bytes, { url: url.href, contentType: type, virtualConsole: new VirtualConsole() });
  try {
    dom.window.document.querySelectorAll('script,style,iframe,object,embed,template,del,strike,s,[hidden]').forEach(node => node.remove());
    return parse(dom.window.document);
  } finally { dom.window.close(); }
};
const json = (body: Buffer) => object(JSON.parse(body.toString('utf8')));
const failure = (error: unknown) => error instanceof Error ? error.message : 'Falha na fonte.';
const aggregate = (results: SourceResult[]): SourceResult => ({
  documents: results.flatMap(r => r.documents), limitations: [...new Set(results.flatMap(r => r.limitations))],
});

function kind(title: string): Natureza {
  if (/\b(lei|decreto|emenda constitucional|portaria|resolu[cç][aã]o|instru[cç][aã]o normativa)\b/i.test(title)) return 'norma';
  if (/^comunicado\b/i.test(title)) return 'comunicado';
  return 'orientacao';
}

function number(title: string) {
  return title.match(/(?:n[º°o.]\s*|tema\s+)(\d[\d.]*)/i)?.[1]?.replace(/\.$/, '') ?? null;
}

export function parseProvisions(parts: string[], fallback: string) {
  let article = fallback;
  const trechos: Documento['trechos'] = [];
  for (const part of parts) {
    const texto = cleanText(part);
    const match = texto.match(/^[“"']?\s*(Art\.\s*\d+[ºo]?(?:-[A-Z])?)/i);
    if (match) article = match[1];
    if (texto.length < 25 || /^[\s.]+$/.test(texto)) continue;
    const paragraph = texto.match(/^\s*(§\s*\d+[ºo]?)/);
    trechos.push({ localizador: paragraph ? article + ', ' + paragraph[1] : article, texto });
  }
  return trechos;
}

function contents(doc: Document) {
  return Array.from((doc.querySelector('#content-core, #textoNorma, #content') ?? doc.body)
    .querySelectorAll('p'), p => text(p)).filter(Boolean);
}

function assemble(meta: Omit<Documento, 'vigencia' | 'publicadoEm' | 'trechos'>, parts: string[], publication?: string | null): Documento {
  const marker = parts.find(p => /publicad[oa] (no|em:?\s)\s*(DOU|\d)/i.test(p));
  const published = publication ?? dateFrom(marker ?? '');
  const clause = parts.findLast(p => /^Art\.\s*\d+[\sºo.]?.{0,180}\bentr(?:a|ar[aá]) em vigor/i.test(p));
  const republication = parts.some(p => /\brepublicad[ao] por ter sa[ií]do/i.test(p));
  const onPublication = clause && /data (?:da(?: sua)?|de sua|de) publica[cç][aã]o/i.test(clause);
  return {
    ...meta, publicadoEm: published, situacao: republication ? 'Republicação' : meta.situacao,
    trechos: parseProvisions(parts, 'Texto do documento'),
    vigencia: clause ? { clausula: clause, inicio: onPublication ? (republication ? null : published) : dateFrom(clause) } : null,
  };
}

export function parseTnu(doc: Document, base: URL, date: string): Documento[] {
  return Array.from(doc.querySelectorAll('article.tema-card')).flatMap(card => {
    const title = card.querySelector('.tema-card__numero a');
    const url = safeLink(title?.getAttribute('href') ?? '', base, link => link.pathname.startsWith(new URL(CJF).pathname + '/'));
    const id = number(text(title));
    if (!url || !id) return [];
    const fields = Object.fromEntries(Array.from(card.querySelectorAll('dt'), dt => [text(dt), text(dt.nextElementSibling)]));
    const thesis = text(card.querySelector('.tema-card__bloco--tese-firmada .tema-card__texto'));
    const question = text(card.querySelector('.tema-card__bloco--questao-submetida .tema-card__texto'));
    return [{
      id: 'tnu:' + id, orgao: 'CJF/TNU', titulo: text(title), natureza: 'precedente' as const, numero: id,
      publicadoEm: dateFrom(fields['Acórdão publicado em'] ?? ''), vigencia: null,
      situacao: text(card.querySelector('.tema-card__situacao')).replace(/^Situação:\s*/, ''),
      url: url.href, consultadoEm: date,
      trechos: [{ localizador: 'Questão submetida', texto: question }, { localizador: 'Tese firmada', texto: thesis }].filter(item => item.texto),
    }];
  });
}

const termsFor = (query: Consulta) => {
  const terms = [...query.terms];
  // Expansão fixa de vocabulário público, sem texto cru da consulta.
  if (terms.includes('benefício de prestação continuada')) terms.push('BPC');
  return terms.slice(0, 5);
};
const tnu: Source = {
  id: 'cjf-tnu',
  async search(query, read, date, signal) {
    const result = await Promise.allSettled(termsFor(query).map(async q => {
      const page = await read(withParams(CJF, { q, order: 'desc', per_page: '10' }), 'text/html', signal);
      const parsed = html(page.body, page.url, page.type, doc => {
        if (!doc.querySelector('#search-temas')) throw new Error('Índice de temas não reconhecido.');
        return parseTnu(doc, page.url, date);
      });
      return parsed;
    }));
    return {
      documents: result.flatMap(r => r.status === 'fulfilled' ? r.value : []),
      limitations: result.flatMap(r => r.status === 'rejected' ? [failure(r.reason)] : []),
    };
  },
};

const camara: Source = {
  id: 'camara',
  async search(query, read, date, signal) {
    const results = await Promise.all(termsFor(query).map(async keywords => {
      try {
        const response = await read(withParams(CAMARA, { keywords, ano: String(query.year), itens: '10' }), 'application/json', signal);
        const data = json(response.body).dados;
        if (!Array.isArray(data)) throw new Error('Lista de proposições não reconhecida.');
        const documents: Documento[] = data.flatMap(item => {
          const row = object(item);
          const id = string(row.id);
          const title = [string(row.siglaTipo), string(row.numero) + '/' + string(row.ano)].join(' ');
          const ementa = string(row.ementa);
          if (!/^\d+$/.test(id) || !ementa || !relevance(ementa, query)) return [];
          return [{
            id: 'camara:' + id, orgao: 'Câmara dos Deputados', titulo: title, natureza: 'projeto' as const,
            numero: string(row.numero) || null, publicadoEm: null, vigencia: null, situacao: null,
            url: 'https://www.camara.leg.br/propostas-legislativas/' + id, consultadoEm: date,
            trechos: [{ localizador: 'Ementa da proposição', texto: ementa }],
          }];
        });
        return { documents, limitations: [] };
      } catch (error) { return { documents: [], limitations: [failure(error)] }; }
    }));
    return aggregate(results);
  },
};

const senado: Source = {
  id: 'senado',
  async search(query, read, date, signal) {
    const index = await read(withParams(SENADO + '/dadosabertos/legislacao/lista', { tipo: 'EMC', ano: String(query.year) }), 'application/json', signal);
    const listed = object(json(index.body).ListaDocumento);
    if (!Object.hasOwn(listed, 'documentos')) throw new Error('Índice de emendas não reconhecido.');
    const candidates = rows(object(listed.documentos).documento)
      .filter(row => /^\d+$/.test(string(row.id)))
      .sort((a, b) => relevance(string(b.ementa), query) - relevance(string(a.ementa), query))
      .slice(0, 6); // Ementas de emendas amplas podem omitir o assunto exato.
    const results = await Promise.all(candidates.map(async row => {
      const id = string(row.id);
      try {
        const detail = await read(SENADO + '/dadosabertos/legislacao/' + id, 'application/json', signal);
        const data = rows(object(object(json(detail.body).DetalheDocumento).documentos).documento)[0];
        const pub = rows(object(data?.publicacoes).publicacao)
          .find(item => item.tipo === 'PUB' && /^\d+$/.test(string(item.idBinario)));
        if (!pub) throw new Error('Publicação original com texto indisponível.');
        const page = await read(SENADO + '/norma/' + id + '/publicacao/' + string(pub.idBinario), 'text/html', signal);
        const parts = html(page.body, page.url, page.type, contents);
        if (!parts.some(part => /entr(?:a|ar[aá]) em vigor|^Art\.\s*1[ºo.\s]/i.test(part))) throw new Error('Texto da emenda não reconhecido.');
        const titulo = string(row.normaNome);
        if (!parts.some(p => relevance(p, query) >= 4) && !relevance(string(row.ementa), query)) return { documents: [], limitations: [] };
        return { documents: [assemble({
          id: 'br:emc:' + query.year + ':' + string(row.numero), orgao: 'Congresso Nacional', titulo,
          natureza: 'norma', numero: string(row.numero) || null, situacao: null, url: page.url.href, consultadoEm: date,
        }, parts, dateFrom(string(pub.data)))], limitations: [] };
      } catch (error) { return { documents: [], limitations: [string(row.normaNome) + ' — ' + failure(error)] }; }
    }));
    return aggregate(results);
  },
};

const planalto: Source = {
  id: 'planalto',
  async search(query, read, date, signal) {
    const index = await read('https://www.planalto.gov.br/ccivil_03/constituicao/emendas/emc/quadro_emc.htm', 'text/html', signal);
    const list = html(index.body, index.url, index.type, doc =>
      Array.from(doc.querySelectorAll('tr a[href]')).flatMap(a => {
        const row = text(a.closest('tr'));
        const url = safeLink(a.getAttribute('href') ?? '', index.url, link => /^(www\.)?planalto\.gov\.br$/.test(link.hostname) && /\/emc\d+\.htm$/i.test(link.pathname));
        const score = relevance(row, query);
        return url && score > 0 ? [{ row, url, score }] : [];
      }));
    const seen = new Set<string>();
    const results = await Promise.all(list.sort((a, b) => b.score - a.score).filter(item => {
      if (seen.has(item.url.href)) return false;
      seen.add(item.url.href);
      return true;
    }).slice(0, 4).map(async item => {
      try {
        const response = await read(item.url, 'text/html', signal);
        const parts = html(response.body, response.url, response.type, contents);
        const title = parts.find(part => /^emenda constitucional n[º°o.]/i.test(part));
        if (!title) throw new Error('Epígrafe da emenda não encontrada.');
        const num = number(title);
        const year = dateFrom(title)?.slice(0, 4);
        if (!num || !year) throw new Error('Identificação da emenda incompleta.');
        return { documents: [assemble({
          id: 'br:emc:' + year + ':' + num, orgao: 'Congresso Nacional', titulo: title,
          natureza: 'norma', numero: num, situacao: null, url: response.url.href, consultadoEm: date,
        }, parts)], limitations: [] };
      } catch (error) { return { documents: [], limitations: [failure(error)] }; }
    }));
    return aggregate(results);
  },
};

interface Candidate { title: string; description: string; url: URL }

const officialDocument = (url: URL) =>
  (url.hostname === 'www.gov.br' && /^\/(mds|inss)\/pt-br\//.test(url.pathname)) || domain('www.in.gov.br')(url);
const documentRoute = (url: URL) => officialDocument(url) && (url.hostname !== 'www.gov.br'
  || /^\/(mds|inss)\/pt-br\/(acesso-a-informacao\/legislacao|centrais-de-conteudo\/legislacao|acoes-e-programas\/beneficio-de-prestacao-continuada-bpc)(\/|$)/.test(url.pathname));

async function pdfText(body: Buffer, signal: AbortSignal) {
  if (!body.subarray(0, 5).equals(Buffer.from('%PDF-'))) throw new Error('Assinatura PDF inválida.');
  // Executável já presente na estação. Sem shell, arquivos temporários ou URLs no PDF.
  return new Promise<string>((resolve, reject) => {
    const child = execFile('pdftotext', ['-layout', '-', '-'], { encoding: 'utf8', signal, timeout: 2500, maxBuffer: 450_000 },
      (error, stdout) => error ? reject(new Error('PDF sem extração disponível.')) : resolve(stdout));
    child.stdin?.on('error', reject);
    child.stdin?.end(body);
  });
}

async function pdfParts(body: Buffer, signal: AbortSignal) {
  const output = await pdfText(body, signal);
  const value = output.split(/\f|\n\s*\n|\n(?=\s*["“]?\s*(?:Art\.\s*\d+|§\s*\d+))/i).map(cleanText).filter(Boolean);
  if (!value.length) throw new Error('PDF sem camada textual.');
  return value;
}

async function collectCandidates(candidates: Candidate[], query: Consulta, read: Read, issuer: string, date: string, signal: AbortSignal) {
  const chosen = [...new Map(candidates.map(candidate => [candidate.url.href, candidate])).values()]
    .map(candidate => ({ ...candidate, score: relevance(candidate.title + ' ' + candidate.description, query),
      year: dateFrom(candidate.title)?.slice(0, 4) ?? '' }))
    .filter(candidate => candidate.score > 0)
    .sort((a, b) => b.score - a.score || b.year.localeCompare(a.year)).slice(0, 8);
  const results = await Promise.all(chosen.map(async candidate => {
    try {
      let page = await read(candidate.url, 'text/html,application/pdf', signal, documentRoute);
      let parts = page.type.startsWith('application/pdf')
        ? await pdfParts(page.body, signal) : html(page.body, page.url, page.type, contents);
      if (!parts.some(part => /^Art\.\s*\d+/i.test(part)) && page.type.startsWith('text/html')) {
        const attachment = html(page.body, page.url, page.type, doc => {
          const elements = Array.from(doc.querySelectorAll('link[rel="canonical"], #content-core a[href]'));
          return elements.map(element => safeLink(element.getAttribute('href') ?? '', page.url, url =>
            url.hostname === page.url.hostname && documentRoute(url) && /\.pdf(?:\/@@download\/file)?$/i.test(url.pathname)))
            .find(url => url !== null);
        });
        if (attachment) {
          page = await read(attachment, 'application/pdf', signal, documentRoute);
          parts = await pdfParts(page.body, signal);
        }
      }
      const title = candidate.title;
      if (kind(title) === 'norma' && !parts.some(part => /(?:^|\s)(Art\.\s*\d+|entra em vigor)\b/i.test(part))) {
        throw new Error('Índice ou ficha sem texto do ato.');
      }
      const num = number(title);
      const year = dateFrom(title)?.slice(0, 4);
      const organ = /MDS\s*\/\s*INSS|MDS e INSS/i.test(title) ? 'MDS/INSS' : issuer;
      const document = assemble({
        id: num && year ? [organ, title.split(/\s+n[º°o.]\s*(?=\d)/i)[0].toLowerCase(), year, num].join(':') : page.url.href,
        orgao: organ, titulo: title, natureza: kind(title), numero: num, situacao: null, url: page.url.href, consultadoEm: date,
      }, parts);
      return { documents: [document], limitations: [] };
    } catch (error) { return { documents: [], limitations: [candidate.title + ' — ' + failure(error)] }; }
  }));
  return aggregate(results);
}

const mds: Source = {
  id: 'mds',
  async search(query, read, date, signal) {
    if (!query.terms.includes('benefício de prestação continuada')) return { documents: [], limitations: ['Índice temático disponível neste piloto para BPC/LOAS.'] };
    const feeds = await Promise.allSettled([MDS, MDS_INSTRUCTIONS].map(async url => {
      const index = await read(url, 'text/html', signal);
      return html(index.body, index.url, index.type, doc =>
        Array.from(doc.querySelectorAll('a.bpcn-doc-link[href], .tileHeadline a[href]')).flatMap(a => {
          const link = safeLink(a.getAttribute('href') ?? '', index.url, documentRoute);
          const title = text(a.querySelector('.bpcn-doc-title')) || text(a);
          const description = text(a.closest('.tileContent, .bpcn-doc') ?? a);
          return link && title ? [{ title, description: description + (url === MDS ? ' BPC' : ''), url: link }] : [];
        }));
    }));
    const candidates = feeds.flatMap(feed => feed.status === 'fulfilled' ? feed.value : []);
    const result = await collectCandidates(candidates, query, read, 'MDS', date, signal);
    if (!candidates.length) result.limitations.push('Índice de atos do BPC não reconhecido.');
    for (const feed of feeds) if (feed.status === 'rejected') result.limitations.push(failure(feed.reason));
    return result;
  },
};

const inss: Source = {
  id: 'inss',
  async search(query, read, date, signal) {
    const indexes = await Promise.all([query.year, query.year - 1].map(async year => {
      try {
        const index = await read(INSS + year, 'text/html', signal, url => url.origin === new URL(INSS).origin && url.pathname.startsWith(new URL(INSS).pathname));
        const candidates = html(index.body, index.url, index.type, doc =>
          Array.from(doc.querySelectorAll('.summary a[href]')).flatMap(a => {
            const url = safeLink(a.getAttribute('href') ?? '', index.url, link => link.href.startsWith(INSS + year + '/'));
            return url ? [{ title: text(a), description: text(a.closest('article, .list-item, li') ?? a.parentElement?.parentElement?.parentElement), url }] : [];
          }));
        if (!candidates.length) throw new Error('Índice anual não reconhecido.');
        return collectCandidates(candidates, query, read, 'INSS', date, signal);
      } catch (error) { return { documents: [], limitations: [year + ' — ' + failure(error)] }; }
    }));
    return aggregate(indexes);
  },
};

const mte: Source = {
  id: 'mte',
  async search(query, read, date, signal) {
    if (!query.terms.includes('assédio moral')) return { documents: [], limitations: [] };
    const resources = [
      ['https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/manuais-e-publicacoes/2025/cartilha-amarela-n.pdf', 'Cartilha Amarela — prevenção e combate ao assédio no trabalho', 'application/pdf'],
      ['https://www.gov.br/trabalho-e-emprego/pt-br/noticias-e-conteudo/2024/Maio/ministerio-do-trabalho-e-emprego-intensifica-combate-ao-assedio-no-trabalho', 'MTE intensifica combate ao assédio no trabalho', 'text/html'],
    ];
    return aggregate(await Promise.all(resources.map(async ([url, title, type]) => {
      try {
        const response = await read(url, type, signal, link => link.href.replace(/\/$/, '') === url);
        const pages = type === 'application/pdf' ? (await pdfText(response.body, signal)).split('\f') : [];
        const parts = pages.length ? pages.flatMap(page => page.split(/\n\s*\n/).map(cleanText).filter(Boolean))
          : html(response.body, response.url, response.type, contents);
        const document = assemble({ id: response.url.href, orgao: 'MTE', titulo: title,
          natureza: 'orientacao', numero: null, situacao: null, url: response.url.href, consultadoEm: date }, parts);
        if (pages.length) document.trechos = pages.flatMap((page, index) =>
          parseProvisions(page.split(/\n\s*\n/), 'Página PDF ' + (index + 1)));
        else document.publicadoEm = html(response.body, response.url, response.type, doc => dateFrom(text(doc.querySelector('.documentPublished'))));
        if (!document.trechos.length) throw new Error('Material sem texto recuperável.');
        return { documents: [document], limitations: [] };
      } catch (error) { return { documents: [], limitations: [failure(error)] }; }
    })));
  },
};

export const sources = [planalto, camara, senado, mds, inss, tnu, mte] satisfies Source[];
