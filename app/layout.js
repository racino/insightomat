import { Geist } from "next/font/google";
import "./globals.css";

const geist = Geist({
  subsets: ["latin", "latin-ext"],
  variable: "--font-geist-sans",
});

export const metadata = {
  title: { default: "Ankiety AI", template: "%s · Ankiety AI" },
  description: "Twórz ankiety, zbieraj odpowiedzi i czytaj wyniki.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="pl">
      <body className={`${geist.variable} ${geist.className} antialiased`}>{children}</body>
    </html>
  );
}
