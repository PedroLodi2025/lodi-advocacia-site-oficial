export type AutomatedServiceProvider = "chatvolt" | "themis";

export interface SocialNetwork {
  label: string;
  url: string;
}

export interface LegalAreaLink {
  key: string;
  label: string;
  futureUrl: string;
  internalSection: "rights";
  available: false;
  route?: string;
}

export const siteConfig = {
  brand: {
    name: "Lodi Advocacia",
    lawyer: "Dr. Pedro Henrique Monteiro Lodi",
    oab: "OAB/SP 210.428",
    experience: "Mais de 20 anos de atuação jurídica",
    headquarters: "Pirassununga/SP",
    serviceRegion: "Atendimento presencial e online em âmbito nacional",
  },
  channels: {
    whatsapp: {
      label: "WhatsApp — contato humano",
      display: "(19) 99939-1285",
      url: "https://wa.me/5519999391285",
    },
    phone: {
      label: "Telefone",
      display: "(19) 99939-1285",
      url: "tel:+5519999391285",
    },
    email: {
      label: "E-mail profissional",
      address: "pedro.lodi@lodiadvocacia.com.br",
      url: "mailto:pedro.lodi@lodiadvocacia.com.br",
    },
    automated: {
      enabled: false,
      label: "Atendimento automatizado",
      provider: "chatvolt" as AutomatedServiceProvider,
      providerName: "Chatvolt",
      url: "https://chatvolt.ai/@assistentelodi",
    },
    formspree: {
      enabled: false,
      endpoint: "https://formspree.io/f/xdkdkevp",
    },
    socialNetworks: [] as SocialNetwork[],
  },
  address: {
    street: "Rua Gal. Luiz F. de Matos, 3338",
    neighborhood: "Jardim Roma",
    city: "Pirassununga/SP",
    hours: ["Segunda a sexta-feira: 8h às 18h", "Sábado: 8h às 12h"],
  },
  legalAreas: [
    {
      key: "banking",
      label: "Direito Bancário",
      futureUrl: "https://bancos.lodiadvocacia.com.br",
      internalSection: "rights",
      available: false,
      route: "/servicos/bancario",
    },
    {
      key: "labor",
      label: "Direito do Trabalho",
      futureUrl: "https://trabalhista.lodiadvocacia.com.br",
      internalSection: "rights",
      available: false,
      route: "/servicos/trabalhista",
    },
    {
      key: "family",
      label: "Direito de Família",
      futureUrl: "https://familia.lodiadvocacia.com.br",
      internalSection: "rights",
      available: false,
      route: "/servicos/familia",
    },
    {
      key: "consumer",
      label: "Direito do Consumidor",
      futureUrl: "https://consumidor.lodiadvocacia.com.br",
      internalSection: "rights",
      available: false,
      route: "/servicos/consumidor",
    },
    {
      key: "previdenciario",
      label: "Direito Previdenciário",
      futureUrl: "https://lodiadvocacia.com.br/servicos/previdenciario",
      internalSection: "rights",
      available: false,
      route: "/servicos/previdenciario",
    },
    {
      key: "digital",
      label: "Direito Digital e Cibernético",
      futureUrl: "https://lodiadvocacia.com.br/servicos/digital-cibernetico",
      internalSection: "rights",
      available: false,
      route: "/servicos/digital-cibernetico",
    },
  ] satisfies LegalAreaLink[],
  video: {
    youtubeEmbedUrl: "https://www.youtube-nocookie.com/embed/qYafoUPdklQ?si=4hhwuMAHU2xtLSIg",
    reviewStatus: "consent-required",
  },
} as const;

const unavailableHosts = new Set(
  siteConfig.legalAreas
    .map(({ futureUrl }) => new URL(futureUrl).host)
    .filter((host) => host !== 'lodiadvocacia.com.br'),
);

/**
 * Historical articles keep their Firestore URLs untouched. This predicate only
 * controls whether the frontend renders an external action for a temporarily
 * unavailable legal-area domain.
 */
export const isUnavailableLegalAreaUrl = (value?: string | null): boolean => {
  if (!value) return false;

  try {
    return unavailableHosts.has(new URL(value).host);
  } catch {
    return false;
  }
};
