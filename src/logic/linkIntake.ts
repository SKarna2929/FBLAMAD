import type { SocialPlatform } from '@/models';

/**
 * Paste-a-link intake: a TikTok or Instagram URL becomes a card in the trip's swipe deck.
 * Only https links on the platforms' own hosts are accepted — no lookalike domains, no http.
 */

const HOSTS: Record<string, SocialPlatform> = {
  'tiktok.com': 'tiktok',
  'www.tiktok.com': 'tiktok',
  'm.tiktok.com': 'tiktok',
  'vm.tiktok.com': 'tiktok',
  'vt.tiktok.com': 'tiktok',
  'instagram.com': 'instagram',
  'www.instagram.com': 'instagram',
};

export interface SocialLink {
  platform: SocialPlatform;
  url: string;
  kind: 'video' | 'reel' | 'post' | 'short';
  handle: string | null;
  id: string | null;
}

export type LinkParse = { ok: true; link: SocialLink } | { ok: false; error: string };

export function parseSocialUrl(input: string): LinkParse {
  const raw = input.trim();
  if (!raw) return { ok: false, error: 'Paste a TikTok or Instagram link.' };
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, error: 'That doesn’t look like a link.' };
  }
  if (url.protocol !== 'https:') return { ok: false, error: 'Only secure (https) links are accepted.' };
  const platform = HOSTS[url.hostname.toLowerCase()];
  if (!platform) return { ok: false, error: 'Only TikTok and Instagram links can be added.' };

  const parts = url.pathname.split('/').filter(Boolean);
  const clean = `https://${url.hostname.toLowerCase()}${url.pathname}`;

  if (platform === 'tiktok') {
    if (url.hostname.startsWith('vm.') || url.hostname.startsWith('vt.')) {
      if (!parts[0]) return { ok: false, error: 'That TikTok link is incomplete.' };
      return { ok: true, link: { platform, url: clean, kind: 'short', handle: null, id: parts[0] } };
    }
    const handle = parts[0]?.startsWith('@') ? parts[0].slice(1) : null;
    const vi = parts.indexOf('video');
    if (!handle || vi < 0 || !/^\d{5,25}$/.test(parts[vi + 1] ?? '')) {
      return { ok: false, error: 'Use a TikTok video link (tiktok.com/@name/video/…).' };
    }
    return { ok: true, link: { platform, url: clean, kind: 'video', handle, id: parts[vi + 1] } };
  }

  const kind = parts[0] === 'reel' || parts[0] === 'reels' ? 'reel' : parts[0] === 'p' ? 'post' : null;
  if (!kind || !/^[A-Za-z0-9_-]{5,40}$/.test(parts[1] ?? '')) {
    return { ok: false, error: 'Use an Instagram post or reel link (instagram.com/p/… or /reel/…).' };
  }
  return { ok: true, link: { platform, url: clean, kind, handle: null, id: parts[1] } };
}

export function defaultTitle(link: SocialLink): string {
  if (link.platform === 'tiktok') return link.handle ? `TikTok idea from @${link.handle}` : 'TikTok idea';
  return link.kind === 'reel' ? 'Instagram reel idea' : 'Instagram post idea';
}
