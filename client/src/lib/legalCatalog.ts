import type { EditorialAssetReference, LegalAreaId } from './editorialTypes';

export interface OfficialSource {
  id: string;
  label: string;
  url: string;
  kind: 'government' | 'court' | 'regulator';
}

export interface LegalAreaCatalogEntry {
  id: LegalAreaId;
  label: string;
  banner: EditorialAssetReference;
  editorialImages: readonly EditorialAssetReference[];
  sourceIds: readonly string[];
  presentation: {
    accent: 'gold' | 'blue' | 'green' | 'terracotta' | 'violet';
    defaultSeoTitle: string;
    defaultSeoDescription: string;
  };
}

const banner = (src: string, alt: string): EditorialAssetReference => ({
  kind: 'local',
  src,
  alt,
  format: 'webp',
  width: 1200,
  height: 800,
  watermarked: true,
});

const editorialImage = (src: string, alt: string): EditorialAssetReference => ({
  kind: 'local',
  src,
  alt,
  format: 'webp',
  width: 1200,
  height: 800,
  watermarked: true,
});

export const OFFICIAL_SOURCE_CATALOG = {
  'banking-civil-code': {
    id: 'banking-civil-code',
    label: 'Código de Processo Civil — Planalto',
    url: 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13105.htm',
    kind: 'government',
  },
  'banking-stj': {
    id: 'banking-stj',
    label: 'Jurisprudência e informações institucionais — STJ',
    url: 'https://www.stj.jus.br/sites/portalp/Inicio',
    kind: 'court',
  },
  'banking-bcb': {
    id: 'banking-bcb',
    label: 'Cidadania financeira — Banco Central do Brasil',
    url: 'https://www.bcb.gov.br/cidadaniafinanceira',
    kind: 'regulator',
  },
  'banking-cnj': {
    id: 'banking-cnj',
    label: 'Sisbajud — Conselho Nacional de Justiça',
    url: 'https://www.cnj.jus.br/tecnologia-da-informacao-e-comunicacao/justica-4-0/sisbajud/',
    kind: 'government',
  },
  'labor-clt': {
    id: 'labor-clt',
    label: 'Consolidação das Leis do Trabalho — Planalto',
    url: 'https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452compilado.htm',
    kind: 'government',
  },
  'labor-tst': {
    id: 'labor-tst',
    label: 'Cartilha de prevenção ao assédio moral e sexual — TST',
    url: 'https://www.tst.jus.br/documents/10157/26144164/Campanha%2Bass%C3%A9dio%2Bmoral%2Be%2Bsexual%2B-%2Ba5%2B-%2B12092022.pdf',
    kind: 'court',
  },
  'labor-mte-rights': {
    id: 'labor-mte-rights',
    label: 'Direitos das trabalhadoras e dos trabalhadores — MTE',
    url: 'https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/trabalho-sustentavel/trabalhadores-e-trabalhadoras',
    kind: 'government',
  },
  'labor-mte-prevention': {
    id: 'labor-mte-prevention',
    label: 'Prevenção e combate à discriminação e ao assédio — MTE',
    url: 'https://www.gov.br/trabalho-e-emprego/pt-br/servicos/mte/prevencao-e-combate-a-discriminacao-e-assedio-no-trabalho',
    kind: 'government',
  },
  'family-civil-code': {
    id: 'family-civil-code',
    label: 'Código Civil — Planalto',
    url: 'https://www.planalto.gov.br/ccivil_03/leis/2002/l10406compilada.htm',
    kind: 'government',
  },
  'family-eca': {
    id: 'family-eca',
    label: 'Estatuto da Criança e do Adolescente — Planalto',
    url: 'https://www.planalto.gov.br/ccivil_03/leis/l8069.htm',
    kind: 'government',
  },
  'family-cnj': {
    id: 'family-cnj',
    label: 'Adoção e proteção de direitos — CNJ',
    url: 'https://www.cnj.jus.br/programas-e-acoes/infancia-e-juventude/',
    kind: 'government',
  },
  'family-stj': {
    id: 'family-stj',
    label: 'Jurisprudência e informações institucionais — STJ',
    url: 'https://www.stj.jus.br/sites/portalp/Inicio',
    kind: 'court',
  },
  'consumer-cdc': {
    id: 'consumer-cdc',
    label: 'Código de Defesa do Consumidor — Planalto',
    url: 'https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm',
    kind: 'government',
  },
  'consumer-stj': {
    id: 'consumer-stj',
    label: 'Jurisprudência e informações institucionais — STJ',
    url: 'https://www.stj.jus.br/sites/portalp/Inicio',
    kind: 'court',
  },
  'consumer-bcb': {
    id: 'consumer-bcb',
    label: 'Cidadania financeira — Banco Central do Brasil',
    url: 'https://www.bcb.gov.br/cidadaniafinanceira',
    kind: 'regulator',
  },
  'consumer-senacon': {
    id: 'consumer-senacon',
    label: 'Consumidor.gov.br — Senacon',
    url: 'https://www.gov.br/mj/pt-br/assuntos/seus-direitos/consumidor/consumidor.gov.br',
    kind: 'government',
  },
  'previdenciario-loas': {
    id: 'previdenciario-loas',
    label: 'Lei Orgânica da Assistência Social — Planalto',
    url: 'https://www.planalto.gov.br/ccivil_03/leis/l8742.htm',
    kind: 'government',
  },
  'previdenciario-pcd': {
    id: 'previdenciario-pcd',
    label: 'Estatuto da Pessoa com Deficiência — Planalto',
    url: 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13146.htm',
    kind: 'government',
  },
  'previdenciario-inss': {
    id: 'previdenciario-inss',
    label: 'BPC para pessoa com deficiência — INSS',
    url: 'https://www.gov.br/inss/pt-br/direitos-e-deveres/beneficios-assistenciais/beneficio-assistencial-a-pessoa-com-deficiencia-bpc',
    kind: 'government',
  },
  'previdenciario-mds': {
    id: 'previdenciario-mds',
    label: 'Benefício de Prestação Continuada — MDS',
    url: 'https://www.gov.br/mds/pt-br/acoes-e-programas/beneficio-de-prestacao-continuada-bpc',
    kind: 'government',
  },
  'digital-lgpd': {
    id: 'digital-lgpd',
    label: 'Lei Geral de Proteção de Dados Pessoais — Planalto',
    url: 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm',
    kind: 'government',
  },
  'digital-marco-civil': {
    id: 'digital-marco-civil',
    label: 'Marco Civil da Internet — Planalto',
    url: 'https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm',
    kind: 'government',
  },
  'digital-eca': {
    id: 'digital-eca',
    label: 'Estatuto da Criança e do Adolescente — Planalto',
    url: 'https://www.planalto.gov.br/ccivil_03/leis/l8069.htm',
    kind: 'government',
  },
  'digital-cyberbullying': {
    id: 'digital-cyberbullying',
    label: 'Lei nº 14.811/2024 — Bullying e cyberbullying — Planalto',
    url: 'https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2024/lei/l14811.htm',
    kind: 'government',
  },
  'digital-eca-digital': {
    id: 'digital-eca-digital',
    label: 'Estatuto Digital da Criança e do Adolescente — Lei nº 15.211/2025 — Planalto',
    url: 'https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15211.htm',
    kind: 'government',
  },
  'digital-eca-digital-decree': {
    id: 'digital-eca-digital-decree',
    label: 'Decreto nº 12.880/2026 — Planalto',
    url: 'https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d12880.htm',
    kind: 'government',
  },
  'digital-anpd-guidance': {
    id: 'digital-anpd-guidance',
    label: 'Orientações sobre o ECA Digital — ANPD',
    url: 'https://www.gov.br/anpd/pt-br/assuntos/eca-digital',
    kind: 'regulator',
  },
} as const satisfies Record<string, OfficialSource>;

export const LEGAL_AREA_CATALOG = {
  banking: {
    id: 'banking',
    label: 'Direito Bancário',
    banner: banner('/images/banners/direito-bancario.webp', 'Banner institucional de Direito Bancário'),
    editorialImages: [
      editorialImage('/images/legal/topics/bancario/bloqueio-valores.webp', 'Documentos e valores organizados para análise de uma conta bancária'),
      editorialImage('/images/legal/topics/bancario/origem-recursos-bloqueados.webp', 'Registros financeiros organizados para investigar a origem de valores'),
      editorialImage('/images/legal/topics/bancario/analise-extratos-decisoes.webp', 'Extratos e documentos bancários dispostos para análise cuidadosa'),
    ],
    sourceIds: ['banking-civil-code', 'banking-stj', 'banking-bcb', 'banking-cnj'],
    presentation: {
      accent: 'gold',
      defaultSeoTitle: 'Direito Bancário | Lodi Advocacia',
      defaultSeoDescription: 'Informações jurídicas sobre relações bancárias e análise individual de documentos.',
    },
  },
  labor: {
    id: 'labor',
    label: 'Direito do Trabalho',
    banner: banner('/images/banners/direito-trabalhista.webp', 'Banner institucional de Direito do Trabalho'),
    editorialImages: [
      editorialImage('/images/legal/topics/trabalhista/assedio-identificacao.webp', 'Ambiente profissional organizado para análise de uma situação de trabalho'),
      editorialImage('/images/legal/topics/trabalhista/assedio-condutas.webp', 'Documentos e anotações sobre condutas no ambiente profissional'),
      editorialImage('/images/legal/topics/trabalhista/assedio-provas.webp', 'Registros e documentos reunidos para produção de prova trabalhista'),
    ],
    sourceIds: ['labor-clt', 'labor-tst', 'labor-mte-rights', 'labor-mte-prevention'],
    presentation: {
      accent: 'blue',
      defaultSeoTitle: 'Direito do Trabalho | Lodi Advocacia',
      defaultSeoDescription: 'Informações jurídicas sobre relações de trabalho e análise do caso concreto.',
    },
  },
  family: {
    id: 'family',
    label: 'Direito de Família',
    banner: banner('/images/banners/direito-familia.webp', 'Banner institucional de Direito de Família'),
    editorialImages: [
      editorialImage('/images/legal/familia-analise-caso.webp', 'Documentos familiares organizados para análise individualizada'),
      editorialImage('/images/legal/familia-producao-prova.webp', 'Documentos e registros reunidos para uma análise de família'),
      editorialImage('/images/legal/familia-atuacao.webp', 'Reunião profissional para avaliação cuidadosa de uma questão familiar'),
    ],
    sourceIds: ['family-civil-code', 'family-eca', 'family-cnj', 'family-stj'],
    presentation: {
      accent: 'terracotta',
      defaultSeoTitle: 'Direito de Família | Lodi Advocacia',
      defaultSeoDescription: 'Informações jurídicas sobre relações familiares e análise individualizada.',
    },
  },
  consumer: {
    id: 'consumer',
    label: 'Direito do Consumidor',
    banner: banner('/images/banners/direito-consumidor.webp', 'Banner institucional de Direito do Consumidor'),
    editorialImages: [
      editorialImage('/images/legal/topics/consumidor/financiamento-contrato.webp', 'Contrato de financiamento organizado para análise de uma relação de consumo'),
      editorialImage('/images/legal/topics/consumidor/financiamento-encargos.webp', 'Documentos financeiros e calculadora para análise de encargos'),
      editorialImage('/images/legal/topics/consumidor/financiamento-documentos.webp', 'Documentos contratuais e comprovantes financeiros organizados'),
    ],
    sourceIds: ['consumer-cdc', 'consumer-stj', 'consumer-bcb', 'consumer-senacon'],
    presentation: {
      accent: 'green',
      defaultSeoTitle: 'Direito do Consumidor | Lodi Advocacia',
      defaultSeoDescription: 'Informações jurídicas sobre relações de consumo e análise documental.',
    },
  },
  previdenciario: {
    id: 'previdenciario',
    label: 'Direito Previdenciário',
    banner: banner('/images/banners/direito-previdenciario.webp', 'Banner institucional de Direito Previdenciário'),
    editorialImages: [
      editorialImage('/images/legal/topics/previdenciario/bpc-avaliacao.webp', 'Documentos médicos e administrativos organizados para análise assistencial'),
      editorialImage('/images/legal/topics/previdenciario/bpc-documentos.webp', 'Pastas com documentos médicos e socioeconômicos para análise individual'),
      editorialImage('/images/legal/topics/previdenciario/bpc-compreensao.webp', 'Pessoa analisando informações sobre benefício assistencial'),
    ],
    sourceIds: ['previdenciario-loas', 'previdenciario-pcd', 'previdenciario-inss', 'previdenciario-mds'],
    presentation: {
      accent: 'violet',
      defaultSeoTitle: 'Direito Previdenciário | Lodi Advocacia',
      defaultSeoDescription: 'Informações jurídicas sobre benefícios assistenciais e análise individualizada.',
    },
  },
  digital: {
    id: 'digital',
    label: 'Direito Digital e Cibernético',
    banner: banner('/images/banners/direito-digital-cibernetico.webp', 'Banner institucional de Direito Digital e Cibernético com balança da Justiça, cadeado e escudo digital em preto e dourado'),
    editorialImages: [
      editorialImage('/images/legal/analise-documentos.webp', 'Pessoas analisando documentos em uma reunião profissional'),
      editorialImage('/images/legal/producao-prova.webp', 'Documentos e anotações organizados para análise de uma situação digital'),
      editorialImage('/images/legal/atuacao-equipe.webp', 'Profissionais conversando sobre documentos em atendimento'),
    ],
    sourceIds: ['digital-lgpd', 'digital-marco-civil', 'digital-eca', 'digital-cyberbullying', 'digital-eca-digital', 'digital-eca-digital-decree', 'digital-anpd-guidance'],
    presentation: {
      accent: 'gold',
      defaultSeoTitle: 'Direito Digital e Cibernético | Lodi Advocacia',
      defaultSeoDescription: 'Informações jurídicas sobre fraudes eletrônicas, privacidade, proteção de dados e segurança de crianças e adolescentes na internet.',
    },
  },
} as const satisfies Record<LegalAreaId, LegalAreaCatalogEntry>;

export const getLegalAreaCatalogEntry = (id: LegalAreaId): LegalAreaCatalogEntry => LEGAL_AREA_CATALOG[id];

export const getOfficialSourcesForArea = (id: LegalAreaId): OfficialSource[] =>
  LEGAL_AREA_CATALOG[id].sourceIds.map((sourceId) => OFFICIAL_SOURCE_CATALOG[sourceId]);
