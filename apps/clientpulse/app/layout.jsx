import './globals.css';
import { RootClientLayout } from '@/components/layout/RootClientLayout';

export const metadata = {
  title: 'ClientPulse',
  description: 'Premium Customer Success Command Center',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
      </head>
      <body>
        <RootClientLayout>
          {children}
        </RootClientLayout>
      </body>
    </html>
  );
}
