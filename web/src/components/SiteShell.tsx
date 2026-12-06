import type { ReactNode } from "react";
import { getPublicFeed } from "@/lib/server/cached";
import { AppStateProvider } from "./AppState";
import { Navbar } from "./Navbar";
import { Footer } from "./Footer";
import { CheckoutModal } from "./pricing/CheckoutModal";
import { FavouriteTeamPrompt } from "./account/FavouriteTeamDialog";

/** Navbar + footer for pages other than the home page. */
export async function SiteShell({ children }: { children: ReactNode }) {
  const feed = await getPublicFeed();
  return (
    <AppStateProvider feed={feed}>
      <a href="#main" className="sr-only z-[100] rounded-lg bg-green px-4 py-2 font-semibold text-on-accent focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
      <Navbar />
      <main id="main" className="min-h-[70vh] pt-[68px]">{children}</main>
      <Footer />
      <CheckoutModal />
      <FavouriteTeamPrompt />
    </AppStateProvider>
  );
}
