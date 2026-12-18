import { lookup } from 'node:dns';
import { request } from 'node:https';
import { BlockList, isIPv4 } from 'node:net';

const paths: Record<string, RegExp> = {
  'www.planalto.gov.br': /^\/ccivil_03\//,
  'planalto.gov.br': /^\/ccivil_03\//,
  'www4.planalto.gov.br': /^\/legislacao\//,
  'legis.senado.leg.br': /^\/(?:dadosabertos\/legislacao(?:\/|$)|norma\/\d+(?:\/|$))/,
  'dadosabertos.camara.leg.br': /^\/api\/v2\/proposicoes(?:\/\d+)?\/?$/,
  'www.camara.leg.br': /^\/propostas-legislativas\/\d+$/,
  'www.gov.br': /^\/(?:mds|inss)\/pt-br\/|^\/trabalho-e-emprego\/pt-br\/(?:assuntos\/inspecao-do-trabalho\/manuais-e-publicacoes\/2025\/cartilha-amarela-n\.pdf$|noticias-e-conteudo\/2024\/Maio\/ministerio-do-trabalho-e-emprego-intensifica-combate-ao-assedio-no-trabalho\/?$)/,
  'www.cjf.jus.br': /^\/cjf\/corregedoria-da-justica-federal\/turma-nacional-de-uniformizacao\/temas-representativos(?:\/|$)/,
  'cjf.jus.br': /^\/cjf\/corregedoria-da-justica-federal\/turma-nacional-de-uniformizacao\/temas-representativos(?:\/|$)/,
  'www.in.gov.br': /^\/(?:en\/)?web\/dou\/-\//,
};

export function approvedUrl(value: string | URL): URL {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.port || url.username || url.password
    || /%2[fF]|%5[cC]|%00/.test(url.pathname) || !Object.hasOwn(paths, url.hostname) || !paths[url.hostname].test(url.pathname)) {
    throw new Error('Destino fora da lista oficial.');
  }
  url.hash = '';
  return url;
}

const reserved = new BlockList();
for (const [address, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24],
  ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) reserved.addSubnet(address, bits);

export const publicIpv4 = (address: string) => isIPv4(address) && !reserved.check(address);
export const MAX_BYTES = 2_000_000;
// A cartilha oficial excede 2 MB; a exceção é limitada a este ativo.
const maxBytesFor = (url: URL) => url.hostname === 'www.gov.br' &&
  url.pathname === '/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/manuais-e-publicacoes/2025/cartilha-amarela-n.pdf' ? 3_000_000 : MAX_BYTES;

export interface Reply {
  status: number;
  type: string;
  location?: string;
  body: Buffer;
}

export type Send = (url: URL, accept: string, signal: AbortSignal) => Promise<Reply>;

const get: Send = (url, accept, signal) => new Promise((resolve, reject) => {
  const req = request(url, {
    agent: false, family: 4, signal, headers: { Accept: accept, 'User-Agent': 'LodiEditorial-Pesquisa/1.0' },
    lookup(host, _options, callback) {
      lookup(host, { family: 4, all: true }, (error, addresses) => {
        if (error) return callback(error, '', 4);
        const address = addresses.find(item => publicIpv4(item.address));
        if (!address) return callback(Object.assign(new Error('DNS sem endereço público permitido.'), { code: 'EPERM' }), '', 4);
        callback(null, address.address, 4);
      });
    },
  }, response => {
    const meta = { status: response.statusCode ?? 0, type: response.headers['content-type'] ?? '', location: response.headers.location };
    if (meta.status !== 200) {
      response.destroy();
      resolve({ ...meta, body: Buffer.alloc(0) });
      return;
    }
    const chunks: Buffer[] = [];
    let bytes = 0;
    response.on('error', reject);
    response.on('data', (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > maxBytesFor(url)) req.destroy(new Error('Resposta acima do limite.'));
      else chunks.push(chunk);
    });
    response.on('end', () => resolve({ ...meta, body: Buffer.concat(chunks) }));
  });
  req.on('error', reject);
  req.end();
});

export function createTransport(send: Send = get, timeoutMs = 6000) {
  return async (input: string | URL, accept: string, signal?: AbortSignal, route?: (url: URL) => boolean) => {
    const timeout = AbortSignal.timeout(timeoutMs);
    const deadline = signal ? AbortSignal.any([signal, timeout]) : timeout;
    let url = approvedUrl(input);
    for (let hop = 0; hop <= 2; hop++) {
      deadline.throwIfAborted();
      if (route && !route(url)) throw new Error('Redirecionamento fora da rota da fonte.');
      const reply = await send(url, accept, deadline);
      if (reply.status >= 300 && reply.status < 400 && reply.location) {
        url = approvedUrl(new URL(reply.location, url));
        // Redirecionamentos aprovados não podem acrescentar parâmetros externos.
        if (url.search || !route) throw new Error('Redirecionamento não autorizado.');
        continue;
      }
      if (reply.status !== 200) throw new Error('HTTP ' + reply.status);
      if (reply.body.length > maxBytesFor(url)) throw new Error('Resposta acima do limite.');
      const type = reply.type.split(';')[0].trim().toLowerCase();
      if (!accept.split(',').includes(type)) throw new Error('Formato inesperado.');
      return { ...reply, url };
    }
    throw new Error('Limite de redirecionamentos.');
  };
}

export type Read = ReturnType<typeof createTransport>;
