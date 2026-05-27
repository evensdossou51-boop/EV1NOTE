"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

const PHRASE = "Welcome to EasyNote";
const WELCOME_SEEN_KEY = "easynote_welcome_seen";

export function WelcomeClient({
  nextPath,
  fastTrack = false,
  forceShow = false
}: {
  nextPath: string;
  fastTrack?: boolean;
  forceShow?: boolean;
}) {
  const router = useRouter();
  const [typedLength, setTypedLength] = useState(0);
  const [ready, setReady] = useState(false);

  const typedText = useMemo(() => PHRASE.slice(0, typedLength), [typedLength]);

  useEffect(() => {
    router.prefetch(nextPath);
  }, [nextPath, router]);

  useEffect(() => {
    if (forceShow) {
      setReady(true);
      return;
    }
    const seen = localStorage.getItem(WELCOME_SEEN_KEY);
    if (seen === "true") {
      router.replace(nextPath);
      return;
    }
    setReady(true);
  }, [nextPath, router, forceShow]);

  useEffect(() => {
    if (!ready) return;

    const charDelayMs = fastTrack ? 35 : 75;
    const exitDelayMs = fastTrack ? 300 : 1200;

    if (typedLength < PHRASE.length) {
      const timer = window.setTimeout(
        () => setTypedLength((v) => v + 1),
        charDelayMs
      );
      return () => window.clearTimeout(timer);
    }

    const goTimer = window.setTimeout(() => {
      localStorage.setItem(WELCOME_SEEN_KEY, "true");
      router.replace(nextPath);
    }, exitDelayMs);

    return () => window.clearTimeout(goTimer);
  }, [nextPath, typedLength, ready, router, fastTrack]);

  if (!ready) {
    return null;
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-4">
      <div className="flex items-center gap-4">
        <Image
          src="/easynote-logo-transparent.png"
          alt="EasyNote Logo"
          width={62}
          height={62}
          priority
        />
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
          {typedText}
          <span className="ml-1 inline-block h-9 w-[2px] animate-pulse bg-slate-800 align-middle" />
        </h1>
      </div>
    </main>
  );
}
