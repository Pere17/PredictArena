import { AppStateProvider } from "@/components/AppState";
import { Navbar } from "@/components/Navbar";
import { Hero } from "@/components/Hero";
import { SportsSection } from "@/components/SportsSection";
import { PredictionsHub } from "@/components/predictions/PredictionsHub";
import { NewsSection } from "@/components/news/NewsSection";
import { InsightCharts } from "@/components/InsightCharts";
import { About } from "@/components/About";
import { Simulator } from "@/components/Simulator";
import { WhyUs } from "@/components/WhyUs";
import { Pricing } from "@/components/pricing/Pricing";
import { CheckoutModal } from "@/components/pricing/CheckoutModal";
import { FavouriteTeamPrompt } from "@/components/account/FavouriteTeamDialog";
import { FinalCTA, Footer } from "@/components/Footer";
import { getPublicFeed } from "@/lib/server/cached";

export default async function Home() {
  const feed = await getPublicFeed();
  return (
    <AppStateProvider feed={feed}>
      <a href="#predictions" className="sr-only z-[100] rounded-lg bg-green px-4 py-2 font-semibold text-on-accent focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to predictions</a>
      <Navbar />
      <main>
        <Hero />
        <SportsSection />
        <PredictionsHub />
        <NewsSection />
        {/* Phones get these on their own pages (/insights, /about, /aviator) to keep the home page short. */}
        <div className="hidden md:block">
          <InsightCharts />
          <About />
          <Simulator />
          <WhyUs />
        </div>
        <Pricing />
        <FinalCTA />
      </main>
      <Footer />
      <CheckoutModal />
      <FavouriteTeamPrompt />
    </AppStateProvider>
  );
}
