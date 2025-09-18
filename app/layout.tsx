
export const metadata = {
  title: 'WebLLM Local Chat — Next.js',
  description: 'Local-only chat using WebLLM, ported to Next.js for Vercel hosting.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
