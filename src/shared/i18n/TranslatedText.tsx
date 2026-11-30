import type { ReactNode } from "react";
import { useT } from "./useT";
export function TranslatedText({ value }: { value: ReactNode }) { const t = useT(); return t(value); }
