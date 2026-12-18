import assert from 'node:assert/strict';
import { it } from 'node:test';
import { JSDOM } from 'jsdom';
import { research } from '../scripts/legal-research';
import { dateFrom, publicQuery, selectEvidence, type Documento } from '../scripts/legal-research/model';
import { CJF, parseProvisions, parseTnu, sources } from '../scripts/legal-research/sources';
import { approvedUrl, createTransport, MAX_BYTES, publicIpv4, type Reply, type Send } from '../scripts/legal-research/transport';

const now = new Date('2026-12-17T00:00:00Z');
const topic = 'Alterações do BPC/LOAS para crianças com autismo em 2026';
const reply = (body: string, type = 'text/html'): Reply => ({ status: 200, type, body: Buffer.from(body) });
const asJson = (body: unknown) => reply(JSON.stringify(body), 'application/json');

it('restringe o vocabulário transmitido e rejeita consultas sem assunto reconhecido', async () => {
  assert.throws(() => publicQuery('Maria de Teste, 123.456.789-00', now), /assunto jurídico/);
  const seen: URL[] = [];
  const read = createTransport(async url => {
    seen.push(url);
    if (url.hostname.includes('cjf')) return reply('<form id="search-temas"></form>');
    return asJson({ dados: [] });
  });
  await research(topic + ' — Maria de Teste, 123.456.789-00, cliente@exemplo.test e laudo secreto', {
    now, read, adapters: sources.filter(source => source.id === 'camara' || source.id === 'cjf-tnu'),
  });
  assert.ok(seen.length > 2);
  assert.ok(seen.some(url => url.searchParams.get('q') === 'autista'));
  assert.ok(seen.every(url => !/Maria|456|exemplo|secreto/i.test(decodeURIComponent(url.href))));
});

it('rejeita destinos locais, protocolos, portas e rotas externas e mantém DNS público', () => {
  for (const url of ['http://www.cjf.jus.br/cjf', 'https://127.0.0.1/', 'https://www.cjf.jus.br@exemplo.test/',
    'https://usuario@www.cjf.jus.br/cjf/', 'https://www.gov.br:5174/inss/pt-br/', 'https://www.gov.br/extra/inss/pt-br/']) {
    assert.throws(() => approvedUrl(url), /lista oficial/);
  }
  for (const ip of ['::1', '127.0.0.1', '10.0.0.1', '169.254.169.254', '192.168.1.2', '100.64.0.1']) {
    assert.equal(publicIpv4(ip), false);
  }
  assert.equal(publicIpv4('8.8.8.8'), true);
});

it('valida redirecionamentos, tipo, limite de resposta e prazo', async () => {
  const origin = 'https://www.gov.br/inss/pt-br/centrais-de-conteudo/legislacao';
  let count = 0;
  const redirect = (location: string): Send => async () => {
    count++;
    return { ...reply(''), status: 302, location };
  };
  await assert.rejects(createTransport(redirect('https://127.0.0.1/'))(origin, 'text/html', undefined, () => true), /lista oficial/);
  assert.equal(count, 1);
  await assert.rejects(createTransport(redirect(origin + '?secret=abc'))(origin, 'text/html', undefined, () => true), /não autorizado/);
  await assert.rejects(createTransport(async () => reply('erro', 'application/json'))(origin, 'text/html'), /Formato/);
  await assert.rejects(createTransport(async () => ({ ...reply(''), body: Buffer.alloc(MAX_BYTES + 1) }))(origin, 'text/html'), /limite/);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(createTransport(async () => assert.fail('Solicitação já cancelada'))(origin, 'text/html', controller.signal), /abort/i);
});

it('extrai tese, publicação e URL oficial e ignora o link de tema fora do CJF', () => {
  const card = (url: string) => `<article class="tema-card">
    <h3 class="tema-card__numero"><a href="${url}">Tema 42</a></h3>
    <span class="tema-card__situacao">Situação: Julgado</span>
    <div class="tema-card__bloco--tese-firmada"><div class="tema-card__texto">O BPC exige avaliação biopsicossocial.</div></div>
    <dl><dt>Acórdão publicado em</dt><dd>30/06/2026</dd></dl>
  </article>`;
  const dom = new JSDOM(card(CJF + '/tema-42') + card('https://exemplo.test/tema-42'));
  try {
    const [found, ...others] = parseTnu(dom.window.document, new URL(CJF), '2026-12-17');
    assert.equal(others.length, 0);
    assert.equal(found.natureza, 'precedente');
    assert.equal(found.publicadoEm, '2026-06-30');
    assert.equal(found.vigencia, null);
    assert.equal(found.situacao, 'Julgado');
    assert.equal(found.trechos[0].localizador, 'Tese firmada');
  } finally { dom.window.close(); }
});

it('descobre emenda pelo índice, separa assinatura de publicação e preserva o dispositivo', async () => {
  const seen: string[] = [];
  const read = createTransport(async url => {
    seen.push(url.pathname);
    if (url.pathname.endsWith('/lista')) return asJson({ ListaDocumento: { documentos: { documento: [{
      id: '907', numero: '99', normaNome: 'Emenda Constitucional nº 99 de 10/05/2026', ementa: 'Aperfeiçoa benefícios da seguridade social.',
    }] } } });
    if (url.pathname === '/dadosabertos/legislacao/907') return asJson({ DetalheDocumento: { documentos: { documento: [{
      publicacoes: { publicacao: [{ tipo: 'PUB', idBinario: '909', data: '12/05/2026' }] },
    }] } } });
    assert.equal(url.pathname, '/norma/907/publicacao/909');
    return reply('<p>Art. 1º Esta Emenda altera a Constituição Federal.</p><p>Art. 195. Novo dispositivo relativo a benefícios.</p><p>§ 20. A renda para o BPC observará critérios legais.</p><p>Art. 9º Esta Emenda entra em vigor na data de sua publicação.</p>', 'text/html; charset=utf-8');
  });
  const result = await research(topic, { read, now, adapters: sources.filter(source => source.id === 'senado') });
  const [found] = result.documents;
  assert.equal(seen.length, 3);
  assert.equal(found.publicadoEm, '2026-05-12');
  assert.equal(found.vigencia?.inicio, '2026-05-12');
  assert.equal(result.evidence.sources.F1.localizador, 'Art. 195, § 20');
  assert.equal(result.evidence.sources.F1.url, found.url);
  assert.equal(dateFrom('31/02/2026'), null);
  assert.equal(parseProvisions(['Art. 2º Conteúdo de exemplo com texto suficiente.'], 'Documento')[0].localizador, 'Art. 2º');
});

it('continua após uma falha, deduplica versões e mantém projetos fora do pacote de evidências', async () => {
  const document: Documento = {
    id: 'norma-sintetica', orgao: 'Congresso Nacional', titulo: 'Emenda sobre BPC', natureza: 'norma',
    numero: '99', publicadoEm: null, vigencia: null, situacao: null, consultadoEm: '2026-12-17',
    url: 'https://legis.senado.leg.br/norma/907/publicacao/909',
    trechos: [{ localizador: 'Art. 1º', texto: 'A análise do BPC para crianças com autismo considera os critérios de elegibilidade.' }],
  };
  const result = await research(topic, { now, adapters: [
    { id: 'fora', search: async () => { throw new Error('Fonte indisponível.'); } },
    { id: 'indice', search: async () => ({ documents: [document, { ...document, id: 'proposta', natureza: 'projeto' }], limitations: [] }) },
    { id: 'publicacao', search: async () => ({ documents: [{ ...document, publicadoEm: '2026-05-12' }], limitations: [] }) },
  ] });
  assert.deepEqual(result.sources[0].limitations, ['Fonte indisponível.']);
  assert.equal(result.documents.length, 2);
  assert.equal(result.documents.find(item => item.id === document.id)?.publicadoEm, '2026-05-12');
  assert.equal(result.evidence.context.length, 1);
  assert.equal(result.evidence.sources.F1.documento, document.id);
  assert.deepEqual(selectEvidence([document], publicQuery(topic, now), 10).context, []);
});
