import { ReactNode } from "react";
import { AppShellClient } from "@/components/app-shell-client";

interface AppShellProps {
  email: string | null;
  displayName: string | null;
  avatarDataUrl: string | null;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function AppShell({
  email,
  displayName,
  avatarDataUrl,
  title,
  subtitle,
  children
}: AppShellProps) {
  return (
    <AppShellClient
      email={email}
      displayName={displayName}
      avatarDataUrl={avatarDataUrl}
      title={title}
      subtitle={subtitle}
    >
      {children}
    </AppShellClient>
  );
}
