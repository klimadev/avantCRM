"use client";
import * as React from "react";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";

export interface PageLayoutProps {
  children: React.ReactNode;
  header?: React.ReactNode;
  sidebar?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  maxWidth?: "sm" | "md" | "lg" | "xl" | "2xl" | "full";
  padding?: "none" | "sm" | "md" | "lg";
}

const maxWidthStyles = {
  sm: "max-w-3xl",
  md: "max-w-5xl",
  lg: "max-w-7xl",
  xl: "max-w-[90rem]",
  "2xl": "max-w-[100rem]",
  full: "max-w-full",
};

const paddingStyles = {
  none: "",
  sm: "p-4",
  md: "p-6",
  lg: "p-8",
};

export function PageLayout({
  children,
  header,
  sidebar,
  footer,
  className,
  maxWidth = "lg",
  padding = "md",
}: PageLayoutProps) {
  return (
    <div className={cn("flex min-h-screen flex-col bg-background min-w-0 w-full", className)}>
      {header && (
        <header className={cn("border-b bg-card/50 backdrop-blur-sm sticky top-0 z-40", paddingStyles[padding])}>
          {header}
        </header>
      )}
      <main className={cn("flex-1 flex min-w-0 w-full mx-auto", maxWidthStyles[maxWidth], paddingStyles[padding])}>
        {sidebar && (
          <aside className={cn("hidden lg:block lg:w-64 flex-shrink-0 border-r pr-6", paddingStyles[padding])}>
            {sidebar}
          </aside>
        )}
        <div className={cn("flex-1 min-w-0", sidebar && "lg:pl-6")}>{children}</div>
      </main>
      {footer && (
        <footer className={cn("border-t bg-card/50 backdrop-blur-sm", paddingStyles[padding])}>
          {footer}
        </footer>
      )}
    </div>
  );
}

export interface InboxLayoutProps {
  sidebar: React.ReactNode;
  thread: React.ReactNode;
  panel?: React.ReactNode;
  sidebarWidth?: { sm?: string; md?: string; lg?: string };
  className?: string;
}

export function InboxLayout({
  sidebar,
  thread,
  panel,
  className,
}: InboxLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const [panelOpen, setPanelOpen] = React.useState(false);

  return (
    <div className={cn("flex h-full min-h-0 flex-col overflow-hidden bg-background", className)}>
      <header className="flex h-14 items-center justify-between border-b bg-card px-4">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setSidebarOpen(true)}>
            <span className="sr-only">Abrir conversas</span>
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </Button>
          <h1 className="text-lg font-semibold">Inbox</h1>
        </div>
        <div className="flex items-center gap-2">
          {panel && (
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setPanelOpen(true)}>
              <span className="sr-only">Abrir painel</span>
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </Button>
          )}
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden relative">
        <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
          <SheetContent side="left" size="sm" className="h-full max-h-full p-0">
            <SheetHeader className="border-b p-4">
              <SheetTitle>Conversas</SheetTitle>
            </SheetHeader>
            <div className="p-4">{sidebar}</div>
          </SheetContent>
        </Sheet>

        <div className="flex-1 flex flex-col overflow-hidden lg:flex-row">
          <aside
            className={cn(
              "hidden lg:flex lg:flex-col lg:w-80 lg:flex-shrink-0 border-r bg-card overflow-hidden",
              "transition-all duration-200"
            )}
          >
            <div className="flex-1 overflow-hidden">
              <div className="p-4">{sidebar}</div>
            </div>
          </aside>

          <Separator orientation="vertical" className="hidden lg:block" />

          <section className="flex-1 flex flex-col overflow-hidden min-w-0">
            <div className="flex-1 overflow-hidden">
              <ScrollArea className="h-full">
                <div className="p-4">{thread}</div>
              </ScrollArea>
            </div>
          </section>

          {panel && (
            <>
              <Separator orientation="vertical" className="hidden lg:block" />
              <Sheet open={panelOpen} onOpenChange={setPanelOpen}>
                <SheetContent side="right" size="lg" className="h-full max-h-full p-0">
                  <SheetHeader className="border-b p-4">
                    <SheetTitle>Detalhes</SheetTitle>
                  </SheetHeader>
                  <ScrollArea className="flex-1 h-full">
                    <div className="p-4">{panel}</div>
                  </ScrollArea>
                </SheetContent>
              </Sheet>

              <aside className="hidden lg:flex lg:flex-col lg:w-80 lg:flex-shrink-0 border-l bg-card overflow-hidden">
                <div className="flex-1 overflow-hidden">
                  <ScrollArea className="h-full">
                    <div className="p-4">{panel}</div>
                  </ScrollArea>
                </div>
              </aside>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function SectionHeader({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6", className)}>
      <div>
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        {description && <p className="text-sm text-muted-foreground mt-1">{description}</p>}
      </div>
      {action && <div className="flex items-center gap-2">{action}</div>}
    </div>
  );
}

export function Card({
  children,
  className,
  header,
  footer,
  padding = "md",
}: {
  children: React.ReactNode;
  className?: string;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  padding?: "none" | "sm" | "md" | "lg";
}) {
  const paddingStyles = {
    none: "",
    sm: "p-3",
    md: "p-4",
    lg: "p-6",
  };

  return (
    <div className={cn("bg-card border border-border rounded-lg", className)}>
      {header && <div className={cn("border-b px-4 py-3", paddingStyles[padding])}>{header}</div>}
      <div className={cn(paddingStyles[padding])}>{children}</div>
      {footer && <div className={cn("border-t px-4 py-3", paddingStyles[padding])}>{footer}</div>}
    </div>
  );
}