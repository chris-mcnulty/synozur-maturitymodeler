import { lazy, Suspense } from "react";
import { Switch, Route, useLocation } from "wouter";
import { TrafficTracker } from "@/components/TrafficTracker";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { HelmetProvider } from "react-helmet-async";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AuthProvider } from "@/hooks/use-auth";
import { ProtectedRoute } from "@/lib/protected-route";
import { Header } from "@/components/Header";
import { BrandingPreviewBanner } from "@/components/BrandingPreviewBanner";
import { useTenantBranding } from "@/hooks/use-tenant-branding";
import { WhatsNewModal } from "@/components/WhatsNewModal";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Loader2 } from "lucide-react";
import Landing from "@/pages/Landing";
import NotFound from "@/pages/not-found";
import { isFullScreenInteractivePath } from "@shared/interactives/registry";
import { InteractiveAccessGate } from "@/components/interactives/InteractiveAccessGate";

// Lazily load all non-landing pages so the initial Landing-page bundle stays small.
// Each page becomes its own JS chunk that the browser only fetches on demand.
const ModelHome = lazy(() => import("@/pages/ModelHome"));
const Assessment = lazy(() => import("@/pages/Assessment"));
const Results = lazy(() => import("@/pages/Results"));
const Profile = lazy(() => import("@/pages/Profile"));
const Insights = lazy(() => import("@/pages/Insights"));
const Admin = lazy(() => import("@/pages/Admin"));
const Auth = lazy(() => import("@/pages/Auth"));
const ForgotPassword = lazy(() => import("@/pages/ForgotPassword"));
const ResetPassword = lazy(() => import("@/pages/ResetPassword"));
const VerifyEmail = lazy(() => import("@/pages/VerifyEmail"));
const OAuthConsent = lazy(() => import("@/pages/oauth-consent"));
const CompleteProfile = lazy(() => import("@/pages/CompleteProfile"));
const UserGuide = lazy(() => import("@/pages/UserGuide"));
const Changelog = lazy(() => import("@/pages/Changelog"));
const Support = lazy(() => import("@/pages/Support"));
const Courses = lazy(() => import("@/pages/Courses"));
const CourseDetail = lazy(() => import("@/pages/CourseDetail"));
const MyCourses = lazy(() => import("@/pages/MyCourses"));
const Academies = lazy(() => import("@/pages/Academies"));
const AcademyDetail = lazy(() => import("@/pages/AcademyDetail"));
const Interactives = lazy(() => import("@/pages/Interactives"));
const AutomationRouter = lazy(() => import("@/pages/interactives/AutomationRouter"));
const JudgmentBoundary = lazy(() => import("@/pages/interactives/JudgmentBoundary"));
const AutomationRouterPresent = lazy(() => import("@/pages/interactives/AutomationRouterPresent"));
const AutomationRouterCard = lazy(() => import("@/pages/interactives/AutomationRouterCard"));

function RouteFallback() {
  return (
    <div
      className="flex items-center justify-center min-h-[60vh]"
      data-testid="route-suspense-fallback"
    >
      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
    </div>
  );
}

function BrandingApplier() {
  useTenantBranding();
  return null;
}

function Router() {
  const [location] = useLocation();
  const showHeader = location !== "/auth" && location !== "/forgot-password" && !location.startsWith("/reset-password") && location !== "/verify-email" && location !== "/oauth/consent" && location !== "/complete-profile" && !isFullScreenInteractivePath(location);

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-[9999] focus:px-4 focus:py-2 focus:bg-background focus:text-foreground focus:border focus:border-border focus:rounded-md focus:shadow-lg focus:font-medium"
        data-testid="link-skip-to-main"
      >
        Skip to main content
      </a>
      <BrandingApplier />
      <TrafficTracker />
      <BrandingPreviewBanner />
      {showHeader && <Header />}
      <main id="main-content" tabIndex={-1} className="outline-none">
        <ErrorBoundary>
          <Suspense fallback={<RouteFallback />}>
            <Switch>
              <Route path="/" component={Landing} />
              <Route path="/auth" component={Auth} />
              <Route path="/forgot-password" component={ForgotPassword} />
              <Route path="/reset-password" component={ResetPassword} />
              <Route path="/verify-email" component={VerifyEmail} />
              <Route path="/oauth/consent" component={OAuthConsent} />
              <Route path="/complete-profile" component={CompleteProfile} />
              <Route path="/help" component={UserGuide} />
              <Route path="/changelog" component={Changelog} />
              <ProtectedRoute path="/support" component={Support} />
              <Route path="/courses" component={Courses} />
              <ProtectedRoute path="/my-courses" component={MyCourses} />
              <Route path="/courses/:slug" component={CourseDetail} />
              <Route path="/academies" component={Academies} />
              <Route path="/academies/:slug" component={AcademyDetail} />
              <Route path="/interactives" component={Interactives} />
              <Route path="/finops/judgment-boundary">{() => <InteractiveAccessGate slug="judgment-boundary"><JudgmentBoundary /></InteractiveAccessGate>}</Route>
              <Route path="/interactives/automation-router">{() => <InteractiveAccessGate slug="automation-router"><AutomationRouter /></InteractiveAccessGate>}</Route>
              <Route path="/interactives/automation-router/present">{() => <InteractiveAccessGate slug="automation-router"><AutomationRouterPresent /></InteractiveAccessGate>}</Route>
              <Route path="/interactives/automation-router/card/:id">{() => <InteractiveAccessGate slug="automation-router"><AutomationRouterCard /></InteractiveAccessGate>}</Route>
              <Route path="/assessment/:assessmentId" component={Assessment} />
              <Route path="/results/:assessmentId" component={Results} />
              <ProtectedRoute path="/me" component={Profile} />
              <ProtectedRoute path="/profile" component={Profile} />
              <ProtectedRoute path="/insights" component={Insights} />
              <ProtectedRoute path="/admin" component={Admin} />
              <Route path="/:modelSlug" component={ModelHome} />
              <Route component={NotFound} />
            </Switch>
          </Suspense>
        </ErrorBoundary>
      </main>
      <WhatsNewModal />
    </>
  );
}

function App() {
  return (
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider defaultTheme="dark">
          <AuthProvider>
            <TooltipProvider>
              <Router />
              <Toaster />
            </TooltipProvider>
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </HelmetProvider>
  );
}

export default App;
