import type { Metadata } from "next";
import { CaseStudyCard } from "@/components/CaseStudyCard";
import { FooterCta } from "@/components/FooterCta";
import { JsonLd } from "@/components/JsonLd";
import { Nav } from "@/components/Nav";
import { PageHeader } from "@/components/PageHeader";
import { Reveal } from "@/components/Reveal";
import { Section } from "@/components/Section";
import { caseStudies } from "@/content/case-studies";
import { workIndex } from "@/content/site";
import { routeMetadata } from "@/lib/metadata";

export const metadata: Metadata = routeMetadata("/work");

/** Case study index: every registered study; coming-soon ones render unlinked. */
export default function WorkIndex() {
  return (
    <>
      <JsonLd path="/work" />
      <Nav />
      <main>
        <Section className="bg-neutral-100">
          <PageHeader eyebrow={workIndex.eyebrow} title={workIndex.title} intro={workIndex.intro} />
          <Reveal stagger className="mt-16 grid grid-cols-4 gap-x-4 gap-y-14 md:grid-cols-8 lg:grid-cols-12">
            {caseStudies.map((c, i) => (
              <CaseStudyCard key={c.slug} c={c} featured={i === 0} headingLevel="h2" />
            ))}
          </Reveal>
        </Section>
      </main>
      <FooterCta />
    </>
  );
}
