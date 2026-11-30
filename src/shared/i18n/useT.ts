import { useLocale } from "next-intl";
import { asLocale } from "./config";
import { makeTranslator } from "./messages";
export function useT() { return makeTranslator(asLocale(useLocale())); }
