import type { Metadata } from "next";
import { CalendlyInline } from "@/components/CalendlyInline";
import { FooterCta } from "@/components/FooterCta";
import { JsonLd } from "@/components/JsonLd";
import { LogoHeader } from "@/components/LogoHeader";
import { Marquee } from "@/components/Marquee";
import { PageHeader } from "@/components/PageHeader";
import { Section } from "@/components/Section";
import { hero, intro } from "@/content/site";
import { resolveOffer } from "@/lib/booking";
import { routeMetadata } from "@/lib/metadata";

// One canonical, /intro, whatever the query string says.
export const metadata: Metadata = routeMetadata("/intro");

type Props = { searchParams?: Promise<Record<string, string | string[] | undefined>> };

/**
 * The on-site booking page: every general "Book a call" lands here, in the same tab.
 * `?offer=<slug>` shows that offer's calendar; anything else shows the 30-minute intro call.
 * Distraction-free: a logo-only header and no closing band, so the calendar is the one action.
 */
export default async function IntroPage({ searchParams }: Props) {
  const offer = resolveOffer((await searchParams)?.offer);
  return (
    <>
      <JsonLd path="/intro" />
      <LogoHeader />
      <main>
        <Section className="bg-neutral-100">
          <PageHeader eyebrow={intro.eyebrow} title={intro.title} intro={intro.subhead} />
          <p className="cols-8 mt-4 text-body text-neutral-700">{intro.who}</p>

          <div className="mt-10">
            {/* Keyed: a different offer is a different calendar, started from scratch. */}
            <CalendlyInline key={offer} offer={offer} />
          </div>

          <h2 id="expect-h" className="mt-16 text-heading-l text-neutral-1000">
            {intro.expectHeading}
          </h2>
          <ul aria-labelledby="expect-h" className="mt-6 grid grid-cols-4 gap-4 md:grid-cols-8 lg:grid-cols-12">
            {intro.expect.map((item, i) => (
              <li
                key={item.title}
                className="col-span-4 flex flex-col gap-3 rounded border border-neutral-300 bg-white p-8"
              >
                <span aria-hidden className="ds-label text-label text-neutral-700">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3 className="text-heading-m text-neutral-1000">{item.title}</h3>
                <p className="text-body-s text-neutral-700">{item.body}</p>
              </li>
            ))}
          </ul>

          <h2 className="mt-16 text-heading-m text-neutral-1000">{intro.proofHeading}</h2>
          <Marquee items={hero.marquee.logos} className="mt-6" />
        </Section>
      </main>
      <FooterCta cta={false} />
    </>
  );
}
