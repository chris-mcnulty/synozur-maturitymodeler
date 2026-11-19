import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Moon, Sun, User, LogOut, HelpCircle, BookOpen, FileText, Ticket, Bot, Mail, MoreVertical, Check, Eye, BarChart3, Languages, Shapes, Settings } from "lucide-react";
import { useTheme } from "./ThemeProvider";
import { SUPPORTED_LANGUAGES, type SupportedLocale } from "@/lib/i18n";
import { useAuth } from "@/hooks/use-auth";
import { USER_ROLES } from "@shared/constants";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import synozurLogo from '@assets/SA-Logo-Horizontal-color_1759930898755.png';
import { SynozurAppSwitcher } from "./SynozurAppSwitcher";
import { HelpChatPanel } from "./HelpChatPanel";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { useTenantBranding, useBrandingPreview } from "@/hooks/use-tenant-branding";

// Helper function to check if user has admin permissions
function isAdminUser(user: any): boolean {
  if (!user || !user.role) return false;
  // Support both new and legacy role names
  return user.role === USER_ROLES.GLOBAL_ADMIN || 
         user.role === USER_ROLES.TENANT_ADMIN ||
         user.role === 'admin'; // Legacy support
}

// Helper function to check if user can manage models
function canManageModels(user: any): boolean {
  if (!user || !user.role) return false;
  return user.role === USER_ROLES.GLOBAL_ADMIN || 
         user.role === USER_ROLES.TENANT_ADMIN || 
         user.role === USER_ROLES.TENANT_MODELER ||
         user.role === 'admin' || // Legacy support
         user.role === 'modeler'; // Legacy support
}

export function Header() {
  const { theme, setTheme, highContrast, setHighContrast } = useTheme();
  const { t, i18n } = useTranslation();
  const currentLang = (i18n.language || "en").split("-")[0] as SupportedLocale;
  const { user, logout, logoutMutation } = useAuth();
  const [, setLocation] = useLocation();
  const [showHelpChat, setShowHelpChat] = useState(false);
  const { tenant } = useTenantBranding();
  const preview = useBrandingPreview();
  const effectiveLogo = preview?.logoUrl ?? tenant?.logoUrl ?? null;
  const logoSrc = effectiveLogo || synozurLogo;
  const logoAlt = tenant?.name || "Synozur";
  const logoLink = effectiveLogo ? "/" : "https://www.synozur.com";
  const logoIsExternal = !effectiveLogo;

  const { data: whatsNewData } = useQuery<{ showModal: boolean }>({
    queryKey: ["/api/changelog/whats-new"],
    enabled: !!user,
  });
  const hasUnseenUpdates = !!whatsNewData?.showModal;

  const handleLogout = async () => {
    if (logoutMutation.isPending) return;
    await logout();
    setLocation('/');
  };

  const helpMenuItems = (
    <>
      <DropdownMenuItem asChild>
        <Link href="/help" data-testid="link-help-user-guide">
          <BookOpen className="mr-2 h-4 w-4" />
          User Guide
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <Link href="/changelog" data-testid="link-help-changelog">
          <FileText className="mr-2 h-4 w-4" />
          Changelog
          {hasUnseenUpdates && (
            <span className="ml-auto h-2 w-2 rounded-full bg-primary" />
          )}
        </Link>
      </DropdownMenuItem>
      {user && (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/support" data-testid="link-help-support">
              <Ticket className="mr-2 h-4 w-4" />
              Support Tickets
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setShowHelpChat(true)} data-testid="button-help-chat">
            <Bot className="mr-2 h-4 w-4" />
            Ask Help Assistant
          </DropdownMenuItem>
        </>
      )}
      <DropdownMenuSeparator />
      <DropdownMenuItem asChild>
        <a href="mailto:support@synozur.com" data-testid="link-help-email">
          <Mail className="mr-2 h-4 w-4" />
          Email Support
        </a>
      </DropdownMenuItem>
    </>
  );

  const displayMenuItems = (
    <>
      <DropdownMenuItem onClick={() => setTheme("light")} data-testid="button-theme-light">
        <Sun className="mr-2 h-4 w-4" />
        Light
        {theme === "light" && <Check className="ml-auto h-4 w-4" />}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => setTheme("dark")} data-testid="button-theme-dark">
        <Moon className="mr-2 h-4 w-4" />
        Dark
        {theme === "dark" && <Check className="ml-auto h-4 w-4" />}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        onClick={() => setHighContrast(!highContrast)}
        data-testid="button-toggle-high-contrast"
        aria-pressed={highContrast}
      >
        <Eye className="mr-2 h-4 w-4" />
        High Contrast
        {highContrast && <Check className="ml-auto h-4 w-4" />}
      </DropdownMenuItem>
    </>
  );

  return (
    <>
      <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto flex h-16 min-w-0 items-center justify-between gap-2 px-3 sm:px-4">
          <div className="flex min-w-0 shrink items-center gap-2 sm:gap-3">
            <SynozurAppSwitcher currentApp="orion" />
            <a
              href={logoLink}
              {...(logoIsExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="flex items-center hover-elevate transition-all rounded-lg -ml-2"
              data-testid="link-tenant-logo"
            >
              <img
                src={logoSrc}
                alt={logoAlt}
                className="h-8 w-auto max-w-[72px] object-contain sm:h-10 sm:max-w-[112px]"
              />
            </a>
            <div className="h-6 w-px bg-border"></div>
            <Link href="/" className="shrink-0 text-base font-bold text-foreground transition-colors hover:text-primary sm:text-lg">
              Orion
            </Link>
          </div>
          
          <nav className="hidden shrink-0 items-center gap-5 lg:flex xl:gap-6" aria-label="Primary navigation">
            <Link href="/" className="whitespace-nowrap text-sm font-medium transition-colors hover:text-primary" data-testid="link-home">
              {t("common.navAssessments")}
            </Link>
            <Link href="/interactives" className="whitespace-nowrap text-sm font-medium transition-colors hover:text-primary" data-testid="link-interactives">
              {t("interactives.navLabel")}
            </Link>
            <Link href="/courses" className="whitespace-nowrap text-sm font-medium transition-colors hover:text-primary" data-testid="link-courses">
              {t("common.navCourses")}
            </Link>
          </nav>

          <div className="flex min-w-0 shrink-0 items-center gap-1 sm:gap-2">
            {/* Help dropdown - hidden on small screens (collapses into overflow menu) */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Help menu"
                  data-testid="button-help-menu"
                  className="relative hidden lg:inline-flex"
                >
                  <HelpCircle className="h-5 w-5" />
                  {hasUnseenUpdates && (
                    <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary" data-testid="indicator-unseen-updates" />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {helpMenuItems}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Language switcher - hidden on small screens (collapses into overflow menu) */}
            <div className="hidden lg:inline-flex">
              <LanguageSwitcher />
            </div>

            {/* Display preferences dropdown - hidden on small screens (collapses into overflow menu) */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Display preferences"
                  data-testid="button-theme-toggle"
                  className="hover-elevate active-elevate-2 hidden lg:inline-flex"
                >
                  {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {displayMenuItems}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Compact navigation also serves tablet widths. */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="relative lg:hidden"
                  data-testid="button-mobile-overflow"
                  aria-label="More options"
                >
                  <MoreVertical className="h-5 w-5" />
                  {hasUnseenUpdates && (
                    <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary" data-testid="indicator-unseen-updates-mobile" />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuItem asChild>
                  <Link href="/" data-testid="link-assessments-overflow">{t("common.navAssessments")}</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/interactives" data-testid="link-interactives-overflow"><Shapes className="mr-2 h-4 w-4" />{t("interactives.navLabel")}</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/courses" data-testid="link-courses-overflow"><BookOpen className="mr-2 h-4 w-4" />{t("common.navCourses")}</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {displayMenuItems}
                <DropdownMenuSeparator />
                <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground flex items-center gap-2">
                  <Languages className="h-4 w-4" />
                  {t("common.language")}
                </div>
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <DropdownMenuItem
                    key={lang.code}
                    onClick={() => void i18n.changeLanguage(lang.code)}
                    data-testid={`button-language-mobile-${lang.code}`}
                  >
                    <span className="flex-1">{lang.nativeLabel}</span>
                    {currentLang === lang.code && <Check className="ml-2 h-4 w-4" />}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                {helpMenuItems}
              </DropdownMenuContent>
            </DropdownMenu>
            
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="max-w-36 gap-2 px-2 sm:max-w-48 sm:px-3" aria-label="User menu" data-testid="button-user-menu">
                    <User className="h-5 w-5" />
                    <span className="hidden max-w-32 truncate lg:inline">{user.name}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem asChild>
                    <Link href="/me" data-testid="link-profile">
                      <User className="mr-2 h-4 w-4" />
                      {t("common.profile")}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/insights" data-testid="link-insights">
                      <BarChart3 className="mr-2 h-4 w-4" />
                      {t("common.insights")}
                    </Link>
                  </DropdownMenuItem>
                  {canManageModels(user) && (
                    <DropdownMenuItem asChild>
                      <Link href="/admin" data-testid="link-admin">
                        <Settings className="mr-2 h-4 w-4" />
                        {t("common.admin")}
                      </Link>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleLogout} disabled={logoutMutation.isPending}>
                    <LogOut className="mr-2 h-4 w-4" />
                    {logoutMutation.isPending ? "Logging out..." : "Logout"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Link href="/auth">
                <Button variant="default" data-testid="button-signin">
                  Sign In
                </Button>
              </Link>
            )}
          </div>
        </div>
      </header>
      <HelpChatPanel open={showHelpChat} onClose={() => setShowHelpChat(false)} />
    </>
  );
}
