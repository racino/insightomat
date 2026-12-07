import { Geist } from "next/font/google";
import { LocaleProvider } from "@/components/locale";
import { BRAND_NAME } from "@/lib/config";
import { dictionaryFor, translate } from "@/lib/locale";
import { getLocale } from "@/lib/locale/server";
import "./globals.css";

const geist = Geist({
  subsets: ["latin", "latin-ext"],
  variable: "--font-geist-sans",
});

export async function generateMetadata() {
  const locale = await getLocale();
  return {
    title: { default: BRAND_NAME, template: `%s · ${BRAND_NAME}` },
    description: translate(locale, "Create surveys, collect answers and read results."),
  };
}

export default async function RootLayout({ children }) {
  const locale = await getLocale();
  return (
    <html lang={locale}>
      <body className={`${geist.variable} ${geist.className} antialiased`}>
        <LocaleProvider locale={locale} dictionary={dictionaryFor(locale)}>
          {children}
        </LocaleProvider>
      </body>
    </html>
  );
}
