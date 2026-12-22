import { useEffect, useState } from 'react';
import { type Article } from '@/lib/articles';
import { getPublicArticles, selectRelatedPublicArticles } from '@/lib/editorialPublic';
import { resolveEditorialArticleDestination } from '@/lib/editorialRouting';
import { useArticleImage } from '@/hooks/useArticleImage';

interface RelatedArticlesProps {
  category: string;
  includeArticleIds?: string[];
  excludeArticleIds?: string[];
  currentRoute?: string;
}

const RelatedArticleCard = ({ article }: { article: Article }) => {
  const destination = resolveEditorialArticleDestination(article);
  const imageSrc = useArticleImage(article.image_url);
  if (!destination) return null;

  return (
    <article className="legal-page__related-card">
      <a
        href={destination.href}
        target={destination.external ? '_blank' : undefined}
        rel={destination.external ? 'noopener noreferrer' : undefined}
        className="legal-page__related-link"
        aria-label={`Ler artigo: ${article.title}`}
      >
        {imageSrc ? <img src={imageSrc} alt={article.image_alt || article.title} loading="lazy" width="640" height="360" /> : null}
        <h3>{article.title}</h3>
        <p>{article.description}</p>
      </a>
    </article>
  );
};

/** Exibe somente artigos públicos com destino válido, sem autorreferência ou cards vazios. */
const RelatedArticles = ({
  category,
  includeArticleIds = [],
  excludeArticleIds = [],
  currentRoute,
}: RelatedArticlesProps) => {
  const [articles, setArticles] = useState<Article[]>([]);

  useEffect(() => {
    let active = true;

    void getPublicArticles().then((items) => {
      if (!active) return;

      setArticles(selectRelatedPublicArticles(items, category, includeArticleIds, excludeArticleIds, currentRoute));
    });

    return () => {
      active = false;
    };
  }, [category, currentRoute, excludeArticleIds, includeArticleIds]);

  if (articles.length === 0) return null;

  return (
    <section className="legal-page__section" aria-label="Leitura complementar">
      <div className="legal-page__related">
        <header className="legal-page__section-header">
          <p className="legal-page__eyebrow" style={{ color: 'var(--legal-gold-dark)' }}>Leitura complementar</p>
        </header>
        <div className="legal-page__related-grid">
          {articles.map((article) => <RelatedArticleCard article={article} key={article.id} />)}
        </div>
      </div>
    </section>
  );
};

export default RelatedArticles;
