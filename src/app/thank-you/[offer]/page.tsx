import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingTracker } from "@/components/BookingTracker";
import { Button } from "@/components/Button";
import { FooterCta } from "@/components/FooterCta";
import { LogoHeader } from "@/components/LogoHeader";
import { PageHeader } from "@/components/PageHeader";
import { Section } from "@/components/Section";
import { publishedCaseStudies } from "@/content/case-studies";
import { thankYou } from "@/content/site";
import { isExternal } from "@/lib/links";
import { ctaTrack } from "@/lib/tracking";

type Slug = keyof typeof thankYou.offers;
type Props = { params: Promise<{ offer: string }> };

const isSlug = (s: string): s is Slug => s in thankYou.offers;

const waitRow = "flex flex-col gap-1 border-t border-neutral-300 py-4 md:flex-row md:items-baseline md:gap-6";
const waitLink =
  "shrink-0 text-body text-primary-400 underline underline-offset-4 transition-colors duration-150 ease-out hover:text-primary-500 md:w-44";

/** One static page per Calendly event type: /thank-you/design-plus, /the-audit,
 * /the-diagnostic, /the-design-partner, /call. */
export function generateStaticParams() {
  return Object.keys(thankYou.offers).map((offer) => ({ offer }));
}
export const dynamicParams = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { offer } = await params;
  const name = isSlug(offer) ? thankYou.offers[offer].name : "your call";
  return {
    title: `Booked: ${name}`,
    // Conversion pages: keep them out of search results.
    robots: { index: false, follow: false },
  };
}

/**
 * Calendly redirects here after a booking (set per event type: Booking page options →
 * Confirmation page → Redirect to an external site). GTM counts the booking as a page view
 * on /thank-you/<offer> (trigger "Page View - Thank You" → GA4 `call_booked`).
 * BookingTracker also pushes a `booking_success` dataLayer event, once per booking, so a reload,
 * back/forward or a second tab doesn't count it twice (see trackBookingOnce in lib/tracking).
 */
export default async function ThankYouPage({ params }: Props) {
  const { offer } = await params;
  if (!isSlug(offer)) notFound();
  const o = thankYou.offers[offer];
  // Published studies that have a page. Drafts never appear.
  const studies = publishedCaseStudies.filter((c) => c.page);
  return (
    <>
      {/* Logo-only header: the logo goes home; the page's own links say what to read next. */}
      <LogoHeader />
      <BookingTracker type={offer} />
      <main>
        <Section className="bg-neutral-100">
          <PageHeader eyebrow={o.name} title={thankYou.title} intro={thankYou.intro} />
          {/* Prep checklist for this call, then what to read while waiting, then the Scorecard nudge. */}
          <div className="mt-12 flex max-w-[640px] flex-col gap-4">
            <h2 className="text-heading-m text-neutral-1000">{thankYou.prepHeading}</h2>
            <ol className="flex flex-col">
              {o.prep.map((item, i) => (
                <li
                  key={item}
                  className="grid grid-cols-[1.5rem_1fr] gap-x-6 border-t border-neutral-300 py-4"
                >
                  <span className="ds-label self-center text-label text-neutral-700">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="text-body text-neutral-1000">{item}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="mt-10 flex flex-wrap items-center gap-4">
            <Button href={thankYou.work.href} track={ctaTrack("thank_you", thankYou.work.href)}>
              {thankYou.work.label}
            </Button>
            <Button
              href={thankYou.services.href}
              variant="secondary"
              track={ctaTrack("thank_you", thankYou.services.href)}
            >
              {thankYou.services.label}
            </Button>
          </div>

          <div className="mt-16 flex max-w-[640px] flex-col gap-4">
            <h2 id="wait-h" className="text-heading-m text-neutral-1000">
              {thankYou.waitHeading}
            </h2>
            <ul aria-labelledby="wait-h" className="flex flex-col">
              {studies.map((c) => (
                <li key={c.slug} className={waitRow}>
                  <Link
                    href={`/work/${c.slug}`}
                    data-track={ctaTrack("thank_you", `/work/${c.slug}`)}
                    className={waitLink}
                  >
                    {c.client}
                  </Link>
                  <span className="text-body-s text-neutral-700">{c.page?.title}</span>
                </li>
              ))}
              {thankYou.waitLinks.map((l) => (
                <li key={l.href} className={waitRow}>
                  <Link href={l.href} data-track={ctaTrack("thank_you", l.href, l.target)} className={waitLink}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-10 flex max-w-[640px] flex-col items-start gap-4">
            <p className="max-w-[56ch] text-body text-neutral-700">{thankYou.next}</p>
            <Button
              href={thankYou.scorecard.href}
              variant="ghost"
              external={isExternal(thankYou.scorecard.href)}
              track={ctaTrack("thank_you", thankYou.scorecard.href)}
            >
              {thankYou.scorecard.label}
            </Button>
          </div>
        </Section>
      </main>
      <FooterCta cta={false} />
    </>
  );
}
