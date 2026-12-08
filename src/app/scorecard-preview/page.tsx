import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { ScorecardForm } from "@/components/scorecard/ScorecardForm";
import { Section } from "@/components/Section";
import { Wordmark } from "@/components/Wordmark";
import { routeMetadata } from "@/lib/metadata";

// Standalone lead-magnet page: no site nav, so nothing competes with the form.
export const metadata = routeMetadata("/scorecard-preview");

export default function ScorecardPreviewPage() {
  return (
    <>
      <JsonLd path="/scorecard-preview" />
      <main>
        <Section hug gridlines={false} className="bg-neutral-100">
          <div className="mx-auto flex max-w-[1000px] flex-col gap-10">
            <Link href="/" aria-label="Sari Sari Design home" className="w-fit">
              <Wordmark className="text-[22px] text-neutral-1000" />
            </Link>
            <ScorecardForm />
          </div>
        </Section>
      </main>
    </>
  );
}
