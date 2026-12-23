export interface LegalPageSection {
  heading: string;
  eyebrow?: string;
  paragraphs: string[];
  bullets?: string[];
  image?: {
    src: string;
    alt: string;
  };
}

export interface LegalPageFaq {
  question: string;
  answer: string;
}

export interface LegalPageSource {
  label: string;
  url: string;
  kind?: 'government' | 'court' | 'document';
  icon?: string;
}

export interface LegalPageResearchReference {
  id: string;
  /** Identidade do documento, sem expor os localizadores de seus trechos. */
  documentId?: string;
  label: string;
  url: string;
  kind: 'government' | 'court' | 'document';
  metadata: string;
  /** Todos os trechos selecionados pertencentes ao mesmo documento. */
  snippets: Array<{
    id: string;
    locator: string;
    excerpt: string;
  }>;
  /** Mantidos para compatibilidade com consumidores anteriores do modelo. */
  excerpt: string;
  locator: string;
}

export interface LegalPageNavigationLink {
  label: string;
  href: string;
}

export interface LegalPageModel {
  slug: string;
  kind: 'service' | 'topic';
  parentService?: string;
  title: string;
  heroTitleLines?: string[];
  dynamicTitle?: boolean;
  heroTitleNeedsShortTitle?: boolean;
  eyebrow: string;
  summary: string;
  image: {
    src: string;
    alt: string;
    caption: string;
  };
  sections: LegalPageSection[];
  faq: LegalPageFaq[];
  relatedArticleCategory?: string;
  relatedArticleIds?: string[];
  excludedRelatedArticleIds?: string[];
  sources: LegalPageSource[];
  researchReferences?: LegalPageResearchReference[];
  navigation?: {
    home: LegalPageNavigationLink;
    parent: LegalPageNavigationLink;
  };
  sectionAction?: {
    label: string;
    href: string;
  };
  featuredPublication?: {
    title: string;
    description: string;
    href: string;
    cover?: { src: string; alt: string };
  };
  seo: {
    title: string;
    description: string;
    canonicalPath: string;
    robots?: string;
    ogType?: 'website' | 'article';
    socialImage?: string;
    socialImageAlt?: string;
  };
}

/**
 * Local editorial routing for historical documents whose legacy Firestore
 * category does not yet express the public page where they belong.
 * Firestore records remain untouched.
 */
export const historicalArticleEditorialMap = {
  bankingIllegalBlock: 'vtkob30AbR7ZSAO8wqBm',
  bpcAutisticBenefit: 'NJhnkTifh4PVWxuMzEhT',
} as const;

/**
 * Página piloto da S6-C1. A imagem é um ativo institucional local autorizado
 * pelo proprietário para a página piloto da S6-C2.
 */
export const laborPage: LegalPageModel = {
  slug: 'servicos/trabalhista',
  kind: 'service',
  title: 'Direito do Trabalho',
  eyebrow: 'Atuação trabalhista',
  summary:
    'Informação jurídica clara sobre relações de trabalho, direitos e documentos que podem ajudar na análise de cada situação concreta.',
  image: {
    src: '/images/banners/direito-trabalhista.webp',
    alt: 'Banner oficial de Direito do Trabalho com a representação da Justiça e a Carteira de Trabalho Digital',
    caption: 'Banner institucional oficial de Direito do Trabalho, fornecido e aprovado pelo proprietário.',
  },
  sections: [
    {
      eyebrow: 'Análise Profissional do Caso Concreto',
      heading: 'Atuação trabalhista com análise do caso concreto',
      image: {
        src: '/images/legal/analise-documentos.webp',
        alt: 'Profissionais analisando juntos um documento em uma mesa de trabalho',
      },
      paragraphs: [
        'As relações de trabalho envolvem contrato, rotina, documentos, normas coletivas e circunstâncias que podem mudar a análise jurídica. A orientação inicial deve considerar o conjunto dos fatos, sem concluir pela existência de um direito antes da avaliação individual.',
        'A Lodi Advocacia apresenta informações gerais sobre temas trabalhistas e os possíveis próximos passos para organizar documentos e esclarecer uma situação. O atendimento não substitui a análise profissional do caso concreto.',
      ],
    },
    {
      eyebrow: 'Atuação Especializada',
      heading: 'Principais áreas de atuação',
      image: {
        src: '/images/legal/atuacao-equipe.webp',
        alt: 'Profissionais em uma reunião de trabalho analisando documentos',
      },
      paragraphs: [
        'A página reúne temas recorrentes das relações de trabalho, sempre com linguagem informativa e sem promessa de resultado:',
      ],
      bullets: [
        'Assédio moral e situações de constrangimento no ambiente de trabalho;',
        'Verbas rescisórias e modalidades de encerramento do contrato;',
        'Jornada de trabalho, controle de horários e horas extras;',
        'Reconhecimento de vínculo empregatício e análise dos elementos da relação de trabalho;',
        'Outros direitos decorrentes do contrato, da legislação e das normas coletivas aplicáveis.',
      ],
    },
    {
      eyebrow: 'Importância da Produção de Prova Antecipada',
      heading: 'Informações que podem ajudar na análise',
      image: {
        src: '/images/legal/producao-prova.webp',
        alt: 'Documentos organizados em uma mesa para análise cuidadosa de uma situação profissional',
      },
      paragraphs: [
        'Conforme a situação, contratos, registros de jornada, recibos, comunicações, documentos de rescisão e outros elementos da rotina profissional podem ajudar a reconstruir os fatos. A utilidade de cada documento depende do contexto e da forma como foi produzido.',
        'Antes de compartilhar informações sensíveis, utilize os canais de contato do escritório e evite publicar dados pessoais ou documentos em espaços abertos.',
      ],
    },
  ],
  faq: [
    {
      question: 'Toda cobrança ou conflito no trabalho configura assédio moral?',
      answer:
        'Não necessariamente. A caracterização depende do contexto, da forma, da repetição ou da gravidade das condutas e dos demais elementos do caso. Humilhações, constrangimentos e exposições indevidas devem ser analisados com cuidado, sem conclusão automática.',
    },
    {
      question: 'Quais documentos podem ser úteis em uma análise trabalhista?',
      answer:
        'Contratos, holerites, registros de ponto, mensagens, comunicações internas, documentos de rescisão e informações sobre testemunhas podem ajudar, conforme o caso. A reunião de documentos não garante um resultado e deve respeitar a privacidade de terceiros.',
    },
    {
      question: 'Horas extras são devidas em toda situação de trabalho além do horário?',
      answer:
        'A resposta depende do regime de jornada, do controle de horários, de acordos ou convenções coletivas e de outras circunstâncias previstas na legislação. A existência e o cálculo de eventual direito exigem análise individual.',
    },
    {
      question: 'O reconhecimento de vínculo depende apenas do nome dado ao contrato?',
      answer:
        'A análise considera a realidade da prestação de serviços e os elementos documentais e fáticos da relação. O nome utilizado pelas partes é apenas um dos elementos que podem ser avaliados.',
    },
  ],
  relatedArticleCategory: 'Direito do Trabalho',
  sources: [
    {
      label: 'Consolidação das Leis do Trabalho — Planalto',
      url: 'https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452compilado.htm',
      kind: 'government',
      icon: '/images/legal/sources/planalto-leis.webp',
    },
    {
      label: 'Cartilha de Prevenção ao Assédio Moral e Sexual — TST',
      url: 'https://www.tst.jus.br/documents/10157/26144164/Campanha%2Bass%C3%A9dio%2Bmoral%2Be%2Bsexual%2B-%2Ba5%2B-%2B12092022.pdf',
      kind: 'court',
      icon: '/images/legal/sources/tst-assedio.webp',
    },
    {
      label: 'Direitos das trabalhadoras e dos trabalhadores — MTE',
      url: 'https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/trabalho-sustentavel/trabalhadores-e-trabalhadoras',
      kind: 'government',
      icon: '/images/legal/sources/mte-direitos.webp',
    },
    {
      label: 'Prevenção e combate à discriminação e ao assédio — MTE',
      url: 'https://www.gov.br/trabalho-e-emprego/pt-br/servicos/mte/prevencao-e-combate-a-discriminacao-e-assedio-no-trabalho',
      kind: 'government',
      icon: '/images/legal/sources/mte-prevencao.webp',
    },
  ],
  seo: {
    title: 'Direito do Trabalho em Pirassununga | Lodi Advocacia',
    description:
      'Informações jurídicas sobre relações de trabalho, assédio moral, verbas rescisórias, jornada e vínculo empregatício, com atendimento em Pirassununga e online.',
    canonicalPath: '/servicos/trabalhista',
  },
};

export const bankingPage: LegalPageModel = {
  slug: 'servicos/bancario',
  kind: 'service',
  title: 'Direito Bancário',
  eyebrow: 'Atuação bancária',
  summary:
    'Informação jurídica clara sobre bloqueios, contratos bancários, financiamentos, fraudes e cobranças, sempre com análise individual da situação.',
  image: {
    src: '/images/banners/direito-bancario.webp',
    alt: 'Banner oficial de Direito Bancário com composição institucional em preto e dourado',
    caption: 'Banner institucional oficial de Direito Bancário, fornecido e aprovado pelo proprietário.',
  },
  sections: [
    {
      eyebrow: 'Análise Profissional do Caso Concreto',
      heading: 'Relações bancárias exigem leitura do caso concreto',
      image: {
        src: '/images/legal/bancario-analise-caso.webp',
        alt: 'Documentos financeiros, calculadora e telefone organizados para análise de uma relação bancária',
      },
      paragraphs: [
        'Contratos bancários, extratos, notificações e movimentações financeiras podem formar um conjunto complexo. A compreensão da situação depende da origem da obrigação, do histórico da relação e dos documentos disponíveis.',
        'As informações desta página são gerais e não permitem concluir, sem avaliação individual, pela existência de abusividade, irregularidade ou direito à restituição.',
      ],
    },
    {
      eyebrow: 'Atuação Especializada',
      heading: 'Bloqueios, contratos e fraudes bancárias',
      image: {
        src: '/images/legal/bancario-atuacao.webp',
        alt: 'Pessoa analisando documentos bancários e contrato com calculadora sobre uma mesa',
      },
      paragraphs: [
        'A análise pode envolver diferentes situações da vida financeira, com atenção aos documentos, aos prazos e às circunstâncias concretas:',
      ],
      bullets: [
        'Bloqueios judiciais e penhoras de valores em contas bancárias;',
        'Impenhorabilidade de valores protegidos conforme a origem e a situação analisada;',
        'Revisão de contratos bancários, empréstimos e financiamentos;',
        'Fraudes bancárias, golpes e transações realizadas por Pix;',
        'Cobranças indevidas, tarifas e lançamentos não reconhecidos;',
        'Organização de documentos para negociação ou avaliação de medidas cabíveis.',
      ],
    },
    {
      eyebrow: 'Importância da Produção de Prova Antecipada',
      heading: 'Documentos que podem ajudar na análise',
      image: {
        src: '/images/legal/bancario-producao-prova.webp',
        alt: 'Telefone, registros financeiros, envelope e dispositivo de armazenamento organizados como documentação de uma questão bancária',
      },
      paragraphs: [
        'Contratos, extratos completos, comprovantes, mensagens, protocolos de atendimento e registros de transações podem ajudar a reconstruir a sequência dos fatos. A utilidade de cada documento depende do contexto e da forma como foi obtido.',
        'Em situações de fraude ou golpe, preserve os comprovantes e comunique rapidamente a instituição financeira pelos canais oficiais. Evite compartilhar dados bancários e documentos pessoais em espaços abertos.',
      ],
    },
  ],
  faq: [
    {
      question: 'Toda penhora ou bloqueio em conta bancária é indevido?',
      answer:
        'Não. A regularidade depende do processo, da ordem judicial, da origem dos valores, dos limites da medida e de outras circunstâncias. A análise exige acesso aos documentos e ao histórico do caso.',
    },
    {
      question: 'Quais valores podem ter proteção contra penhora?',
      answer:
        'A proteção depende da origem do valor, da natureza da obrigação e das circunstâncias previstas na legislação e interpretadas pelos tribunais. Não é possível concluir apenas pelo saldo ou pelo nome da conta.',
    },
    {
      question: 'Um contrato bancário pode ser revisado?',
      answer:
        'A possibilidade depende do contrato, da forma de contratação, dos encargos, dos pagamentos realizados e de outros elementos. A simples insatisfação com o valor da parcela não comprova, por si só, uma irregularidade.',
    },
    {
      question: 'O que fazer depois de um golpe envolvendo Pix?',
      answer:
        'Entre em contato imediatamente com a instituição financeira, utilize o canal de contestação disponível, preserve os comprovantes e avalie o registro da ocorrência. O mecanismo de devolução depende da análise da fraude e não garante recuperação dos valores.',
    },
  ],
  relatedArticleCategory: 'Direito Bancário',
  relatedArticleIds: [historicalArticleEditorialMap.bankingIllegalBlock],
  sources: [
    {
      label: 'Código de Processo Civil — Planalto',
      url: 'https://planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13105compilada.htm',
      kind: 'government',
    },
    {
      label: 'Segurança no Pix — Banco Central',
      url: 'https://www.bcb.gov.br/estabilidadefinanceira/pix-seguranca',
      kind: 'government',
    },
    {
      label: 'Contrato bancário — precedentes do STJ',
      url: 'https://processo.stj.jus.br/SCON/recrep/toc.jsp?materia=%27BANCARIO%27.MAT.',
      kind: 'court',
    },
    {
      label: 'Código de Defesa do Consumidor — Planalto',
      url: 'https://planalto.gov.br/ccivil_03/leis/l8078compilado.htm',
      kind: 'government',
    },
  ],
  seo: {
    title: 'Direito Bancário em Pirassununga | Lodi Advocacia',
    description:
      'Informações jurídicas sobre bloqueios, penhoras, contratos bancários, financiamentos, fraudes, Pix e cobranças indevidas, com atendimento em Pirassununga e online.',
    canonicalPath: '/servicos/bancario',
  },
};

export const bankingAccountBlockPage: LegalPageModel = {
  slug: 'servicos/bancario/bloqueio-de-contas',
  kind: 'topic',
  parentService: '/servicos/bancario',
  title: 'Bloqueio e Penhora de Contas Bancárias',
  heroTitleLines: ['Bloqueio e Penhora', 'de Contas Bancárias'],
  eyebrow: 'Tema de Direito Bancário',
  summary:
    'Informações gerais sobre bloqueios judiciais, penhora de valores, possíveis hipóteses de impenhorabilidade e documentos relevantes para uma análise individual.',
  image: {
    src: '/images/banners/direito-bancario.webp',
    alt: 'Banner oficial de Direito Bancário com a representação da Justiça, recursos financeiros e área central escura para o título',
    caption: 'Banner institucional oficial de Direito Bancário, fornecido e aprovado pelo proprietário.',
  },
  navigation: {
    home: { label: 'Início', href: '/' },
    parent: { label: 'Direito Bancário', href: '/servicos/bancario' },
  },
  sectionAction: {
    label: 'Entre em contato com o escritório',
    href: '#atendimento',
  },
  sections: [
    {
      eyebrow: 'Entenda a medida judicial',
      heading: 'O que significa o bloqueio de valores?',
      image: {
        src: '/images/legal/topics/bancario/bloqueio-valores.webp',
        alt: 'Documentos financeiros, calculadora e telefone organizados para análise de uma relação bancária',
      },
      paragraphs: [
        'O bloqueio judicial de valores é uma medida determinada no contexto de um processo para tornar indisponíveis ativos financeiros até o limite indicado na ordem. O Sistema de Busca de Ativos do Poder Judiciário (Sisbajud) permite a comunicação eletrônica entre o Judiciário e as instituições financeiras para o cumprimento dessas ordens.',
        'A existência de um bloqueio não permite concluir, sozinha, que a medida seja irregular ou que os valores devam ser liberados. É necessário compreender o processo, a origem da dívida, o valor alcançado e os documentos disponíveis.',
      ],
    },
    {
      eyebrow: 'Hipóteses que justificam análise jurídica',
      heading: 'Quando os documentos merecem atenção?',
      image: {
        src: '/images/legal/topics/bancario/analise-extratos-decisoes.webp',
        alt: 'Pessoa analisando documentos bancários e contrato com calculadora sobre uma mesa',
      },
      paragraphs: [
        'A análise profissional pode ser pertinente quando o bloqueio aparenta superar o valor executado, alcança recursos de origem protegida ou envolve pessoa que não é responsável pela obrigação. Também é importante conferir a ordem judicial, a intimação e os prazos do processo.',
        'A avaliação depende dos fatos e não substitui a consulta ao processo. Entre os elementos que podem ser examinados estão:',
      ],
      bullets: [
        'valor e origem dos recursos atingidos pela ordem;',
        'eventual excesso de bloqueio ou repetição da constrição;',
        'comprovantes de salário, aposentadoria, pensão ou benefício;',
        'titularidade da conta e participação de terceiros;',
        'decisões, intimações, protocolos e prazos processuais aplicáveis.',
      ],
    },
    {
      eyebrow: 'Proteção de verbas e produção de prova',
      heading: 'Valores impenhoráveis exigem comprovação no caso concreto',
      image: {
        src: '/images/legal/topics/bancario/origem-recursos-bloqueados.webp',
        alt: 'Telefone, registros financeiros, envelope e dispositivo de armazenamento organizados como documentação de uma questão bancária',
      },
      paragraphs: [
        'O Código de Processo Civil prevê hipóteses de impenhorabilidade, mas a aplicação depende da natureza do valor, da obrigação discutida e das circunstâncias do processo. A proteção legal não deve ser presumida apenas pelo nome da conta ou pelo saldo exibido no aplicativo.',
        'Extratos completos, comprovantes de crédito, holerites, benefícios, despesas essenciais, documentos do processo e comunicações bancárias podem ajudar a demonstrar a origem e a finalidade dos valores. Preserve os arquivos originais e evite compartilhar dados pessoais em espaços abertos.',
      ],
      bullets: [
        'o art. 833 do CPC reúne hipóteses legais de bens e valores não sujeitos à execução, observadas as exceções previstas na própria lei;',
        'o art. 854 do CPC disciplina o bloqueio de dinheiro e prevê a possibilidade de alegar impenhorabilidade ou excesso;',
        'a análise de valores em conta-corrente, poupança ou aplicações depende da prova e da orientação jurisprudencial aplicável ao caso.',
      ],
    },
  ],
  faq: [
    {
      question: 'Todo bloqueio de conta bancária é ilegal?',
      answer:
        'Não. O bloqueio pode decorrer de uma ordem judicial válida. A regularidade depende do processo, do valor executado, da origem dos recursos, da titularidade da conta e do cumprimento das regras aplicáveis.',
    },
    {
      question: 'O que fazer ao identificar um bloqueio?',
      answer:
        'Verifique a origem da ordem, reúna o extrato e os documentos que indiquem a natureza dos valores, confira as intimações e procure orientação profissional com brevidade. Não compartilhe senhas ou códigos bancários.',
    },
    {
      question: 'Salário, aposentadoria ou pensão nunca podem ser penhorados?',
      answer:
        'A legislação prevê proteções para determinadas verbas, mas existem exceções e a aplicação depende das circunstâncias. É necessário demonstrar a origem dos valores e examinar a obrigação e o processo concreto.',
    },
    {
      question: 'Até 40 salários mínimos estão sempre protegidos?',
      answer:
        'Não é possível afirmar isso de forma automática para toda conta ou situação. A proteção prevista no art. 833, X, do CPC e sua interpretação pelos tribunais dependem do tipo de depósito, da demonstração da reserva e dos demais elementos do processo.',
    },
  ],
  relatedArticleCategory: 'Direito Bancário',
  relatedArticleIds: [historicalArticleEditorialMap.bankingIllegalBlock],
  sources: [
    {
      label: 'Código de Processo Civil — Planalto (arts. 833 e 854)',
      url: 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13105.htm',
      kind: 'government',
    },
    {
      label: 'Sisbajud — Conselho Nacional de Justiça',
      url: 'https://www.cnj.jus.br/sistemas/Sisbajud/',
      kind: 'court',
    },
    {
      label: 'Jurisprudência sobre impenhorabilidade — STJ',
      url: 'https://scon.stj.jus.br/jurisprudencia/externo/informativo/?acao=pesquisar&aplicacao=informativo&livre=%40CNOT%3D%27019155%27',
      kind: 'court',
    },
    {
      label: 'Código de Defesa do Consumidor — Planalto',
      url: 'https://planalto.gov.br/ccivil_03/leis/l8078compilado.htm',
      kind: 'government',
    },
  ],
  seo: {
    title: 'Bloqueio e Penhora de Contas Bancárias | Lodi Advocacia',
    description:
      'Informações gerais sobre bloqueio judicial, penhora de valores, impenhorabilidade e documentos para análise de contas bancárias em Pirassununga e online.',
    canonicalPath: '/servicos/bancario/bloqueio-de-contas',
  },
};

export const workplaceHarassmentPage: LegalPageModel = {
  slug: 'servicos/trabalhista/assedio-moral',
  kind: 'topic',
  parentService: '/servicos/trabalhista',
  title: 'Assédio Moral no Trabalho',
  heroTitleLines: ['Assédio Moral', 'no Trabalho'],
  eyebrow: 'Tema de Direito do Trabalho',
  summary:
    'Informações gerais para reconhecer possíveis condutas abusivas, organizar documentos e compreender por que cada situação precisa ser analisada em seu contexto.',
  image: {
    src: '/images/banners/direito-trabalhista.webp',
    alt: 'Banner oficial de Direito do Trabalho com composição institucional em preto e dourado',
    caption: 'Banner institucional oficial de Direito do Trabalho, fornecido e aprovado pelo proprietário.',
  },
  navigation: {
    home: { label: 'Início', href: '/' },
    parent: { label: 'Direito do Trabalho', href: '/servicos/trabalhista' },
  },
  sectionAction: {
    label: 'Entre em contato com o escritório',
    href: '#atendimento',
  },
  sections: [
    {
      eyebrow: 'Reconhecimento da situação',
      heading: 'Como identificar possíveis sinais de assédio moral?',
      image: {
        src: '/images/legal/topics/trabalhista/assedio-identificacao.webp',
        alt: 'Anotações e calendário organizados em uma mesa de escritório para registrar uma situação de trabalho',
      },
      paragraphs: [
        'Assédio moral pode envolver palavras, gestos, comportamentos ou atitudes abusivas que atingem a dignidade, a integridade ou as condições de trabalho de uma pessoa. Em geral, a análise considera a repetição e a duração das condutas, mas um episódio isolado de gravidade relevante também pode gerar outras consequências jurídicas.',
        'Nem toda cobrança, crítica ou discordância no trabalho configura assédio moral. A forma como a conduta ocorreu, o contexto, a frequência e seus efeitos precisam ser examinados em conjunto, sem conclusão automática a partir de um único fato.',
      ],
    },
    {
      eyebrow: 'Condutas abusivas e caso concreto',
      heading: 'A análise considera a forma, a frequência e o contexto',
      image: {
        src: '/images/legal/topics/trabalhista/assedio-condutas.webp',
        alt: 'Mesa de reunião com documentos e lupa em primeiro plano, representando a análise cuidadosa de uma situação profissional',
      },
      paragraphs: [
        'Entre os exemplos que podem merecer atenção estão humilhações reiteradas, isolamento, exposição vexatória, retenção de informações importantes, exigências impossíveis ou desproporcionais e críticas usadas como forma de constrangimento. O significado de cada conduta depende da realidade da relação de trabalho.',
        'Na avaliação profissional, podem ser considerados a identificação de quem praticou os atos, a posição hierárquica, a repetição, o canal utilizado, as testemunhas, os registros internos e as providências tomadas pela empresa. O objetivo é compreender os fatos sem transformar uma lista de exemplos em diagnóstico do caso.',
      ],
      bullets: [
        'sequência dos acontecimentos e eventual padrão de repetição;',
        'conteúdo de mensagens, reuniões, cobranças e comunicações internas;',
        'impacto nas condições de trabalho e existência de medidas de prevenção;',
        'respostas dadas pela empresa e pelos canais de denúncia disponíveis;',
        'prazos, documentos e demais circunstâncias relevantes para a orientação.',
      ],
    },
    {
      eyebrow: 'Documentação e produção de prova',
      heading: 'Registros organizados ajudam a reconstruir os fatos',
      image: {
        src: '/images/legal/topics/trabalhista/assedio-provas.webp',
        alt: 'Pasta, telefone e registros organizados sobre uma mesa para preservar documentos de uma questão trabalhista',
      },
      paragraphs: [
        'Uma linha do tempo com datas, locais, pessoas presentes e descrição objetiva dos acontecimentos pode facilitar a análise. Mensagens, e-mails, comunicados, registros de jornada, documentos médicos e informações de testemunhas também podem ser relevantes conforme a situação.',
        'Preserve os arquivos originais, registre os protocolos de reclamações e utilize meios lícitos para reunir informações. Evite expor dados pessoais de colegas ou publicar documentos em redes sociais; a pertinência e a integridade de cada prova devem ser avaliadas individualmente.',
      ],
    },
  ],
  faq: [
    {
      question: 'Toda cobrança ou crítica no trabalho é assédio moral?',
      answer:
        'Não. A cobrança pode fazer parte da gestão quando é feita de modo respeitoso e compatível com a atividade. A análise considera a forma, a finalidade, a repetição, o contexto e os efeitos da conduta.',
    },
    {
      question: 'Um único episódio pode ser considerado assédio moral?',
      answer:
        'A caracterização tradicionalmente considera reiteração e duração, mas um ato isolado grave pode configurar outra forma de violência, discriminação ou ilícito. A consequência jurídica depende dos fatos e das provas.',
    },
    {
      question: 'Que documentos podem ajudar?',
      answer:
        'Mensagens, e-mails, comunicados, registros de jornada, protocolos, documentos médicos quando pertinentes e informações de testemunhas podem ajudar. A utilidade de cada item depende da origem, integridade e relação com os fatos.',
    },
    {
      question: 'Devo publicar as provas nas redes sociais?',
      answer:
        'Não é recomendável expor documentos, dados pessoais ou imagens de terceiros em espaços públicos. Preserve os arquivos e procure os canais reservados de orientação para avaliar a forma adequada de utilização.',
    },
  ],
  relatedArticleCategory: 'Direito do Trabalho',
  sources: [
    {
      label: 'Consolidação das Leis do Trabalho — Planalto',
      url: 'https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452compilado.htm',
      kind: 'government',
      icon: '/images/legal/sources/planalto-leis.webp',
    },
    {
      label: 'Lei nº 14.457/2022 — prevenção e combate ao assédio',
      url: 'https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2022/lei/l14457.htm',
      kind: 'government',
      icon: '/images/legal/sources/planalto-leis.webp',
    },
    {
      label: 'Cartilha de Prevenção ao Assédio Moral e Sexual — TST',
      url: 'https://www.tst.jus.br/documents/10157/26144164/Campanha%2Bass%C3%A9dio%2Bmoral%2Be%2Bsexual%2B-%2Ba5%2B-%2B12092022.pdf',
      kind: 'court',
      icon: '/images/legal/sources/tst-assedio.webp',
    },
    {
      label: 'Prevenção e combate ao assédio no trabalho — MTE',
      url: 'https://www.gov.br/trabalho-e-emprego/pt-br/servicos/mte/prevencao-e-combate-a-discriminacao-e-assedio-no-trabalho',
      kind: 'government',
      icon: '/images/legal/sources/mte-prevencao.webp',
    },
  ],
  seo: {
    title: 'Assédio Moral no Trabalho | Lodi Advocacia',
    description:
      'Informações gerais sobre identificação de assédio moral no trabalho, condutas abusivas, análise do caso concreto e organização de provas.',
    canonicalPath: '/servicos/trabalhista/assedio-moral',
  },
};

export const financingReviewPage: LegalPageModel = {
  slug: 'servicos/consumidor/revisao-de-financiamentos',
  kind: 'topic',
  parentService: '/servicos/consumidor',
  title: 'Revisão de Financiamentos Bancários',
  heroTitleLines: ['Revisão de', 'Financiamentos', 'Bancários'],
  eyebrow: 'Tema de Direito do Consumidor',
  summary:
    'Informações gerais para compreender contratos de financiamento, conferir encargos e organizar documentos antes de uma análise jurídica individual.',
  image: {
    src: '/images/banners/direito-consumidor.webp',
    alt: 'Banner oficial de Direito do Consumidor com composição institucional em preto e dourado',
    caption: 'Banner institucional oficial de Direito do Consumidor, fornecido e aprovado pelo proprietário.',
  },
  navigation: {
    home: { label: 'Início', href: '/' },
    parent: { label: 'Direito do Consumidor', href: '/servicos/consumidor' },
  },
  sectionAction: {
    label: 'Entre em contato com o escritório',
    href: '#atendimento',
  },
  sections: [
    {
      eyebrow: 'Compreensão do contrato',
      heading: 'O financiamento deve ser lido além do valor da parcela',
      image: {
        src: '/images/legal/topics/consumidor/financiamento-contrato.webp',
        alt: 'Pessoa analisando contrato de financiamento ao lado de calculadora e chave de veículo',
      },
      paragraphs: [
        'Um contrato de financiamento reúne valor financiado, entrada, prazo, número e composição das parcelas, taxa de juros, Custo Efetivo Total (CET), tarifas, seguros, tributos e consequências do atraso. A comparação apenas entre valores de parcelas pode ocultar diferenças importantes entre operações.',
        'O Banco Central orienta a conferência do CET, que reúne juros, tarifas, impostos e outros custos. A leitura do contrato, da proposta e dos documentos entregues na contratação ajuda a verificar se as informações foram apresentadas de maneira compreensível.',
      ],
    },
    {
      eyebrow: 'Encargos, juros e condições',
      heading: 'A revisão depende do contrato e dos pagamentos realizados',
      image: {
        src: '/images/legal/topics/consumidor/financiamento-encargos.webp',
        alt: 'Calculadora e documentos com planilhas abstratas representando a análise de juros e encargos de financiamento',
      },
      paragraphs: [
        'A análise pode abranger juros remuneratórios e de atraso, capitalização, tarifas, seguros, comissão de permanência, encargos de mora, forma de amortização e informações fornecidas ao consumidor. A aplicação do Código de Defesa do Consumidor às instituições financeiras não significa que toda taxa ou cláusula seja abusiva.',
        'O STJ reconhece que juros acima de 12% ao ano, por si só, não demonstram abusividade. A comparação com taxas médias do Banco Central é um elemento possível, mas não substitui a leitura da operação, da época, da modalidade, das garantias e das demais condições contratuais.',
      ],
      bullets: [
        'modalidade do crédito, finalidade e garantia oferecida;',
        'taxas indicadas no contrato e custo efetivo total informado;',
        'evolução do saldo, parcelas pagas e encargos cobrados;',
        'eventual contratação de serviços acessórios ou seguros;',
        'efeitos de atraso, renegociação, quitação ou vencimento antecipado.',
      ],
    },
    {
      eyebrow: 'Documentação financeira',
      heading: 'A documentação contratual permite conferir a evolução da dívida',
      image: {
        src: '/images/legal/topics/consumidor/financiamento-documentos.webp',
        alt: 'Contrato, extratos e pasta organizados para documentar uma análise de financiamento bancário',
      },
      paragraphs: [
        'Reúna o contrato completo e seus anexos, a proposta, o demonstrativo do CET, o Documento Descritivo do Crédito quando disponível, extratos, boletos, comprovantes, protocolos e comunicações com a instituição. Anúncios e simulações também podem ajudar a comparar o que foi ofertado com o que foi contratado.',
        'Não interrompa pagamentos nem assine renegociações sem compreender as consequências. A reunião de documentos não indica, sozinha, a existência de uma cobrança irregular ou garante redução de parcelas; a conclusão depende da análise do caso concreto.',
      ],
    },
  ],
  faq: [
    {
      question: 'Toda parcela alta indica juros abusivos?',
      answer:
        'Não. O valor depende do principal, do prazo, da entrada, da modalidade, das garantias, dos encargos e da taxa contratada. É necessário conferir o contrato e a evolução da operação.',
    },
    {
      question: 'Juros acima de 12% ao ano são sempre ilegais?',
      answer:
        'Não. A jurisprudência do STJ não considera o percentual de 12% ao ano um limite automático para contratos bancários. A eventual abusividade depende da comparação e das circunstâncias da operação.',
    },
    {
      question: 'Quais documentos devo separar?',
      answer:
        'Contrato e anexos, proposta, CET, boletos, extratos, comprovantes de pagamento, protocolos e comunicações podem ser úteis. Guarde os arquivos completos e preserve a sequência dos pagamentos.',
    },
    {
      question: 'Posso parar de pagar enquanto o contrato é analisado?',
      answer:
        'A decisão pode produzir consequências como atraso, encargos, cobrança ou medidas sobre a garantia. Antes de alterar os pagamentos ou renegociar, procure orientação individual sobre os riscos e alternativas.',
    },
  ],
  relatedArticleCategory: 'Direito do Consumidor',
  sources: [
    {
      label: 'Código de Defesa do Consumidor — Planalto',
      url: 'https://planalto.gov.br/ccivil_03/leis/l8078compilado.htm',
      kind: 'government',
      icon: '/images/legal/sources/planalto-leis.webp',
    },
    {
      label: 'Súmula 297 — contratos bancários — STJ',
      url: 'https://scon.stj.jus.br/SCON/sumstj/doc.jsp?b=SUMU&h=true&i=1&l=10&livre=SUMULA+INPATH%28TIPO%29+AND+297+INPATH%28NUM%29&ordenacao=-%40NUM&p=false',
      kind: 'court',
    },
    {
      label: 'Cuidados na contratação de crédito — Banco Central',
      url: 'https://www.bcb.gov.br/meubc/faqs/p/cuidados-na-hora-de-contratar-uma-operacao-de-credito',
      kind: 'government',
    },
    {
      label: 'Taxas de juros e médias por modalidade — Banco Central',
      url: 'https://www.bcb.gov.br/estatisticas/txjuros',
      kind: 'government',
    },
  ],
  seo: {
    title: 'Revisão de Financiamentos Bancários | Lodi Advocacia',
    description:
      'Informações gerais sobre contratos de financiamento, CET, juros, encargos, condições contratuais e documentos para análise individual.',
    canonicalPath: '/servicos/consumidor/revisao-de-financiamentos',
  },
};

export const autisticBpcPage: LegalPageModel = {
  slug: 'servicos/previdenciario/bpc-loas-autismo',
  kind: 'topic',
  parentService: '/servicos/previdenciario',
  title: 'BPC/LOAS para Pessoas Autistas',
  heroTitleLines: ['BPC/LOAS para', 'Pessoas Autistas'],
  eyebrow: 'Tema de Direito Previdenciário',
  summary:
    'Informações gerais sobre o benefício assistencial, os requisitos legais e os documentos que podem ajudar na avaliação individual de uma pessoa autista.',
  image: {
    src: '/images/banners/direito-previdenciario.webp',
    alt: 'Banner de Direito Previdenciário com a representação da Justiça e proteção social para pessoas idosas',
    caption: 'Banner institucional autoral, criado para esta página com referência visual da Themis aprovada pelo proprietário.',
  },
  navigation: {
    home: { label: 'Início', href: '/' },
    parent: { label: 'Direito Previdenciário', href: '/servicos/previdenciario' },
  },
  sectionAction: {
    label: 'Entre em contato com o escritório',
    href: '#atendimento',
  },
  sections: [
    {
      eyebrow: 'Compreensão do benefício',
      heading: 'O BPC/LOAS é um benefício assistencial',
      image: {
        src: '/images/legal/topics/previdenciario/bpc-compreensao.webp',
        alt: 'Pessoa organizando documentos de proteção social em um ambiente doméstico acolhedor',
      },
      paragraphs: [
        'O Benefício de Prestação Continuada (BPC), previsto na Lei Orgânica da Assistência Social, é um benefício assistencial e não uma aposentadoria. Em regra, não exige contribuições anteriores como requisito próprio, mas depende do preenchimento dos critérios legais e da avaliação da situação da pessoa e de sua família.',
        'A legislação considera a pessoa com transtorno do espectro autista como pessoa com deficiência para todos os efeitos legais. Isso não significa concessão automática: é necessário verificar o impedimento de longo prazo, as barreiras, a participação social e os demais requisitos do BPC.',
      ],
    },
    {
      eyebrow: 'Requisitos e avaliação individualizada',
      heading: 'Diagnóstico, renda e barreiras são analisados em conjunto',
      image: {
        src: '/images/legal/topics/previdenciario/bpc-avaliacao.webp',
        alt: 'Mesa de atendimento acessível com documentos e objetos neutros para uma avaliação individualizada',
      },
      paragraphs: [
        'A análise do BPC para pessoa autista pode envolver impedimento de longo prazo, barreiras à participação em igualdade de condições, composição e renda do grupo familiar, inscrição e atualização do CadÚnico e avaliação médica e social. O critério de renda possui regras próprias de cálculo e exceções previstas em lei, por isso não deve ser avaliado apenas por uma divisão simples.',
        'O diagnóstico é um elemento importante, mas não substitui a avaliação funcional e socioeconômica exigida no procedimento. A conclusão depende dos documentos, das informações prestadas e da forma como a situação concreta é examinada pelo INSS e, se necessário, pelas vias administrativas ou judiciais cabíveis.',
      ],
      bullets: [
        'impedimentos e necessidades de apoio no cotidiano;',
        'barreiras de comunicação, interação, autonomia, educação ou trabalho;',
        'composição familiar, renda, despesas e condições de moradia;',
        'situação do CadÚnico e dados informados nos sistemas públicos;',
        'resultado das avaliações médica e social e eventual decisão administrativa.',
      ],
    },
    {
      eyebrow: 'Documentação médica e administrativa',
      heading: 'Documentos devem retratar a realidade da pessoa e da família',
      image: {
        src: '/images/legal/topics/previdenciario/bpc-documentos.webp',
        alt: 'Pastas, relatórios e documentos administrativos organizados para um pedido de benefício assistencial',
      },
      paragraphs: [
        'Relatórios e documentos médicos podem descrever histórico, impedimentos, necessidades de apoio e barreiras observadas. Documentos escolares, terapêuticos ou de acompanhamento também podem ser pertinentes quando retratam a rotina e a participação social, sem substituir as avaliações oficiais.',
        'Separe documentos de identificação, comprovantes de residência, CadÚnico, informações de todas as pessoas do grupo familiar, comprovantes de renda e despesas, protocolos e decisões do Meu INSS. Preserve os originais e evite divulgar laudos ou dados de crianças e terceiros em espaços abertos.',
      ],
    },
  ],
  faq: [
    {
      question: 'Toda pessoa autista tem direito automático ao BPC?',
      answer:
        'Não. A Lei do TEA reconhece a pessoa autista como pessoa com deficiência, mas o BPC exige também a avaliação do impedimento de longo prazo, das barreiras, da situação socioeconômica e dos demais requisitos legais.',
    },
    {
      question: 'É preciso ter contribuído para o INSS?',
      answer:
        'O BPC é assistencial e não exige contribuição anterior como requisito próprio. Ainda assim, a pessoa precisa atender aos critérios específicos do benefício e passar pelas avaliações previstas no procedimento.',
    },
    {
      question: 'Quais documentos médicos são importantes?',
      answer:
        'Relatórios que descrevam a condição, o histórico, as necessidades de apoio e as barreiras na vida cotidiana podem ajudar. A relevância depende da atualidade, da clareza e da relação com a situação avaliada.',
    },
    {
      question: 'O que fazer se o pedido for indeferido?',
      answer:
        'Guarde a decisão, o motivo informado, os protocolos e os documentos apresentados. A partir desse conjunto, podem ser avaliadas as opções administrativas ou judiciais adequadas ao caso, sem garantia de resultado.',
    },
  ],
  relatedArticleCategory: 'Direito Previdenciário',
  relatedArticleIds: [historicalArticleEditorialMap.bpcAutisticBenefit],
  sources: [
    {
      label: 'Lei Orgânica da Assistência Social — Planalto',
      url: 'https://www.planalto.gov.br/ccivil_03/leis/l8742compilado.htm',
      kind: 'government',
      icon: '/images/legal/sources/planalto-leis.webp',
    },
    {
      label: 'Estatuto da Pessoa com Deficiência — Planalto',
      url: 'https://planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13146.htm',
      kind: 'government',
      icon: '/images/legal/sources/planalto-leis.webp',
    },
    {
      label: 'Política Nacional de Proteção dos Direitos da Pessoa com TEA — Planalto',
      url: 'https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2012/lei/l12764.htm',
      kind: 'government',
      icon: '/images/legal/sources/planalto-leis.webp',
    },
    {
      label: 'BPC para pessoa com deficiência — INSS',
      url: 'https://www.gov.br/inss/pt-br/direitos-e-deveres/beneficios-assistenciais/beneficio-assistencial-a-pessoa-com-deficiencia-bpc-loas',
      kind: 'government',
    },
  ],
  seo: {
    title: 'BPC/LOAS para Pessoas Autistas | Lodi Advocacia',
    description:
      'Informações gerais sobre BPC/LOAS para pessoas autistas, requisitos legais, avaliação individual e documentação médica, socioeconômica e administrativa.',
    canonicalPath: '/servicos/previdenciario/bpc-loas-autismo',
  },
};

export const familyPage: LegalPageModel = {
  slug: 'servicos/familia',
  kind: 'service',
  title: 'Direito de Família',
  eyebrow: 'Relações familiares',
  summary:
    'Informação jurídica clara sobre divórcio, união estável, guarda, convivência, alimentos, partilha e outras questões familiares.',
  image: {
    src: '/images/banners/direito-familia.webp',
    alt: 'Banner oficial de Direito de Família com composição institucional em preto e dourado',
    caption: 'Banner institucional oficial de Direito de Família, fornecido e aprovado pelo proprietário.',
  },
  sections: [
    {
      eyebrow: 'Análise Profissional do Caso Concreto',
      heading: 'Questões familiares pedem análise cuidadosa do contexto',
      image: {
        src: '/images/legal/familia-analise-caso.webp',
        alt: 'Documentos civis, calendário e alianças organizados para análise de uma situação familiar',
      },
      paragraphs: [
        'As decisões relacionadas à família envolvem histórias pessoais, vínculos, patrimônio, responsabilidades e, muitas vezes, interesses de crianças e adolescentes. A orientação deve considerar o contexto completo e a proteção das pessoas envolvidas.',
        'O conteúdo desta página é informativo. A existência de um direito, a medida adequada e a melhor forma de formalização dependem da análise individual dos fatos e dos documentos.',
      ],
    },
    {
      eyebrow: 'Atuação Especializada',
      heading: 'Divórcio, guarda, convivência e alimentos',
      image: {
        src: '/images/legal/familia-atuacao.webp',
        alt: 'Duas pessoas em conversa reservada com documentos sobre uma mesa de atendimento',
      },
      paragraphs: [
        'Entre os temas que podem fazer parte de uma avaliação jurídica familiar estão:',
      ],
      bullets: [
        'Divórcio e dissolução de união estável;',
        'Guarda de filhos e regulamentação da convivência;',
        'Fixação, revisão e cumprimento de obrigações alimentares;',
        'Partilha de bens e definição dos efeitos patrimoniais da relação;',
        'Organização de acordos e cumprimento de obrigações familiares;',
        'Medidas necessárias para preservar direitos e reduzir conflitos.',
      ],
    },
    {
      eyebrow: 'Importância da Produção de Prova Antecipada',
      heading: 'Documentos que ajudam a organizar a situação',
      image: {
        src: '/images/legal/familia-producao-prova.webp',
        alt: 'Calendário, pasta de documentos, chaves e canetas organizados sobre uma mesa clara',
      },
      paragraphs: [
        'Certidões, comprovantes de renda, despesas, documentos patrimoniais, registros de comunicação e informações sobre a rotina podem ajudar a compreender a situação. A seleção deve respeitar a privacidade das pessoas envolvidas.',
        'Antes de compartilhar documentos ou imagens, organize os arquivos e utilize canais de contato reservados. A documentação deve ser avaliada conforme sua origem, integridade e relação com os fatos.',
      ],
    },
  ],
  faq: [
    {
      question: 'É possível realizar um divórcio consensual?',
      answer:
        'Em determinadas situações, o divórcio pode ser consensual e seguir a via adequada ao caso. A existência de filhos menores, a necessidade de resolver alimentos, guarda ou partilha e outros fatores influenciam a forma de formalização.',
    },
    {
      question: 'Como são analisadas guarda e convivência?',
      answer:
        'A análise deve considerar o melhor interesse da criança ou do adolescente, a rotina, as condições concretas e a capacidade de cooperação dos responsáveis. Não há resposta automática aplicável a todas as famílias.',
    },
    {
      question: 'Como são definidos os alimentos?',
      answer:
        'A definição considera as necessidades de quem recebe, as possibilidades de quem paga e as circunstâncias do caso, além de documentos que permitam compreender despesas e rendimentos.',
    },
    {
      question: 'Mensagens e documentos podem ser úteis?',
      answer:
        'Podem ajudar a esclarecer fatos, desde que sua origem e integridade possam ser avaliadas. Preserve os arquivos sem edições e evite divulgar informações pessoais de crianças ou terceiros.',
    },
  ],
  relatedArticleCategory: 'Direito de Família',
  excludedRelatedArticleIds: [historicalArticleEditorialMap.bpcAutisticBenefit],
  sources: [
    {
      label: 'Código Civil — Planalto',
      url: 'https://planalto.gov.br/ccivil_03/leis/2002/l10406compilada.htm',
      kind: 'government',
    },
    {
      label: 'Cartilha do Divórcio — CNJ',
      url: 'https://www.cnj.jus.br/wp-content/uploads/conteudo/destaques/arquivo/2015/04/456de3f0e6b9bddfea68e572bd0d50a0.pdf',
      kind: 'court',
    },
    {
      label: 'Ato normativo sobre divórcio e família — CNJ',
      url: 'https://atos.cnj.jus.br/atos/detalhar/179',
      kind: 'court',
    },
    {
      label: 'Estatuto da Criança e do Adolescente — Planalto',
      url: 'https://www.planalto.gov.br/ccivil_03/leis/l8069.htm',
      kind: 'government',
    },
  ],
  seo: {
    title: 'Direito de Família em Pirassununga | Lodi Advocacia',
    description:
      'Informações jurídicas sobre divórcio, união estável, guarda, convivência, alimentos e partilha de bens, com atendimento em Pirassununga e online.',
    canonicalPath: '/servicos/familia',
  },
};

export const consumerPage: LegalPageModel = {
  slug: 'servicos/consumidor',
  kind: 'service',
  title: 'Direito do Consumidor',
  eyebrow: 'Relações de consumo',
  summary:
    'Informação jurídica clara sobre contratos, financiamentos, cobranças, produtos, serviços, negativação e responsabilidade dos fornecedores.',
  image: {
    src: '/images/banners/direito-consumidor.webp',
    alt: 'Banner oficial de Direito do Consumidor com composição institucional em preto e dourado',
    caption: 'Banner institucional oficial de Direito do Consumidor, fornecido e aprovado pelo proprietário.',
  },
  sections: [
    {
      eyebrow: 'Análise Profissional do Caso Concreto',
      heading: 'Relações de consumo exigem atenção aos documentos',
      image: {
        src: '/images/legal/consumidor-analise-caso.webp',
        alt: 'Contrato, calculadora e documentos organizados para análise de uma relação de consumo',
      },
      paragraphs: [
        'Uma relação de consumo pode envolver contrato, oferta, comprovantes, protocolos, pagamentos e comunicações entre consumidor e fornecedor. A análise precisa considerar o produto ou serviço, a sequência dos fatos e a documentação disponível.',
        'A informação apresentada é geral e não permite concluir automaticamente pela existência de falha, dano ou dever de indenizar. Cada situação deve ser examinada em seu contexto.',
      ],
    },
    {
      eyebrow: 'Atuação Especializada',
      heading: 'Contratos, cobranças e responsabilidade dos fornecedores',
      image: {
        src: '/images/legal/consumidor-atuacao.webp',
        alt: 'Caixa de produto, telefone e recibos organizados para documentar uma questão de consumo',
      },
      paragraphs: [
        'A avaliação pode abranger temas recorrentes das relações de consumo, sempre sem promessa de resultado:',
      ],
      bullets: [
        'Revisão de financiamentos e análise de cláusulas contratuais;',
        'Cobranças indevidas e pagamentos não reconhecidos;',
        'Cláusulas contratuais abusivas e informações insuficientes;',
        'Vícios ou falhas de produtos e serviços;',
        'Negativação indevida e registros que precisam ser conferidos;',
        'Responsabilidade dos fornecedores conforme os fatos e a legislação aplicável.',
      ],
    },
    {
      eyebrow: 'Importância da Produção de Prova Antecipada',
      heading: 'Informações e documentos que podem ajudar',
      image: {
        src: '/images/legal/consumidor-producao-prova.webp',
        alt: 'Produto, recibo, telefone e documentos organizados para registrar uma questão de consumo',
      },
      paragraphs: [
        'Notas fiscais, contratos, anúncios, comprovantes, fotografias, protocolos de atendimento e mensagens podem ajudar a reconstruir a relação e o problema comunicado. Preserve os arquivos originais e registre datas e canais utilizados.',
        'Antes de compartilhar dados pessoais, oculte informações que não sejam necessárias e utilize os canais reservados de contato. A documentação deve ser analisada de acordo com sua autenticidade e pertinência.',
      ],
    },
  ],
  faq: [
    {
      question: 'Toda cobrança indevida gera indenização?',
      answer:
        'Não necessariamente. É preciso verificar a origem da cobrança, a conduta do fornecedor, os pagamentos realizados, os registros de atendimento e os efeitos concretos da situação.',
    },
    {
      question: 'Um financiamento pode ser revisado?',
      answer:
        'A possibilidade depende do contrato, da operação, dos encargos, da forma de contratação e dos pagamentos realizados. Uma diferença entre parcelas ou expectativa financeira não demonstra, sozinha, abusividade.',
    },
    {
      question: 'O que fazer diante de uma negativação que não reconheço?',
      answer:
        'Confira a origem do registro, reúna os documentos, solicite informações pelos canais do fornecedor e preserve os protocolos. A medida adequada depende da existência da dívida e das circunstâncias da inscrição.',
    },
    {
      question: 'O fornecedor deve reparar todo problema em produto ou serviço?',
      answer:
        'A resposta depende do tipo de problema, do prazo, da tentativa de solução, do contrato e dos demais elementos previstos na legislação. Guarde a nota fiscal, os protocolos e os registros do defeito ou falha.',
    },
  ],
  relatedArticleCategory: 'Direito do Consumidor',
  sources: [
    {
      label: 'Código de Defesa do Consumidor — Planalto',
      url: 'https://planalto.gov.br/ccivil_03/leis/l8078compilado.htm',
      kind: 'government',
    },
    {
      label: 'SENACON — Ministério da Justiça',
      url: 'https://www.gov.br/mj/pt-br/assuntos/seus-direitos/consumidor/banco-nacional-de-decisoes-administrativas/senacon',
      kind: 'government',
    },
    {
      label: 'Jurisprudência do consumidor — STJ',
      url: 'https://processo.stj.jus.br/SCON/pesquisar.jsp?O=RR&b=ACOR&p=true&preConsultaPP=3222%2F0&thesaurus=JURIDICO&tp=T',
      kind: 'court',
    },
    {
      label: 'Portal do consumidor — Ministério da Justiça',
      url: 'https://www.gov.br/mj/pt-br/assuntos/seus-direitos/consumidor',
      kind: 'government',
    },
  ],
  seo: {
    title: 'Direito do Consumidor em Pirassununga | Lodi Advocacia',
    description:
      'Informações jurídicas sobre contratos, financiamentos, cobranças indevidas, produtos, serviços, negativação e responsabilidade dos fornecedores, com atendimento em Pirassununga e online.',
    canonicalPath: '/servicos/consumidor',
  },
};

export const previdenciarioPage: LegalPageModel = {
  slug: 'servicos/previdenciario',
  kind: 'service',
  title: 'Direito Previdenciário',
  eyebrow: 'Proteção previdenciária e assistencial',
  summary:
    'Informação jurídica clara sobre benefícios previdenciários, incapacidade, pensão por morte e proteção assistencial, sempre com análise individual da situação.',
  image: {
    src: '/images/banners/direito-previdenciario.webp',
    alt: 'Banner de Direito Previdenciário com a representação da Justiça e proteção social para pessoas idosas',
    caption: 'Banner institucional autoral, criado para esta página com referência visual da Themis aprovada pelo proprietário.',
  },
  sections: [
    {
      eyebrow: 'Análise Profissional do Caso Concreto',
      heading: 'Benefícios exigem análise do histórico e da realidade concreta',
      image: {
        src: '/images/legal/previdenciario-analise-caso.webp',
        alt: 'Pessoa organizando documentos de contribuição e benefícios para análise previdenciária',
      },
      paragraphs: [
        'A análise de um benefício pode envolver histórico contributivo, registros do CNIS, vínculos de trabalho, condições pessoais, documentos médicos e requisitos próprios de cada prestação. A avaliação depende da combinação desses elementos e das regras aplicáveis ao caso.',
        'As informações desta página são gerais e não permitem concluir automaticamente pela existência de um direito ou pela possibilidade de concessão. O atendimento deve considerar os fatos, os documentos disponíveis e a situação individual.',
      ],
    },
    {
      eyebrow: 'Atuação Especializada',
      heading: 'Aposentadorias, benefícios e proteção assistencial',
      image: {
        src: '/images/legal/previdenciario-atuacao.webp',
        alt: 'Pessoa em atendimento organizando documentos sobre aposentadoria e proteção social',
      },
      paragraphs: [
        'A orientação pode abranger diferentes benefícios e situações, respeitando a distinção entre prestações contributivas e assistenciais:',
      ],
      bullets: [
        'Aposentadorias e requisitos relacionados ao histórico contributivo;',
        'Benefícios por incapacidade e documentação médica pertinente;',
        'Pensão por morte e análise da condição dos dependentes;',
        'Revisão de benefícios e conferência dos períodos considerados;',
        'BPC/LOAS, que é benefício assistencial e não aposentadoria;',
        'BPC para pessoas autistas, conforme os critérios legais e a avaliação da situação concreta;',
        'Indeferimentos administrativos e avaliação das medidas cabíveis, sem promessa de resultado.',
      ],
    },
    {
      eyebrow: 'Importância da Produção de Prova Antecipada',
      heading: 'Documentos que ajudam na avaliação do benefício',
      image: {
        src: '/images/legal/previdenciario-producao-prova.webp',
        alt: 'Documentos pessoais, carteira de trabalho e registros organizados para avaliação de benefício',
      },
      paragraphs: [
        'Extrato do CNIS, carteira de trabalho, comprovantes de contribuição, documentos médicos, avaliações, CadÚnico, comprovantes de renda e decisões administrativas podem ajudar a reconstruir a situação. A utilidade de cada documento depende da origem, da integridade e da relação com o pedido.',
        'Antes de compartilhar informações sensíveis, organize os documentos e utilize os canais reservados do escritório. Evite publicar dados pessoais, laudos ou documentos de terceiros em espaços abertos.',
      ],
    },
  ],
  faq: [
    {
      question: 'Qual é a diferença entre BPC/LOAS e aposentadoria?',
      answer:
        'O BPC/LOAS é um benefício assistencial e não exige contribuições previdenciárias anteriores como requisito próprio, mas depende de critérios legais, avaliação da deficiência ou idade e situação socioeconômica. A aposentadoria é um benefício previdenciário ligado a requisitos contributivos e às demais condições previstas para a modalidade.',
    },
    {
      question: 'Pessoas autistas podem receber BPC/LOAS?',
      answer:
        'Pode haver direito quando a pessoa atende aos requisitos legais, inclusive a existência de impedimento de longo prazo com barreiras à participação e os critérios socioeconômicos aplicáveis. O diagnóstico de autismo, isoladamente, não gera concessão automática.',
    },
    {
      question: 'É preciso ter contribuições para todos os benefícios?',
      answer:
        'Não. Benefícios previdenciários normalmente dependem da condição de segurado, de contribuições e de outros requisitos próprios. O BPC/LOAS não exige contribuição anterior, mas possui requisitos assistenciais específicos que também precisam ser avaliados.',
    },
    {
      question: 'O que fazer diante do indeferimento de um benefício?',
      answer:
        'É importante guardar a decisão, o motivo do indeferimento, os protocolos e os documentos apresentados. A partir disso, podem ser avaliados o recurso administrativo e outras medidas cabíveis, conforme os fatos e os requisitos aplicáveis.',
    },
  ],
  relatedArticleCategory: 'Direito Previdenciário',
  relatedArticleIds: [historicalArticleEditorialMap.bpcAutisticBenefit],
  sources: [
    {
      label: 'Informações e serviços do INSS',
      url: 'https://www.gov.br/inss/pt-br',
      kind: 'government',
    },
    {
      label: 'Legislação previdenciária — Ministério da Previdência Social',
      url: 'https://www.gov.br/previdencia/pt-br/assuntos/previdencia-social/legislacao/leis',
      kind: 'government',
    },
    {
      label: 'Dúvidas frequentes sobre o BPC — MDS',
      url: 'https://www.gov.br/mds/pt-br/acoes-e-programas/beneficio-de-prestacao-continuada-bpc/duvidas-frequentes/duvidas-frequentes-1',
      kind: 'government',
    },
    {
      label: 'Lei Orgânica da Assistência Social — Planalto',
      url: 'https://planalto.gov.br/ccivil_03/leis/l8742compilado.htm',
      kind: 'government',
    },
  ],
  seo: {
    title: 'Direito Previdenciário em Pirassununga | Lodi Advocacia',
    description:
      'Informações jurídicas sobre aposentadorias, benefícios por incapacidade, pensão por morte e BPC/LOAS, com atendimento em Pirassununga e online.',
    canonicalPath: '/servicos/previdenciario',
  },
};

export const digitalCyberPage: LegalPageModel = {
  slug: 'servicos/digital-cibernetico',
  kind: 'service',
  title: 'Direito Digital e Cibernético',
  heroTitleLines: ['Direito Digital', 'e Cibernético'],
  eyebrow: 'Questões jurídicas no ambiente digital',
  summary:
    'Informações iniciais sobre golpes digitais, fraudes eletrônicas, privacidade e proteção de dados, cyberbullying e segurança de crianças e adolescentes na internet. Cada situação depende de análise própria.',
  image: {
    src: '/images/banners/direito-digital-cibernetico.webp',
    alt: 'Balança da Justiça, cadeado e escudo digital em composição institucional preta e dourada',
    caption: 'Banner institucional autoral de Direito Digital e Cibernético.',
  },
  sections: [
    {
      eyebrow: 'Golpes e fraudes eletrônicas',
      heading: 'Registros digitais podem ajudar a compreender o que aconteceu',
      image: {
        src: '/images/legal/analise-documentos.webp',
        alt: 'Pessoas analisando documentos em uma reunião profissional',
      },
      paragraphs: [
        'Mensagens falsas, perfis ou contas invadidas, pagamentos não reconhecidos e outras fraudes podem envolver plataformas, instituições financeiras e diferentes registros eletrônicos. A análise depende da sequência dos fatos e dos documentos disponíveis.',
        'Comprovantes, protocolos, conversas e endereços eletrônicos podem ser úteis para organizar o relato. Preserve os arquivos com segurança e evite publicar dados pessoais ou credenciais em espaços abertos.',
      ],
    },
    {
      eyebrow: 'Privacidade e proteção de dados',
      heading: 'O uso de dados pessoais precisa ser avaliado em seu contexto',
      image: {
        src: '/images/legal/producao-prova.webp',
        alt: 'Documentos e anotações organizados para análise de uma situação digital',
      },
      paragraphs: [
        'A coleta, o armazenamento e o compartilhamento de dados no ambiente digital podem envolver direitos e deveres previstos em diferentes normas. A aplicação da legislação depende, entre outros fatores, do tipo de dado, da finalidade, de quem realiza o tratamento e das circunstâncias concretas.',
        'Políticas de privacidade, avisos recebidos, solicitações feitas e respostas da organização podem ajudar a entender a situação. Nem todo tratamento de dados é irregular; é necessário examinar o caso e a regra aplicável.',
      ],
    },
    {
      eyebrow: 'Infância e adolescência no ambiente digital',
      heading: 'Cyberbullying e exposição de crianças e adolescentes exigem cuidado',
      image: {
        src: '/images/legal/atuacao-equipe.webp',
        alt: 'Profissionais conversando sobre documentos em um atendimento',
      },
      paragraphs: [
        'A intimidação repetida por meios digitais, a exposição de imagens e outras situações online podem afetar crianças e adolescentes. O enquadramento jurídico depende dos fatos, do conteúdo, das pessoas envolvidas e das normas pertinentes.',
        'Quando for seguro, preserve registros e endereços das publicações sem redistribuir conteúdo sensível, procure apoio de um adulto de confiança e utilize os canais adequados da plataforma e das autoridades. Situações concretas podem exigir orientação individual.',
      ],
    },
  ],
  faq: [
    {
      question: 'O que devo guardar depois de um golpe digital?',
      answer: 'Comprovantes, protocolos, mensagens, endereços eletrônicos e registros de contato podem ajudar a organizar os fatos. Guarde cópias em local seguro, não compartilhe senhas e procure a instituição envolvida pelos canais oficiais. A utilidade de cada registro depende do caso.',
    },
    {
      question: 'Qualquer uso de dados pessoais na internet é ilegal?',
      answer: 'Não necessariamente. A avaliação considera a finalidade, a base legal, a transparência, a necessidade e as circunstâncias do tratamento, entre outros aspectos previstos na legislação. A conclusão depende da situação concreta.',
    },
    {
      question: 'O que fazer diante de cyberbullying ou exposição de imagens?',
      answer: 'Procure apoio de um adulto de confiança quando envolver criança ou adolescente, preserve os registros com cuidado sem republicar o conteúdo e considere os canais da plataforma e das autoridades competentes. O encaminhamento adequado depende do conteúdo e dos fatos.',
    },
    {
      question: 'Uma fraude eletrônica garante indenização?',
      answer: 'Não há resultado automático. Eventual responsabilidade depende da análise dos fatos, dos participantes, dos registros e das normas aplicáveis ao caso.',
    },
  ],
  relatedArticleCategory: 'Direito Digital e Cibernético',
  sources: [
    { label: 'Lei Geral de Proteção de Dados Pessoais — Planalto', url: 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm', kind: 'government' },
    { label: 'Marco Civil da Internet — Planalto', url: 'https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm', kind: 'government' },
    { label: 'Estatuto da Criança e do Adolescente — Planalto', url: 'https://www.planalto.gov.br/ccivil_03/leis/l8069.htm', kind: 'government' },
    { label: 'Lei nº 14.811/2024 — Planalto', url: 'https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2024/lei/l14811.htm', kind: 'government' },
    { label: 'Estatuto Digital da Criança e do Adolescente — Lei nº 15.211/2025 — Planalto', url: 'https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15211.htm', kind: 'government' },
    { label: 'Decreto nº 12.880/2026 — Planalto', url: 'https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d12880.htm', kind: 'government' },
    { label: 'Orientações sobre o ECA Digital — ANPD', url: 'https://www.gov.br/anpd/pt-br/assuntos/eca-digital', kind: 'government' },
  ],
  featuredPublication: {
    title: 'Escudo Digital para Pais e Teens',
    description: 'Publicação informativa voltada a famílias.',
    href: 'https://pay.kiwify.com.br/GtoL4x3',
    cover: {
      src: '/images/publications/escudo-digital-pais-e-teens.webp',
      alt: 'Capa do e-book Escudo Digital para Pais e Teens, com uma família protegida por um escudo e símbolos de segurança digital',
    },
  },
  seo: {
    title: 'Direito Digital e Cibernético em Pirassununga | Lodi Advocacia',
    description: 'Informações jurídicas sobre golpes digitais, fraudes eletrônicas, privacidade, proteção de dados, cyberbullying e segurança de crianças e adolescentes na internet.',
    canonicalPath: '/servicos/digital-cibernetico',
  },
};
