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
import { diagnostic } from "@/content/site";
import { routeMetadata } from "@/lib/metadata";

export const metadata: Metadata = routeMetadata("/services/activation-diagnostic");

/** Overview of the diagnostic ladder (free scorecard → Audit → Diagnostic); buying happens in the app. */
export default function ActivationDiagnosticPage() {
  return (
    <>
      <JsonLd path="/services/activation-diagnostic" />
      <Nav />
      <main>
        <Section className="bg-neutral-100">
          <PageHeader eyebrow={diagnostic.eyebrow} title={diagnostic.title} intro={diagnostic.intro} />
          <Reveal className="mt-8">
            <Button href={diagnostic.cta.href} external track={ctaTrack("diagnostic_page", diagnostic.cta.href)}>
              {diagnostic.cta.label}
            </Button>
          </Reveal>
          <Reveal className="mt-16">
            <OfferCards offers={diagnostic.tiers} />
          </Reveal>
        </Section>
      </main>
      <FooterCta />
    </>
  );
}
