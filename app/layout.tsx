import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "@/app/globals.css";

export const metadata: Metadata = {
  title: "EasyNote",
  description: "Personal CEO-style productivity app."
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="pricing-palette" suppressHydrationWarning>
        <Script id="sanitize-fdprocessedid" strategy="beforeInteractive">
          {`
            (() => {
              const strip = () => {
                try {
                  document.querySelectorAll('[fdprocessedid]').forEach((el) => {
                    el.removeAttribute('fdprocessedid');
                  });
                } catch {}
              };

              const watch = () => {
                try {
                  const observer = new MutationObserver(() => strip());
                  observer.observe(document.documentElement, {
                    attributes: true,
                    childList: true,
                    subtree: true
                  });
                  setTimeout(() => observer.disconnect(), 8000);
                } catch {}
              };

              strip();
              watch();
              document.addEventListener('DOMContentLoaded', strip, { once: true });
              window.addEventListener('load', strip, { once: true });
            })();
          `}
        </Script>
        {children}
      </body>
    </html>
  );
}
