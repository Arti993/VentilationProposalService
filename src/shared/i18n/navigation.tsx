"use client";
import NextLink from "next/link";
import { useRouter as useNextRouter } from "next/navigation";
import { useLocale } from "next-intl";
import type { ComponentProps } from "react";
import { asLocale, localizedPath } from "./config";
export default function Link({ href, ...props }: ComponentProps<typeof NextLink>) {
  const locale = asLocale(useLocale());
  const target = typeof href === "string" ? localizedPath(href, locale) : { ...href, pathname: href.pathname ? localizedPath(href.pathname, locale) : href.pathname };
  return <NextLink href={target} {...props} />;
}
export function useRouter() {
  const router = useNextRouter(); const locale = asLocale(useLocale());
  return { ...router,
    push: (href: string, options?: Parameters<typeof router.push>[1]) => router.push(localizedPath(href, locale), options),
    replace: (href: string, options?: Parameters<typeof router.replace>[1]) => router.replace(localizedPath(href, locale), options),
    prefetch: (href: string, options?: Parameters<typeof router.prefetch>[1]) => router.prefetch(localizedPath(href, locale), options),
  };
}
