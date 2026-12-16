import Link from "next/link";
import { Wordmark } from "./Wordmark";

/**
 * Logo-only header for pages with one job (/intro, /thank-you/<offer>): the logo goes home and
 * nothing else pulls the visitor away. No menu, no links, no button. Same shell as /start's header.
 */
export function LogoHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-neutral-300 bg-neutral-100/90 backdrop-blur-md">
      <div className="measure flex items-center justify-between py-4">
        <Link href="/" aria-label="Sari Sari Design home" className="py-2">
          <Wordmark className="text-[24px] text-neutral-1000" />
        </Link>
      </div>
    </header>
  );
}
