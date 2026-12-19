/**
 * Parse one line of a server-sent-events stream from an OpenAI-compatible API
 * and return the text it carries, or an empty string if the line has none.
 *
 * Example line: data: {"choices":[{"delta":{"content":"Hello"}}]}
 */
export function parseSseLine(line: string): string {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:")) return "";
  const payload = trimmed.slice(5).trim();
  if (!payload || payload === "[DONE]") return "";
  try {
    const json = JSON.parse(payload);
    const delta = json && json.choices && json.choices[0] && json.choices[0].delta;
    return delta && typeof delta.content === "string" ? delta.content : "";
  } catch {
    return "";
  }
}
