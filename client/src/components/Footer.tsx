import { Separator } from "@/components/ui/separator";
import { Link } from "wouter";
import { siteConfig } from "@/lib/siteConfig";

const LOGO_SRC = "/lodi-logo-transparent.png";

const Footer = () => {
  return (
    <footer className="border-t border-border bg-card">
      <div className="container py-14 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-4 lg:gap-8">
          {/* Marca */}
          <div className="lg:col-span-2">
            <div className="flex items-center gap-4">
              <img
                src={LOGO_SRC}
                alt="Lodi Advocacia"
                width={330}
                height={403}
                loading="lazy"
                className="h-14 w-auto"
              />
              <div>
                <p className="font-display text-xl font-semibold text-card-foreground">{siteConfig.brand.name}</p>
                <p className="text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  {siteConfig.brand.oab}
                </p>
              </div>
            </div>

            <p className="mt-6 max-w-md text-sm leading-relaxed text-muted-foreground">
              Exercício da Advocacia nas áreas do Direito Bancário, Direito do Trabalho, Direito de Família, Direito do Consumidor, Direito Previdenciário e Direito Digital e Cibernético,
              com comunicação ética, clara e responsável.
            </p>

            <p className="mt-5 border-l-2 border-primary/60 pl-4 font-display text-lg italic text-primary">
              “Atuação ética, clara e responsável na defesa dos direitos dos cidadãos.”
            </p>
          </div>

          {/* Contato */}
          <div>
            <h4 className="text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Contato
            </h4>
            <dl className="mt-5 space-y-4 text-sm">
              <div>
                <dt className="text-muted-foreground">WhatsApp</dt>
                <dd>
                  <a className="text-card-foreground hover:text-primary" href={siteConfig.channels.whatsapp.url}>
                    {siteConfig.channels.whatsapp.display}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">E-mail</dt>
                <dd>
                  <a className="text-card-foreground hover:text-primary" href={siteConfig.channels.email.url}>
                    {siteConfig.channels.email.address}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Site</dt>
                <dd className="text-card-foreground">www.lodiadvocacia.com.br</dd>
              </div>
            </dl>
          </div>

          {/* Endereço */}
          <div>
            <h4 className="text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Endereço
            </h4>
            <dl className="mt-5 space-y-4 text-sm">
              <div>
                <dt className="text-muted-foreground">Escritório</dt>
                <dd className="leading-relaxed text-card-foreground">
                  {siteConfig.address.street}
                  <br />
                  {siteConfig.address.neighborhood}
                  <br />
                  {siteConfig.address.city}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Atendimento</dt>
                <dd className="text-card-foreground">
                  {siteConfig.address.hours.map((hour) => (
                    <span key={hour} className="block">
                      {hour}
                    </span>
                  ))}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <Separator className="my-10" />

        <div className="flex flex-col items-center justify-between gap-4 md:flex-row">
          <div className="text-center md:text-left">
            <p className="text-sm text-muted-foreground">
              © {new Date().getFullYear()} Lodi Advocacia. Todos os direitos reservados.
            </p>
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{siteConfig.brand.lawyer}</span> — {siteConfig.brand.oab}
            </p>
          </div>

          <div className="flex items-center gap-4 text-sm">
            <Link href="/privacidade" className="text-muted-foreground transition-colors duration-200 ease-institutional hover:text-primary">
              Política de Privacidade
            </Link>
            {siteConfig.channels.socialNetworks.length > 0 ? (
              <>
                <span aria-hidden="true" className="text-border">|</span>
                {siteConfig.channels.socialNetworks.map((network) => (
                  <a key={network.label} href={network.url} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-primary">
                    {network.label}
                  </a>
                ))}
              </>
            ) : null}
          </div>
        </div>

        <div className="mt-8 border-t border-border pt-6">
          <p className="text-center text-xs leading-relaxed text-muted-foreground">
            As informações deste site têm caráter informativo e não substituem a análise das circunstâncias
            concretas de uma situação jurídica. A comunicação profissional deve observar as normas aplicáveis à
            advocacia.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
