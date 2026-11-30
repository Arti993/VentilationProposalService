import type { Metadata } from "next";
import { translateText } from "./messages";
import type { Locale } from "./config";
export function localizedMetadata(metadata: Metadata, locale: Locale): Metadata {
  return { ...metadata, title: typeof metadata.title === "string" ? translateText(metadata.title, locale) : metadata.title,
    description: metadata.description ? translateText(metadata.description, locale) : metadata.description };
}
