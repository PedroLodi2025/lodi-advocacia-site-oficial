import { useEffect } from 'react';
import { BookOpen, ExternalLink, FileText, Landmark, Mail, MapPin, Phone, Scale } from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import RelatedArticles from '@/components/legal/RelatedArticles';
import { siteConfig } from '@/lib/siteConfig';
import type { LegalPageModel } from '@/lib/legalPages';
import './legal-page.css';

interface LegalPageLayoutProps {
  page: LegalPageModel;
}

const SourceIcon = ({ kind }: { kind?: 'government' | 'court' | 'document' }) => {
  const Icon = kind === 'court' ? Scale : kind === 'government' ? Landmark : FileText;
  return <Icon aria-hidden="true" size={18} strokeWidth={1.7} />;
};

const setMeta = (selector: string, attribute: 'name' | 'property', value: string) => {
  const existing = document.head.querySelector<HTMLMetaElement>(selector);
  if (existing) {
    const previous = existing.getAttribute('content');
    existing.setAttribute('content', value);
    return () => {
      if (previous === null) existing.remove();
      else existing.setAttribute('content', previous);
    };
  }

  const meta = document.createElement('meta');
  meta.setAttribute(attribute, selector.match(/"([^"]+)"/)?.[1] || '');
  meta.setAttribute('content', value);
  document.head.appendChild(meta);
  return () => meta.remove();
};

const LegalPageLayout = ({ page }: LegalPageLayoutProps) => {
  useEffect(() => {
    const previousTitle = document.title;
    const previousCanonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const canonical = document.createElement('link');

    document.title = page.seo.title;

    const socialImage = new URL(page.seo.socialImage ?? page.image.src, window.location.origin).href;
    const socialImageAlt = page.seo.socialImageAlt ?? page.image.alt;

    const cleanupMeta = [
      setMeta('meta[name="description"]', 'name', page.seo.description),
      setMeta('meta[name="robots"]', 'name', page.seo.robots ?? 'index,follow'),
      setMeta('meta[property="og:type"]', 'property', page.seo.ogType ?? 'website'),
      setMeta('meta[property="og:title"]', 'property', page.seo.title),
      setMeta('meta[property="og:description"]', 'property', page.seo.description),
      setMeta('meta[property="og:locale"]', 'property', 'pt_BR'),
      setMeta('meta[property="og:url"]', 'property', new URL(page.seo.canonicalPath, window.location.origin).href),
      setMeta('meta[property="og:image"]', 'property', socialImage),
      setMeta('meta[property="og:image:alt"]', 'property', socialImageAlt),
      setMeta('meta[name="twitter:card"]', 'name', 'summary_large_image'),
      setMeta('meta[name="twitter:title"]', 'name', page.seo.title),
      setMeta('meta[name="twitter:description"]', 'name', page.seo.description),
      setMeta('meta[name="twitter:image"]', 'name', socialImage),
      setMeta('meta[name="twitter:image:alt"]', 'name', socialImageAlt),
    ];

    canonical.rel = 'canonical';
    canonical.href = new URL(page.seo.canonicalPath, window.location.origin).href;
    document.head.appendChild(canonical);

    return () => {
      document.title = previousTitle;
      canonical.remove();
      if (previousCanonical) document.head.appendChild(previousCanonical);
      cleanupMeta.forEach((cleanup) => cleanup());
    };
  }, [page.image.alt, page.image.src, page.seo.description, page.seo.ogType, page.seo.title, page.seo.canonicalPath, page.seo.socialImage, page.seo.socialImageAlt]);

  return (
    <div className="legal-page">
      <Header />
      <a className="legal-page__skip-link" href="#conteudo-juridico">
        Pular para o conteúdo
      </a>

      <main>
        <section className="legal-page__hero" aria-labelledby="legal-page-title">
          <div className="legal-page__hero-stage">
            <div
              className="legal-page__hero-media"
              style={{ backgroundImage: `url(${page.image.src})` }}
              role="img"
              aria-label={page.image.alt}
            />
            <div className="legal-page__hero-shade" aria-hidden="true" />
            <div
              className={[
                'legal-page__hero-title-content',
                page.dynamicTitle ? 'legal-page__hero-title-content--dynamic' : '',
                page.heroTitleLines && page.heroTitleLines.length >= 3 ? 'legal-page__hero-title-content--three-lines' : '',
                page.heroTitleNeedsShortTitle ? 'legal-page__hero-title-content--needs-short-title' : '',
              ].filter(Boolean).join(' ')}
            >
              <h1 id="legal-page-title" aria-label={page.title}>
                {page.heroTitleLines?.map((line, index) => <span className="legal-page__hero-title-line" aria-hidden="true" key={`${line}-${index}`}>{line}</span>) ?? page.title}
              </h1>
            </div>
          </div>
        </section>

        {page.navigation ? (
          <nav className="legal-page__context-nav" aria-label="Navegação contextual">
            <a href={page.navigation.home.href}>{page.navigation.home.label}</a>
            <span aria-hidden="true">/</span>
            <a href={page.navigation.parent.href}>{page.navigation.parent.label}</a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{page.title}</span>
          </nav>
        ) : null}

        <div id="conteudo-juridico" className="legal-page__content-shell">
          {page.sections.map((section, index) => {
            const sectionLabel = section.eyebrow ?? (index === 0 ? 'Orientação geral' : 'Direitos e situações');
            const sectionClass = [
              'legal-page__section',
              index === 1 ? 'legal-page__section--beige' : '',
              section.image ? 'legal-page__section--split' : '',
              section.image && index % 2 === 1 ? 'legal-page__section--split-reverse' : '',
            ].filter(Boolean).join(' ');

            const sectionContent = (
              <>
                <header className="legal-page__section-header">
                  <p className="legal-page__eyebrow" style={{ color: 'var(--legal-gold-dark)' }}>{sectionLabel}</p>
                  <h2 id={`legal-section-${index}`}>{section.heading}</h2>
                </header>
                <div className="legal-page__body">
                  {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                  {section.bullets ? (
                    <ul className="legal-page__list">
                      {section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                    </ul>
                  ) : null}
                </div>
              </>
            );

            return (
              <section className={sectionClass} key={section.heading} aria-labelledby={`legal-section-${index}`}>
                {section.image ? (
                  <div className="legal-page__split">
                    <div className="legal-page__split-copy">{sectionContent}</div>
                    <figure className="legal-page__split-media">
                      <img
                        src={section.image.src}
                        alt={section.image.alt}
                        loading={index === 0 ? 'eager' : 'lazy'}
                        decoding="async"
                        width="1536"
                        height="1024"
                      />
                    </figure>
                  </div>
                ) : (
                  <div className="legal-page__reading">{sectionContent}</div>
                )}
              </section>
            );
          })}

          {page.sectionAction ? (
            <div className="legal-page__section-action">
              <a className="legal-page__section-action-link" href={page.sectionAction.href}>
                {page.sectionAction.label}
              </a>
            </div>
          ) : null}

          {page.featuredPublication ? (
            <aside className="legal-page__featured-publication" aria-labelledby="legal-featured-publication-title">
              {page.featuredPublication.cover ? <img className="legal-page__featured-publication-cover" src={page.featuredPublication.cover.src} alt={page.featuredPublication.cover.alt} width="984" height="1505" loading="lazy" decoding="async" /> : null}
              <div className="legal-page__featured-publication-copy">
                <p className="legal-page__eyebrow">Leitura para famílias</p>
                <h2 id="legal-featured-publication-title">{page.featuredPublication.title}</h2>
                <p>{page.featuredPublication.description}</p>
                <p className="legal-page__featured-publication-note">Publicação informativa, disponível para leitura independente.</p>
              </div>
              <a className="legal-page__featured-publication-link" href={page.featuredPublication.href} target="_blank" rel="noopener noreferrer">
                Clique para acessar o conteúdo <ExternalLink aria-hidden="true" size={15} />
              </a>
            </aside>
          ) : null}

          {page.relatedArticleCategory ? (
            <RelatedArticles
              category={page.relatedArticleCategory}
              includeArticleIds={page.relatedArticleIds}
              excludeArticleIds={page.excludedRelatedArticleIds}
              currentRoute={page.seo.canonicalPath}
            />
          ) : null}

          <section className="legal-page__section legal-page__section--beige legal-page__section--faq" aria-labelledby="legal-faq-title">
            <div className="legal-page__reading">
              <header className="legal-page__section-header">
                <p className="legal-page__eyebrow" style={{ color: 'var(--legal-gold-dark)' }}>Perguntas frequentes</p>
                <h2 id="legal-faq-title">Dúvidas iniciais</h2>
              </header>
              <div className="legal-page__faq-list">
                {page.faq.map((item) => (
                  <details key={item.question}>
                    <summary>{item.question}</summary>
                    <p>{item.answer}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>

          <section className="legal-page__sources" aria-labelledby="legal-sources-title">
            <h2 id="legal-sources-title">Fontes oficiais para leitura</h2>
            <ul>
              {page.sources.map((source) => (
                <li key={source.url}>
                  <a className="legal-page__source" href={source.url} target="_blank" rel="noreferrer">
                    <span className="legal-page__source-icon">
                      {source.icon ? (
                        <img src={source.icon} alt="" aria-hidden="true" />
                      ) : (
                        <SourceIcon kind={source.kind} />
                      )}
                    </span>
                    <span>{source.label}</span>
                    <ExternalLink aria-hidden="true" size={15} strokeWidth={1.8} />
                  </a>
                </li>
              ))}
            </ul>
          </section>

          {page.researchReferences?.length ? (
            <section className="legal-page__sources legal-page__research-references" aria-labelledby="legal-research-title">
              <h2 id="legal-research-title">Referências jurídicas</h2>
              <p className="legal-page__research-note">Fontes efetivamente vinculadas ao conteúdo durante a pesquisa. A vinculação não substitui a revisão jurídica do artigo.</p>
              <ul>
                {page.researchReferences.map((reference) => (
                  <li key={reference.id}>
                    <details>
                      <summary className="legal-page__source">
                        <span className="legal-page__source-icon"><SourceIcon kind={reference.kind} /></span>
                        <span>{reference.label}<small>{reference.metadata}</small></span>
                        <ExternalLink aria-hidden="true" size={15} strokeWidth={1.8} />
                      </summary>
                      <div className="legal-page__research-snippets">
                        {reference.snippets.map((snippet) => (
                          <p className="legal-page__research-excerpt" key={snippet.id}>{snippet.locator}: {snippet.excerpt}</p>
                        ))}
                      </div>
                      <a href={reference.url} target="_blank" rel="noreferrer">Abrir documento oficial</a>
                    </details>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="legal-page__contact" id="atendimento" aria-labelledby="legal-contact-title">
            <div className="legal-page__contact-inner">
              <div>
                <p className="legal-page__eyebrow">Atendimento institucional</p>
                <h2 id="legal-contact-title">Converse com o escritório</h2>
                <p>
                  Apresente sua situação pelos canais humanos de contato. As informações deste site são gerais e não substituem a análise profissional do caso concreto.
                </p>
                <div className="legal-page__contact-actions">
                  <a href={siteConfig.channels.whatsapp.url} target="_blank" rel="noopener noreferrer">
                    <Phone aria-hidden="true" size={16} /> WhatsApp humano
                  </a>
                  <a href={siteConfig.channels.email.url}>
                    <Mail aria-hidden="true" size={16} /> E-mail
                  </a>
                </div>
              </div>
              <div className="legal-page__contact-details">
                <p><strong>{siteConfig.brand.lawyer}</strong></p>
                <p>{siteConfig.brand.oab}</p>
                <p><MapPin aria-hidden="true" size={15} style={{ display: 'inline', verticalAlign: '-0.15em' }} /> Atendimento presencial em {siteConfig.brand.headquarters} e online em âmbito nacional.</p>
                <p><BookOpen aria-hidden="true" size={15} style={{ display: 'inline', verticalAlign: '-0.15em' }} /> Conteúdo informativo, sujeito à análise do caso concreto.</p>
              </div>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default LegalPageLayout;
