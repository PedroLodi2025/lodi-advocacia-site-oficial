import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { isUnavailableLegalAreaUrl, siteConfig } from "../client/src/lib/siteConfig";

const root = process.cwd();

describe("S4 — Conteúdo institucional e canais", () => {
  it("centraliza a identidade institucional confirmada", () => {
    assert.deepStrictEqual(siteConfig.brand, {
      name: "Lodi Advocacia",
      lawyer: "Dr. Pedro Henrique Monteiro Lodi",
      oab: "OAB/SP 210.428",
      experience: "Mais de 20 anos de atuação jurídica",
      headquarters: "Pirassununga/SP",
      serviceRegion: "Atendimento presencial e online em âmbito nacional",
    });
  });

  it("centraliza os canais humanos, automatizados e o endpoint do formulário", () => {
    assert.strictEqual(siteConfig.channels.whatsapp.url, "https://wa.me/5519999391285");
    assert.strictEqual(siteConfig.channels.email.address, "pedro.lodi@lodiadvocacia.com.br");
    assert.strictEqual(siteConfig.channels.automated.enabled, false);
    assert.strictEqual(siteConfig.channels.automated.provider, "chatvolt");
    assert.strictEqual(siteConfig.channels.formspree.enabled, false);
    assert.strictEqual(siteConfig.channels.formspree.endpoint, "https://formspree.io/f/xdkdkevp");
    assert.deepStrictEqual(siteConfig.channels.socialNetworks, []);
  });

  it("preserva os quatro subdomínios e mantém a página previdenciária no domínio principal", () => {
    assert.deepStrictEqual(
      siteConfig.legalAreas.map(({ futureUrl, internalSection, available }) => ({
        futureUrl,
        internalSection,
        available,
      })),
      [
        {
          futureUrl: "https://bancos.lodiadvocacia.com.br",
          internalSection: "rights",
          available: false,
        },
        {
          futureUrl: "https://trabalhista.lodiadvocacia.com.br",
          internalSection: "rights",
          available: false,
        },
        {
          futureUrl: "https://familia.lodiadvocacia.com.br",
          internalSection: "rights",
          available: false,
        },
        {
          futureUrl: "https://consumidor.lodiadvocacia.com.br",
          internalSection: "rights",
          available: false,
        },
        {
          futureUrl: "https://lodiadvocacia.com.br/servicos/previdenciario",
          internalSection: "rights",
          available: false,
        },
        {
          futureUrl: "https://lodiadvocacia.com.br/servicos/digital-cibernetico",
          internalSection: "rights",
          available: false,
        },
      ],
    );
  });

  it("identifica links históricos dos subdomínios sem alterar seus valores", () => {
    assert.strictEqual(isUnavailableLegalAreaUrl("https://bancos.lodiadvocacia.com.br/artigo"), true);
    assert.strictEqual(isUnavailableLegalAreaUrl("https://familia.lodiadvocacia.com.br"), true);
    assert.strictEqual(isUnavailableLegalAreaUrl("https://lodiadvocacia.com.br/servicos/previdenciario"), false);
    assert.strictEqual(isUnavailableLegalAreaUrl("https://exemplo.test/artigo"), false);
    assert.strictEqual(isUnavailableLegalAreaUrl("not-a-url"), false);
    assert.strictEqual(isUnavailableLegalAreaUrl(null), false);
  });

  it("não dispersa URLs de canais ou subdomínios nos componentes públicos", () => {
    const publicFiles = [
      "client/src/components/Header.tsx",
      "client/src/components/Hero.tsx",
      "client/src/components/HowItWorks.tsx",
      "client/src/components/Rights.tsx",
      "client/src/components/ArticlesList.tsx",
      "client/src/components/Contact.tsx",
      "client/src/components/Footer.tsx",
    ];
    const forbiddenFragments = [
      "https://bancos.lodiadvocacia.com.br",
      "https://trabalhista.lodiadvocacia.com.br",
      "https://familia.lodiadvocacia.com.br",
      "https://consumidor.lodiadvocacia.com.br",
      "https://chatvolt.ai/@assistentelodi",
      "https://formspree.io/f/xdkdkevp",
      "https://wa.me/5519999391285",
    ];

    for (const relativeFile of publicFiles) {
      const source = fs.readFileSync(path.join(root, relativeFile), "utf8");
      for (const fragment of forbiddenFragments) {
        assert.strictEqual(source.includes(fragment), false, `${relativeFile} dispersa ${fragment}`);
      }
    }
  });

  it("mantém privacidade acessível e remove âncoras inoperantes do rodapé", () => {
    const app = fs.readFileSync(path.join(root, "client/src/App.tsx"), "utf8");
    const footer = fs.readFileSync(path.join(root, "client/src/components/Footer.tsx"), "utf8");
    const contact = fs.readFileSync(path.join(root, "client/src/components/Contact.tsx"), "utf8");

    assert.match(app, /path=\"\/privacidade\"/);
    assert.match(footer, /href=\"\/privacidade\"/);
    assert.doesNotMatch(footer, /#terms|#privacy/);
    assert.match(contact, /href=\"\/privacidade\"/);
  });

  it("não mantém indicadores ou qualificações vedados na comunicação pública", () => {
    const publicFiles = [
      "client/index.html",
      "client/src/components/Hero.tsx",
      "client/src/components/Experience.tsx",
      "client/src/components/ArticlesList.tsx",
      "client/src/components/HowItWorks.tsx",
      "client/src/components/Rights.tsx",
      "client/src/components/Contact.tsx",
      "client/src/components/Footer.tsx",
    ];
    const forbiddenPhrases = [
      "Atuação jurídica especializada",
      "Inúmeros",
      "Taxa de sucesso",
      "melhores soluções jurídicas",
    ];

    for (const relativeFile of publicFiles) {
      const source = fs.readFileSync(path.join(root, relativeFile), "utf8");
      for (const phrase of forbiddenPhrases) {
        assert.strictEqual(source.includes(phrase), false, `${relativeFile} mantém ${phrase}`);
      }
    }
  });

  it("exige autorização explícita antes de carregar o vídeo externo", () => {
    const hero = fs.readFileSync(path.join(root, "client/src/components/Hero.tsx"), "utf8");

    assert.match(hero, /useState\(false\)/);
    assert.match(hero, /hasVideoConsent \?/);
    assert.match(hero, /\/placeholder\.svg/);
    assert.match(hero, /Autorizar e carregar vídeo/);
    assert.match(siteConfig.video.youtubeEmbedUrl, /^https:\/\/www\.youtube-nocookie\.com\/embed\//);
  });

  it("mantém a política pública sem linguagem interna ou provisória", () => {
    const privacy = fs.readFileSync(path.join(root, "client/src/pages/Privacy.tsx"), "utf8");

    assert.doesNotMatch(privacy, /Versão para validação|código do site|publicação definitiva|permanece pendente/);
    assert.match(privacy, /temporariamente indisponíveis/);
    assert.match(privacy, /não solicita o vídeo ao YouTube/);
  });

  it("moderniza o cabeçalho sem substituir a marca oficial nem as rotas existentes", () => {
    const header = fs.readFileSync(path.join(root, "client/src/components/Header.tsx"), "utf8");

    assert.match(header, /lodi-logo-transparent\.png/);
    assert.match(header, /themis-header\.webp/);
    assert.match(header, /Navegação principal/);
    assert.match(header, /handleAdminRedirect/);
    assert.match(header, /h-24/);
    assert.match(header, /lg:h-16/);
    assert.equal(fs.existsSync(path.join(root, "client/public/images/themis-header.webp")), true);
  });
});

test("o provider automatizado está preparado para substituição futura sem trocar componentes", () => {
  assert.deepStrictEqual(["chatvolt", "themis"].includes(siteConfig.channels.automated.provider), true);
});
