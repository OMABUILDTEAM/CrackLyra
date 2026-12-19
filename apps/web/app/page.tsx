import { CareerDashboard } from "@/components/landing/CareerDashboard";
import { FeatureOverview } from "@/components/landing/FeatureOverview";
import { FinalCta } from "@/components/landing/FinalCta";
import { Footer } from "@/components/landing/Footer";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { InterviewerConnection } from "@/components/landing/InterviewerConnection";
import { MockInterviews } from "@/components/landing/MockInterviews";
import { Navbar } from "@/components/landing/Navbar";
import { ResumeIntelligence } from "@/components/landing/ResumeIntelligence";

export default function Home() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <Navbar />
      <main>
        <Hero />
        <FeatureOverview />
        <ResumeIntelligence />
        <MockInterviews />
        <InterviewerConnection />
        <CareerDashboard />
        <HowItWorks />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
}
