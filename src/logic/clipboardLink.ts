import { parseImportUrl } from './aiImport';

const MAX_LEN = 500;

/** The copied link to offer for import, or null: one link alone, https, and not offered before. */
export function linkWorthOffering(clipboard: string, lastOffered: string | null): string | null {
  const text = clipboard.trim();
  if (!text || text.length > MAX_LEN || /\s/.test(text)) return null;
  const parsed = parseImportUrl(text);
  if (!parsed.ok) return null;
  return parsed.url === lastOffered || text === lastOffered ? null : parsed.url;
}
