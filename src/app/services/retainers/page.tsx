import type { Metadata } from "next";
import { FooterCta } from "@/components/FooterCta";
import { JsonLd } from "@/components/JsonLd";
import { Nav } from "@/components/Nav";
import { PageHeader } from "@/components/PageHeader";
import { Reveal } from "@/components/Reveal";
import { RetainerPanel } from "@/components/RetainerPanel";
import { Section } from "@/components/Section";
import { retainers } from "@/content/site";
import { routeMetadata } from "@/lib/metadata";

export const metadata: Metadata = routeMetadata("/services/retainers");

/** The Design Partner retainer, one RetainerPanel per tier. */
export default function RetainersPage() {
  return (
    <>
      <JsonLd path="/services/retainers" />
      <Nav />
      <main>
        <Section className="bg-neutral-100">
          <PageHeader eyebrow={retainers.eyebrow} title={retainers.title} intro={retainers.intro} />
          <div className="mt-16 flex flex-col gap-8">
            {retainers.tiers.map((t) => (
              <Reveal key={t.name}>
                <RetainerPanel retainer={t} />
              </Reveal>
            ))}
          </div>
        </Section>
      </main>
      <FooterCta />
    </>
  );
}
