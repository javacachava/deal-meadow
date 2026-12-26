import type { ReactNode } from 'react';
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Deal Meadow — CRM local' };
export default function Layout({children}:{children:ReactNode}) {return <html lang="en"><body>{children}</body></html>}
