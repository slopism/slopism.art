import { Footer, Header, PageShell, ProseContainer } from "@/layout";
import { ProcessTabs } from "../ProcessTabs";

type ManifestoProcessLayoutProps = {
  activeHref: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
};

export function ManifestoProcessLayout({
  activeHref,
  title,
  subtitle,
  children,
}: ManifestoProcessLayoutProps) {
  return (
    <PageShell ambient>
      <Header />
      <ProseContainer as="section" className="pt-28 pb-8 text-center fade-up">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] text-app-subtle uppercase">
          Manifesto Process Atlas
        </p>
        <h1 className="mt-4 font-display font-bold text-[clamp(1.4rem,3.2vw,2.05rem)] tracking-[0.08em] text-app-ink">
          {title}
        </h1>
        <p className="mt-4 font-body text-[0.9375rem] leading-relaxed text-app-muted">
          {subtitle}
        </p>
        <ProcessTabs activeHref={activeHref} />
      </ProseContainer>
      <ProseContainer as="section" className="pb-16">
        {children}
      </ProseContainer>
      <Footer />
    </PageShell>
  );
}
