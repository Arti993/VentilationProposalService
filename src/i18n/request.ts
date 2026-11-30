import { getRequestConfig } from "next-intl/server";
import { asLocale } from "@shared/i18n/config";
export default getRequestConfig(async ({ requestLocale }) => ({ locale: asLocale(await requestLocale), messages: {}, timeZone: "UTC" }));
