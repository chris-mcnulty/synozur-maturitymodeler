import { useEffect, useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { usePageTitle } from "@/hooks/use-page-title";
import { useRoute, useLocation } from "wouter";
import { Helmet } from "react-helmet-async";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRight, CheckCircle2, Target, TrendingUp, ArrowLeft, Sparkles, Save, Archive, Home } from "lucide-react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { DataState } from "@/components/DataState";
import type { Model, Dimension, Assessment, User } from "@shared/schema";
import openingGraphic from '@assets/generated_images/Opening_graphic_AI_transformation_bf033f89.png';
import { PrivateAccessGate } from "@/components/PrivateAccessGate";
import { getAuthoredTranslation, localizeDimension } from "@shared/model-localization";
import { useLocalizedModelContent } from "@/hooks/use-localized-model-content";
import { PUBLIC_SITE_ORIGIN } from "@shared/site";

export default function ModelHome() {
  const [, params] = useRoute("/:modelSlug");
  const [, setLocation] = useLocation();
  const modelSlug = params?.modelSlug || "";
  const { i18n } = useTranslation();
  const [isArchived, setIsArchived] = useState(false);
  const [isPrivateGated, setIsPrivateGated] = useState(false);
  const [privateModelInfo, setPrivateModelInfo] = useState<{ name?: string; description?: string } | null>(null);

  // Fetch model data from API based on modelSlug
  const { data: model, isLoading, error, isError, refetch } = useQuery<Model & { dimensions: Dimension[] }>({
    queryKey: ['/api/models', modelSlug],
    enabled: !!modelSlug,
    retry: (failureCount, error: any) => {
      if (error?.message?.includes('model_archived')) return false;
      if (error?.message?.includes('model_private_access_required')) return false;
      return failureCount < 3;
    },
  });


  // Check error type from response
  useEffect(() => {
    if (error) {
      const errorMessage = (error as any)?.message || '';
      if (errorMessage.includes('model_archived')) {
        setIsArchived(true);
      } else if (errorMessage.includes('model_private_access_required')) {
        setIsPrivateGated(true);
        // Parse model info from the JSON body embedded in the error message
        try {
          const jsonStart = errorMessage.indexOf('{');
          if (jsonStart !== -1) {
            const parsed = JSON.parse(errorMessage.slice(jsonStart));
            if (parsed?.model) {
              setPrivateModelInfo({ name: parsed.model.name, description: parsed.model.description });
            }
          }
        } catch (parseError) {
          // Embedded JSON is best-effort; we still show the gate without the model preview
          console.warn('Could not parse private-model preview info from error response:', parseError);
        }
      }
    }
  }, [error]);

  // Check if user is logged in
  const { data: user } = useQuery<User>({
    queryKey: ['/api/user'],
  });
  const { contentTranslations, isTranslating, translationError } = useLocalizedModelContent(model, i18n.language);
  const authoredTranslation = getAuthoredTranslation(contentTranslations, i18n.language);
  const displayName = authoredTranslation?.name ?? model?.name ?? "";
  const displayDescription = authoredTranslation?.description ?? model?.description ?? "";
  const respondentIntro = authoredTranslation?.introduction ?? model?.respondentContent?.introduction;
  const localizedDimensions = useMemo(
    () => model?.dimensions.map(dimension => localizeDimension(dimension, contentTranslations, i18n.language)) ?? [],
    [model, contentTranslations, i18n.language],
  );
  usePageTitle(displayName || "Model Overview");

  // Scroll to top when component mounts or model changes
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [modelSlug]);

  // Update page title when model loads
  useEffect(() => {
    if (model) {
      document.title = `${displayName} | Orion - The Synozur Alliance`;
    }
  }, [model, displayName]);

  // Create assessment mutation
  const createAssessment = useMutation({
    mutationFn: async () => {
      if (!model) throw new Error("Model not loaded");
      return apiRequest('/api/assessments', 'POST', {
        modelId: model.id,
      });
    },
    onSuccess: (assessment: Assessment) => {
      queryClient.invalidateQueries({ queryKey: ['/api/assessments'] });
      setLocation(`/assessment/${assessment.id}`);
    },
  });

  const handleStartAssessment = () => {
    createAssessment.mutate();
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col" data-testid="loading-model">
        <main className="flex-1">
          <DataState
            isLoading
            loading={
              <>
                <section className="relative min-h-[400px] flex items-center overflow-hidden bg-primary/10">
                  <div className="container relative z-10 mx-auto px-4 py-16">
                    <div className="max-w-4xl space-y-4">
                      <Skeleton className="h-6 w-24" />
                      <Skeleton className="h-12 w-3/4" />
                      <Skeleton className="h-5 w-2/3" />
                      <Skeleton className="h-5 w-1/2" />
                      <Skeleton className="h-12 w-48 mt-4" />
                    </div>
                  </div>
                </section>
                <section className="py-16">
                  <div className="container mx-auto px-4 max-w-6xl">
                    <Skeleton className="h-8 w-64 mx-auto mb-8" />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <Card key={i} className="p-6 space-y-3">
                          <Skeleton className="h-6 w-1/2" />
                          <Skeleton className="h-4 w-full" />
                          <Skeleton className="h-4 w-3/4" />
                        </Card>
                      ))}
                    </div>
                  </div>
                </section>
              </>
            }
          >
            <div />
          </DataState>
        </main>
        <Footer />
      </div>
    );
  }

  // Show archived model screen
  if (isArchived) {
    return (
      <div className="min-h-screen flex flex-col">
        <Helmet>
          <title>Assessment Unavailable | Orion - The Synozur Alliance</title>
        </Helmet>
        <main className="flex-1 flex items-center justify-center bg-gradient-to-b from-background to-muted/30">
          <div className="container mx-auto px-4 py-16">
            <Card className="max-w-lg mx-auto p-8 text-center" data-testid="card-archived-model">
              <div className="flex justify-center mb-6">
                <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center">
                  <Archive className="h-10 w-10 text-muted-foreground" />
                </div>
              </div>
              <h1 className="text-2xl font-bold mb-3" data-testid="text-archived-title">
                Assessment No Longer Available
              </h1>
              <p className="text-muted-foreground mb-6" data-testid="text-archived-message">
                This assessment has been archived and is no longer accepting new responses. 
                Please explore our other available assessments to find insights that can help guide your journey.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <Button onClick={() => setLocation('/')} data-testid="button-browse-assessments">
                  <Home className="mr-2 h-4 w-4" />
                  Browse Assessments
                </Button>
                <Button variant="outline" onClick={() => window.history.back()} data-testid="button-go-back">
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Go Back
                </Button>
              </div>
            </Card>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // Show private model access gate
  if (isPrivateGated) {
    return (
      <div className="min-h-screen flex flex-col">
        <Helmet>
          <title>{privateModelInfo?.name ? `${privateModelInfo.name} - Access Required` : "Access Required"} | Orion</title>
        </Helmet>
        <main className="flex-1 container mx-auto px-4">
          <PrivateAccessGate
            modelSlug={modelSlug}
            modelNameFallback={privateModelInfo?.name}
            modelDescFallback={privateModelInfo?.description}
          />
        </main>
        <Footer />
      </div>
    );
  }

  if (!model) {
    const hasGenericError = isError && !isArchived && !isPrivateGated;
    return (
      <div className="min-h-screen flex flex-col">
        <main className="flex-1 flex items-center justify-center">
          <div className="container mx-auto px-4 max-w-md">
            <DataState
              isError={hasGenericError}
              error={error as Error | null}
              onRetry={() => refetch()}
              isEmpty={!hasGenericError}
              emptyTitle="Model not found"
              emptyDescription="We couldn't find this assessment. It may have been removed or the link may be incorrect."
              errorTitle="We couldn't load this assessment"
            >
              <div />
            </DataState>
            <div className="flex justify-center mt-4">
              <Button onClick={() => setLocation('/')} data-testid="button-back-assessments">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Assessments
              </Button>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (isTranslating || translationError) {
    return (
      <div className="min-h-screen flex flex-col">
        <main className="flex-1 flex items-center justify-center p-4">
          <Card className="max-w-lg p-8 text-center space-y-4">
            <h1 className="text-2xl font-bold">{isTranslating ? "Preparing your translated assessment" : "Translation unavailable"}</h1>
            <p className="text-muted-foreground">
              {isTranslating
                ? "We are preparing this assessment in your selected language."
                : "This assessment could not be translated in the selected language. English has not been substituted."}
            </p>
            {translationError && <p className="text-sm text-destructive">{translationError.message}</p>}
            <Button onClick={() => i18n.changeLanguage("en")}>Use English</Button>
          </Card>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Helmet>
        <title>{displayName} | Orion - The Synozur Alliance</title>
        <meta name="description" content={displayDescription} />
        
        {/* Open Graph / Facebook */}
        <meta property="og:type" content="website" />
        <meta property="og:url" content={`${PUBLIC_SITE_ORIGIN}/${model.slug}`} />
        <meta property="og:title" content={`${displayName} | Orion - The Synozur Alliance`} />
        <meta property="og:description" content={displayDescription} />
        <meta property="og:image" content={`${PUBLIC_SITE_ORIGIN}/og-image.jpg`} />
        <meta property="og:image:width" content="1024" />
        <meta property="og:image:height" content="1024" />
        
        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:url" content={`${PUBLIC_SITE_ORIGIN}/${model.slug}`} />
        <meta name="twitter:title" content={`${displayName} | Orion - The Synozur Alliance`} />
        <meta name="twitter:description" content={displayDescription} />
        <meta name="twitter:image" content={`${PUBLIC_SITE_ORIGIN}/og-image.jpg`} />
      </Helmet>
      
      <main className="flex-1">
        <section className="relative min-h-[400px] flex items-center overflow-hidden bg-primary">
          <div className="absolute inset-0 z-0">
            <img 
              src={model.imageUrl || openingGraphic}
              alt={displayName}
              className="w-full h-full object-cover opacity-20"
            />
          </div>
          
          <div className="container relative z-10 mx-auto px-4 py-16">
            <div className="max-w-4xl">
              <div className="flex flex-wrap gap-2 mb-4">
                <Badge variant="secondary">
                  Version {model.version || '1.0.0'}
                </Badge>
                {model.modelClass === 'individual' && (
                  <Badge 
                    className="bg-white/90 text-primary border-white/20"
                    data-testid="badge-individual-launch"
                  >
                    Individual
                  </Badge>
                )}
              </div>
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-white mb-4" data-testid="text-model-title">
                {displayName}
              </h1>
              <p className="text-lg md:text-xl text-white/90 mb-8 max-w-2xl" data-testid="text-model-description">
                {displayDescription}
              </p>
              <div className="flex flex-wrap gap-4">
                <Button 
                  size="lg" 
                  className="bg-white text-primary hover:bg-white/90 border-2 border-white"
                  onClick={handleStartAssessment}
                  disabled={createAssessment.isPending}
                  data-testid="button-start-assessment"
                >
                  {createAssessment.isPending ? 'Creating...' : 'Start Assessment'}
                  <ArrowRight className="ml-2 h-5 w-5" />
                </Button>
                <div className="flex items-center gap-2 text-white/90">
                  <Target className="h-5 w-5" />
                  <span>{model.estimatedTime || '15-20 minutes'}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="py-16 bg-muted/30">
          <div className="container mx-auto px-4">
            <div className="max-w-6xl mx-auto">
              {/* Gentle nudge for anonymous users */}
              {!user && (
                <Alert className="mb-8 bg-gradient-to-r from-primary/5 to-secondary/5 border-primary/20" data-testid="alert-signup-nudge">
                  <Sparkles className="h-5 w-5 text-primary" />
                  <AlertDescription className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex-1">
                      <p className="font-medium mb-1">Get personalized insights and save your progress</p>
                      <p className="text-sm text-muted-foreground">
                        Create a free account to unlock AI-powered recommendations and save your assessment results
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => setLocation(`/auth?redirect=/${modelSlug}`)}
                        data-testid="button-signup-nudge"
                      >
                        Sign Up Free
                      </Button>
                      <Button 
                        variant="ghost" 
                        size="sm"
                        onClick={() => setLocation(`/auth?redirect=/${modelSlug}`)}
                        data-testid="button-login-nudge"
                      >
                        Log In
                      </Button>
                    </div>
                  </AlertDescription>
                </Alert>
              )}
              {respondentIntro && (
                <Card className="mb-8 p-6 whitespace-pre-line text-muted-foreground" data-testid="model-respondent-introduction">
                  {respondentIntro}
                </Card>
              )}
              
              <h2 className="text-3xl font-bold mb-8 text-center">Assessment Dimensions</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {localizedDimensions.map((dimension, index) => (
                  <Card key={dimension.id} className="p-6 hover-elevate transition-all" data-testid={`dimension-card-${index}`}>
                    <h3 className="text-xl font-bold mb-2 flex items-center gap-2">
                      <CheckCircle2 className="h-5 w-5 text-primary" />
                      {dimension.label}
                    </h3>
                    <p className="text-muted-foreground">{dimension.description || `Evaluate your ${dimension.label.toLowerCase()} capabilities`}</p>
                  </Card>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="py-16">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto text-center">
              <h2 className="text-3xl font-bold mb-6">What You'll Receive</h2>
              <ul className="space-y-4 text-left max-w-2xl mx-auto mb-8">
                <li className="flex items-start gap-3" data-testid="benefit-0">
                  <CheckCircle2 className="h-6 w-6 text-primary flex-shrink-0 mt-0.5" />
                  <span className="text-lg">Comprehensive assessment of your maturity level</span>
                </li>
                <li className="flex items-start gap-3" data-testid="benefit-1">
                  <CheckCircle2 className="h-6 w-6 text-primary flex-shrink-0 mt-0.5" />
                  <span className="text-lg">Benchmarking against industry peers</span>
                </li>
                
                <li className="mt-6 mb-2">
                  <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide pl-9">WITH FREE REGISTRATION:</h3>
                </li>
                
                <li className="flex items-start gap-3" data-testid="benefit-2">
                  <CheckCircle2 className="h-6 w-6 text-primary flex-shrink-0 mt-0.5" />
                  <span className="text-lg">Personalized roadmap and recommendations</span>
                </li>
                <li className="flex items-start gap-3" data-testid="benefit-3">
                  <CheckCircle2 className="h-6 w-6 text-primary flex-shrink-0 mt-0.5" />
                  <span className="text-lg">Executive-ready PDF report</span>
                </li>
                <li className="flex items-start gap-3" data-testid="benefit-4">
                  <CheckCircle2 className="h-6 w-6 text-primary flex-shrink-0 mt-0.5" />
                  <span className="text-lg">Save and compare assessments over time</span>
                </li>
              </ul>
              <Button 
                size="lg" 
                className="mt-4" 
                onClick={handleStartAssessment}
                disabled={createAssessment.isPending}
                data-testid="button-get-started"
              >
                Get Started
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </div>
          </div>
        </section>

        <section className="py-16 bg-primary text-white">
          <div className="container mx-auto px-4 text-center">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">Ready to Begin?</h2>
            <p className="text-lg text-white/90 mb-8 max-w-2xl mx-auto">
              Take the first step toward excellence. Complete your assessment in {model.estimatedTime || '15-20 minutes'}.
            </p>
            <Button 
              size="lg" 
              className="bg-white text-primary hover:bg-white/90 border-2 border-white"
              onClick={handleStartAssessment}
              disabled={createAssessment.isPending}
              data-testid="button-cta-start"
            >
              Start Your Assessment
              <ArrowRight className="ml-2 h-5 w-5" />
            </Button>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}