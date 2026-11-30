import { getLocale } from "next-intl/server";
import { asLocale } from "./config";
import { makeTranslator } from "./messages";
export async function getTranslator() { return makeTranslator(asLocale(await getLocale())); }
