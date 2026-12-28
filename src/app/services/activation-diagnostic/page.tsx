import type { Metadata } from "next";
import { Button } from "@/components/Button";
import { ctaTrack } from "@/lib/tracking";
import { FooterCta } from "@/components/FooterCta";
import { JsonLd } from "@/components/JsonLd";
import { Nav } from "@/components/Nav";
import { OfferCards } from "@/components/OfferCards";
import { PageHeader } from "@/components/PageHeader";
import { Reveal } from "@/components/Reveal";
import { Section } from "@/components/Section";
import { SectionHeader } from "@/components/SectionHeader";
import { diagnostic } from "@/content/site";
import { isExternal } from "@/lib/links";
import { routeMetadata } from "@/lib/metadata";

export const metadata: Metadata = routeMetadata("/services/activation-diagnostic");

/**
 * The Activation Diagnostic: the ladder (Audit → Diagnostic), what you get, the 4-week
 * plan and who it fits. Replaces the retired activation-diagnostic.sarisari.design page.
 * Built from the site's existing patterns (numbered rows, bordered cards); no new tokens.
 */
export default function ActivationDiagnosticPage() {
  return (
    <>
      <JsonLd path="/services/activation-diagnostic" />
      <Nav />
      <main>
        <Section className="bg-neutral-100">
          <PageHeader eyebrow={diagnostic.eyebrow} title={diagnostic.title} intro={diagnostic.intro} />
          <Reveal className="mt-8 flex flex-wrap gap-4">
            <Button
              href={diagnostic.cta.href}
              external={isExternal(diagnostic.cta.href)}
              track={ctaTrack("diagnostic_page", diagnostic.cta.href)}
            >
              {diagnostic.cta.label}
            </Button>
            <Button
              href={diagnostic.secondary.href}
              variant="secondary"
              external={isExternal(diagnostic.secondary.href)}
              track={ctaTrack("diagnostic_page", diagnostic.secondary.href)}
            >
              {diagnostic.secondary.label}
            </Button>
          </Reveal>
          <Reveal className="mt-16">
            <OfferCards offers={diagnostic.tiers} />
          </Reveal>
        </Section>

        <Section hug aria-labelledby="diag-deliverables-h" className="bg-neutral-100 py-24">
          <SectionHeader headingId="diag-deliverables-h" headline={diagnostic.deliverablesHeading} />
          <Reveal as="ul" className="mt-12 flex flex-col border-t border-neutral-400">
            {diagnostic.deliverables.map((d, i) => (
              <li key={d.title} className="grid gap-2 border-b border-neutral-400 py-6 md:grid-cols-[4rem_1fr_2fr] md:gap-8">
                <span className="ds-label text-label text-neutral-700">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="text-heading-m text-neutral-1000">{d.title}</h3>
                <p className="text-body text-neutral-700">{d.body}</p>
              </li>
            ))}
          </Reveal>
        </Section>

        <Section hug aria-labelledby="diag-phases-h" className="bg-neutral-100 py-24">
          <SectionHeader headingId="diag-phases-h" headline={diagnostic.phasesHeading} intro={diagnostic.clockNote} />
          <Reveal as="ul" stagger className="mt-12 grid grid-cols-4 gap-4 md:grid-cols-8 lg:grid-cols-12">
            {diagnostic.phases.map((p) => (
              <li key={p.title} className="col-span-4 flex flex-col gap-4 rounded border border-neutral-300 bg-white p-8">
                <span className="ds-label text-label text-neutral-700">{p.when}</span>
                <h3 className="text-heading-m text-neutral-1000">{p.title}</h3>
                <p className="text-body-s text-neutral-700">{p.body}</p>
              </li>
            ))}
          </Reveal>
        </Section>

        <Section hug aria-labelledby="diag-fit-h" className="bg-neutral-100 py-24">
          <SectionHeader headingId="diag-fit-h" headline={diagnostic.fitHeading} />
          <div className="mt-12 grid grid-cols-4 gap-4 md:grid-cols-8 lg:grid-cols-12">
            {[diagnostic.fit.yes, diagnostic.fit.no].map((group) => (
              <Reveal key={group.label} className="col-span-4 flex flex-col gap-6 rounded border border-neutral-300 bg-white p-8 md:col-span-4 lg:col-span-6">
                <h3 className="ds-label text-label text-neutral-700">{group.label}</h3>
                <ul className="flex flex-col gap-3">
                  {group.items.map((item) => (
                    <li key={item} className="text-body text-neutral-1000">
                      {item}
                    </li>
                  ))}
                </ul>
              </Reveal>
            ))}
          </div>
        </Section>
      </main>
      <FooterCta />
    </>
  );
}
