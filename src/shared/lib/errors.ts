/** Сетевые ошибки браузера и ошибки чтения ответа заменяем понятным сообщением. */
export function requestErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof TypeError || error instanceof SyntaxError) return fallback;
  if(!(error instanceof Error))return fallback;
  if(/\b(?:TypeError|SyntaxError|ReferenceError|ECONNRESET|ETIMEDOUT|SQLSTATE|ZodError)\b|fetch failed|Failed to fetch|Unexpected token|invalid input syntax|Internal Server Error|POLZA_API_KEY|DATABASE_URL|\.env\.local/i.test(error.message))return fallback;
  return error.message;
}
