import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Floor Plan Designer",
  description: "2D office building floor plan designer",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
