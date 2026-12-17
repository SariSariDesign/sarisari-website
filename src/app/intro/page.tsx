import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CalendlyInline } from "@/components/CalendlyInline";
import { FooterCta } from "@/components/FooterCta";
import { JsonLd } from "@/components/JsonLd";
import { LogoHeader } from "@/components/LogoHeader";
import { Marquee } from "@/components/Marquee";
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
 * Distraction-free: a logo-only header and no closing band. Booking is the primary action; a quiet
 * sentence under the calendar ("Not ready for a call? Shoot us an email…") links to the contact form.
 */
export default async function IntroPage({ searchParams }: Props) {
  const offer = resolveOffer((await searchParams)?.offer);
  return (
    <>
      <JsonLd path="/intro" />
      <LogoHeader />
      <main>
        <Section className="bg-neutral-100">
          {/* Centered and stacked: who the call is with, then what it is for. */}
          <div className="mx-auto flex flex-col items-center gap-4 text-center">
            <Image
              src={intro.host.photo}
              alt={intro.host.name}
              width={96}
              height={96}
              sizes="(min-width: 768px) 96px, 64px"
              priority
              className="size-16 rounded-full object-cover md:size-24"
            />
            <p className="ds-label text-label text-neutral-700">{intro.eyebrow}</p>
            {/*
              "Tell us what you're building," and "building, or where it's stuck." are the same
              width to within a pixel, so text-balance alone breaks before or after "building,"
              depending on the viewport. The 4px negative indent shortens the first line just
              enough that the break always lands after "building," when the title is two lines.
            */}
            <h1 className="mx-auto max-w-4xl text-balance md:-indent-1 font-brand text-display-m text-neutral-1000">
              {intro.title}
            </h1>
            <p className="mx-auto text-body text-neutral-700">{intro.subhead}</p>
          </div>

          <div className="mt-6 md:mt-10">
            {/* Keyed: a different offer is a different calendar, started from scratch. */}
            <CalendlyInline key={offer} offer={offer} />
          </div>

          {/* Secondary, after the calendar and its Calendly fallback: one quiet sentence, its link goes to the contact form. */}
          <p className="mt-6 text-center text-body-s text-neutral-700 text-pretty">
            {intro.contactLink.before}
            <Link
              href={intro.contactLink.href}
              data-track={intro.contactLink.track}
              className="underline underline-offset-2 hover:text-neutral-1000 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-300"
            >
              {intro.contactLink.label}
            </Link>
            {intro.contactLink.after}
          </p>

          <h2 id="expect-h" className="mt-12 font-brand text-display-s text-neutral-1000 md:mt-16">
            {intro.expectHeading}
          </h2>
          <ul aria-labelledby="expect-h" className="mt-6 grid grid-cols-4 gap-4 md:grid-cols-8 lg:grid-cols-12">
            {intro.expect.map((item, i) => (
              <li
                key={item.title}
                className="col-span-4 flex flex-col gap-3 rounded border border-neutral-300 bg-white p-6 md:p-8"
              >
                <span aria-hidden className="ds-label text-label text-neutral-700">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3 className="text-pretty text-heading-m text-neutral-1000">{item.title}</h3>
                <p className="text-body-s text-neutral-700">{item.body}</p>
              </li>
            ))}
          </ul>

          <h2 className="mt-12 font-brand text-display-s text-neutral-1000 md:mt-16">{intro.proofHeading}</h2>
          <Marquee items={hero.marquee.logos} className="mt-6" />
        </Section>
      </main>
      <FooterCta cta={false} />
    </>
  );
}
