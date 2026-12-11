'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { InternalCommsHub } from '@/components/communications/InternalCommsHub';

function InternalCommsContent() {
  const searchParams = useSearchParams();
  const clientId = searchParams?.get('clientId');
  return <InternalCommsHub initialClientId={clientId} />;
}

export default function InternalCommsPage() {
  return (
    <Suspense fallback={null}>
      <InternalCommsContent />
    </Suspense>
  );
}
