import type { Metadata } from "next";
import { ContactForm } from "@/components/ContactForm";
import { FooterCta } from "@/components/FooterCta";
import { JsonLd } from "@/components/JsonLd";
import { Nav } from "@/components/Nav";
import { PageHeader } from "@/components/PageHeader";
import { Section } from "@/components/Section";
import { SectionHeader } from "@/components/SectionHeader";
import { BOOKING_URL, contact } from "@/content/site";
import { routeMetadata } from "@/lib/metadata";

export const metadata: Metadata = routeMetadata("/contact");

/** Primary: book a call (Calendly inline). Ghost: Say Hello form → Attio. */
export default function ContactPage() {
  return (
    <>
      <JsonLd path="/contact" />
      <Nav />
      <main>
        <Section className="bg-neutral-100">
          <PageHeader eyebrow={contact.eyebrow} title={contact.title} intro={contact.intro} />
        </Section>
        <Section aria-labelledby="book-h" className="bg-neutral-100">
          <div className="flex flex-col gap-6">
            <SectionHeader headingId="book-h" headline={contact.bookingHeading} />
            <iframe
              src={contact.bookingEmbed}
              title="Book a call with Sari Sari"
              loading="lazy"
              className="h-[720px] w-full rounded border border-neutral-300 bg-white"
            />
            <a
              href={BOOKING_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-track="contact_calendly_fallback_book_call"
              className="text-body-s text-primary-400 underline"
            >
              Calendar not loading? Open it in Calendly.
            </a>
          </div>
        </Section>
        <Section aria-labelledby="hello-h" className="bg-neutral-100">
          <SectionHeader headingId="hello-h" headline={contact.form.heading} />
          <div className="mt-10">
            <ContactForm />
          </div>
        </Section>
      </main>
      <FooterCta />
    </>
  );
}
