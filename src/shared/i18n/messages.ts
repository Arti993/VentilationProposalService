import translations from "./en.json" with { type: "json" };
import type { Locale } from "./config.ts";
const messages: Record<string, string> = translations;
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const patterns = Object.entries(messages).filter(([source]) => /\{\d+\}/.test(source)).map(([source, target]) => ({
  source, target,
  regex: new RegExp("^" + source.split(/(\{\d+\})/).map(part => /^\{\d+\}$/.test(part) ? "([\\s\\S]*?)" : escape(part)).join("") + "$"),
  slots: [...source.matchAll(/\{(\d+)\}/g)].map(match => Number(match[1])),
}));
const literalPieces = Object.entries(messages).filter(([part]) => part.length > 5 && !/\{\d+\}/.test(part)).sort((a,b) => b[0].length-a[0].length);
export function translateText(source: string, locale: Locale, values?: readonly unknown[]): string {
  if (locale === "ru") return values ? source.replace(/\{(\d+)\}/g, (_,i) => String(values[Number(i)] ?? "")) : source;
  const trimmed = source.trim();
  if (!/[А-Яа-яЁё]/.test(source) && messages[trimmed] === undefined && !values) return source;
  let result = messages[trimmed];
  if (result === undefined && !values) {
    for (const pattern of patterns) {
      const match = pattern.regex.exec(trimmed);
      if (!match) continue;
      const parts: string[] = [];
      pattern.slots.forEach((slot,i) => { parts[slot] = match[i+1]!; });
      result = pattern.target.replace(/\{(\d+)\}/g, (_,i) => parts[Number(i)] ?? "");
      break;
    }
  }
  if (result === undefined) {
    // Long error messages are sometimes assembled from several complete sentences.
    const pieces = trimmed.split(/(?<=[.!?])\s+/);
    if (pieces.length > 1 && pieces.some(piece => messages[piece] !== undefined)) result = pieces.map(piece => messages[piece] ?? piece).join(" ");
  }
  if (result === undefined) {
    let composed = trimmed;
    for (const [part, target] of literalPieces) {
      if (composed.includes(part)) composed = composed.split(part).join(target);
    }
    if (composed !== trimmed) result = composed;
  }
  if (result === undefined) return source;
  if (values) result = result.replace(/\{(\d+)\}/g, (_,i) => String(values[Number(i)] ?? ""));
  return source.slice(0, source.length-source.trimStart().length) + result + source.slice(source.trimEnd().length);
}
export function makeTranslator(locale: Locale) {
  const t = <T>(value: T, values?: readonly unknown[]): T => (typeof value === "string" ? translateText(value, locale, values) : value) as T;
  return Object.assign(t, { locale });
}
