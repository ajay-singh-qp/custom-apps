'use client';

import React from 'react';
import { useRouter, usePathname, useSearchParams, useParams as useNextParams } from 'next/navigation';
import NextLink from 'next/link';

export function useNavigate() {
  const router = useRouter();
  return React.useCallback(
    (to, options) => {
      if (typeof to === 'number') {
        if (to === -1) {
          if (typeof window !== 'undefined') window.history.back();
        }
        return;
      }
      if (options?.replace) {
        router.replace(to);
      } else {
        router.push(to);
      }
    },
    [router]
  );
}

export function useLocation() {
  const pathname = usePathname() || '/';
  const searchParams = useSearchParams();
  const search = searchParams ? `?${searchParams.toString()}` : '';
  const hash = typeof window !== 'undefined' ? window.location.hash : '';

  return {
    pathname,
    search,
    hash,
    state: null
  };
}

export function useParams() {
  return useNextParams() || {};
}

export function Link({ to, href, children, ...props }) {
  const destination = to || href || '#';
  return (
    <NextLink href={destination} {...props}>
      {children}
    </NextLink>
  );
}

export function NavLink({ to, href, className, children, ...props }) {
  const pathname = usePathname() || '/';
  const destination = to || href || '#';
  const isActive = pathname === destination;
  const computedClass = typeof className === 'function' ? className({ isActive }) : className;

  return (
    <NextLink href={destination} className={computedClass} {...props}>
      {children}
    </NextLink>
  );
}

export function Navigate({ to, replace }) {
  const router = useRouter();
  React.useEffect(() => {
    if (replace) {
      router.replace(to);
    } else {
      router.push(to);
    }
  }, [router, to, replace]);

  return null;
}

export function Outlet() {
  return null;
}
