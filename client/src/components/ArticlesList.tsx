import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowUpRight, Calendar, ImageOff, Scale } from "lucide-react";
import { type Article } from "@/lib/articles";
import { getPublicArticles } from "@/lib/editorialPublic";
import { useArticleImage } from "@/hooks/useArticleImage";
import { resolveEditorialArticleDestination } from "@/lib/editorialRouting";
import { formatArticleDate } from "@/lib/articleDates";

/**
 * Área de mídia padronizada: altura fixa, imagem em `object-cover` e queda
 * institucional escura com ícone discreto quando a imagem não existe ou falha.
 */
const ArticleMedia = ({ src, alt }: { src?: string; alt: string }) => {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = useArticleImage(src);
  const showFallback = !resolvedSrc || failed;

  useEffect(() => { setFailed(false); }, [src]);

  return (
    <div className="relative h-44 w-full shrink-0 overflow-hidden border-b border-border bg-muted">
      {!showFallback ? (
        <img
          src={resolvedSrc}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-500 ease-institutional group-hover:scale-105"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_50%_120%,hsl(var(--primary)/0.10),transparent_70%)]">
          {src === undefined ? (
            <Scale className="h-7 w-7 text-primary/35" aria-hidden="true" />
          ) : (
            <ImageOff className="h-7 w-7 text-muted-foreground/50" aria-hidden="true" />
          )}
        </div>
      )}
    </div>
  );
};

const ArticlesList = () => {
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadArticles();
  }, []);

  const loadArticles = async () => {
    try {
      const articlesList = await getPublicArticles();
      setArticles(articlesList.slice(0, 6));
    } catch (error) {
      console.error("Error loading articles:", error);
    } finally {
      setLoading(false);
    }
  };

  const scrollToContact = () => {
    document.getElementById("contact")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section id="articles" className="section-y scroll-mt-24">
      <div className="container">
        <header className="mx-auto mb-14 max-w-3xl text-center lg:mb-20">
          <p className="eyebrow mb-4">Publicações</p>
          <h2 className="text-3xl text-foreground sm:text-4xl lg:text-5xl">
            Artigos <span className="text-primary">recentes</span>
          </h2>
          <div className="rule-gold mx-auto mt-6" />
          <p className="mt-6 text-base text-muted-foreground lg:text-lg">
            Fique por dentro das últimas novidades e decisões do mundo jurídico.
          </p>
        </header>

        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="overflow-hidden rounded-lg border border-border bg-card">
                <div className="h-44 animate-pulse bg-muted" />
                <div className="space-y-3 p-6">
                  <div className="h-4 w-24 animate-pulse rounded-sm bg-muted" />
                  <div className="h-5 animate-pulse rounded-sm bg-muted" />
                  <div className="h-4 animate-pulse rounded-sm bg-muted" />
                  <div className="h-4 w-3/4 animate-pulse rounded-sm bg-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : articles.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-card/40 px-6 py-16 text-center">
            <p className="text-base text-muted-foreground">
              Nenhum artigo publicado ainda. Em breve teremos novos conteúdos.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {articles.map((article) => (
              (() => {
                const destination = resolveEditorialArticleDestination(article);
                const href = destination?.href;
                const card = (
                  <>
                    <ArticleMedia src={article.image_url || undefined} alt={article.title} />
                    <div className="flex flex-1 flex-col p-6">
                      <div className="mb-4 flex items-center justify-between gap-3">
                        <Badge
                          variant="outline"
                          className="rounded-sm border-border-strong bg-primary/10 px-2.5 py-1 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-primary"
                        >
                          {article.category}
                        </Badge>
                        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatArticleDate(article)}
                        </span>
                      </div>

                      <h3 className="font-display text-xl font-semibold leading-snug text-card-foreground transition-colors duration-300 ease-institutional group-hover:text-primary">
                        {article.title}
                      </h3>

                      <p className="mt-3 mb-5 line-clamp-3 flex-1 text-sm leading-relaxed text-muted-foreground">
                        {article.description}
                      </p>

                      {href ? (
                        <span className="mt-auto flex w-full items-center justify-between rounded-md border border-border-strong px-4 py-2 text-sm font-medium text-foreground transition-colors group-hover:border-primary group-hover:text-primary">
                          {article.button_text}
                          <ArrowUpRight className="h-4 w-4 transition-transform duration-300 ease-institutional group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                        </span>
                      ) : (
                        <p className="mt-auto border-t border-border pt-4 text-xs text-muted-foreground">
                          Link externo temporariamente indisponível.
                        </p>
                      )}
                    </div>
                  </>
                );

                return href ? (
                  <a
                    key={article.id}
                    href={href}
                    target={destination?.external ? '_blank' : undefined}
                    rel={destination?.external ? 'noopener noreferrer' : undefined}
                    className="group flex h-full flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm transition-all duration-300 ease-institutional hover:-translate-y-1 hover:border-border-strong hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    {card}
                  </a>
                ) : (
                  <article
                    key={article.id}
                    className="group flex h-full flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm"
                  >
                    {card}
                  </article>
                );
              })()
            ))}
          </div>
        )}

        <div className="mt-16 rounded-lg border border-border bg-card p-8 text-center shadow-md lg:mt-20 lg:p-12">
          <h3 className="font-display text-2xl font-semibold text-foreground lg:text-3xl">
            Precisa de orientação jurídica?
          </h3>
          <p className="mx-auto mt-4 max-w-2xl text-sm text-muted-foreground lg:text-base">
            Fale com o escritório para apresentar sua dúvida e receber informações sobre os próximos passos
            possíveis.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Button size="lg" onClick={scrollToContact}>
              Entrar em contato
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ArticlesList;
