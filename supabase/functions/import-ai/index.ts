// Atlas AI import. Reads a shared link (for places) or a reservation confirmation (for flights and
// stays) with Claude and returns structured JSON. The app validates everything and the user confirms
// every addition. Signed-in users only, 30 imports per user per day. Nothing sent here is stored.
//
// Secrets (Supabase dashboard → Edge Functions → Secrets): ANTHROPIC_API_KEY.
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by the platform; the
// service role is used only here, on the server, to count the caller's imports.
import Anthropic from 'npm:@anthropic-ai/sdk@1.23.0';
import { createClient } from 'npm:@supabase/supabase-js@2.120.1';

import {
  BOOKING_SCHEMA,
  bookingPrompt,
  checkFetchUrl,
  extractPageMeta,
  isPrivateIp,
  type LinkMaterial,
  oembedUrl,
  PLACE_SCHEMA,
  placePrompt,
  platformOf,
} from '../_shared/importCore.ts';

const MODEL = 'claude-opus-5-5';
const DAILY_LIMIT = 30;
const PAGE_LIMIT = 512 * 1024;
const IMAGE_LIMIT = 5 * 1024 * 1024;
const UPLOAD_LIMIT = 8 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 5000;
const UA = 'Mozilla/5.0 (compatible; AtlasTripImport/1.0; +https://github.com/SKarna2929/FBLAMAD)';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

/** Refuses hostnames that resolve to private or loopback addresses (DNS rebinding). */
async function assertPublicHost(host: string): Promise<void> {
  const answers: string[] = [];
  for (const type of ['A', 'AAAA'] as const) {
    try {
      answers.push(...(await Deno.resolveDns(host, type)));
    } catch {
      // No record of this type.
    }
  }
  if (answers.length === 0 || answers.some(isPrivateIp)) throw new HttpError(400, 'That link can’t be imported.');
}

/** GET with manual, re-checked redirects, a timeout and a size cap. */
async function safeFetch(raw: string, limit: number, accept: string): Promise<{ bytes: Uint8Array; type: string; finalUrl: string }> {
  let current = raw;
  for (let hop = 0; hop <= 3; hop++) {
    const checked = checkFetchUrl(current);
    if (!checked.ok) throw new HttpError(400, checked.error);
    await assertPublicHost(checked.url.hostname);
    const res = await fetch(checked.url, {
      redirect: 'manual',
      headers: { 'User-Agent': UA, Accept: accept, 'Accept-Language': 'en' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get('location');
      await res.body?.cancel();
      if (!next) break;
      current = new URL(next, checked.url).toString();
      continue;
    }
    if (!res.ok || !res.body) {
      await res.body?.cancel();
      throw new HttpError(502, 'Couldn’t open that link.');
    }
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let at = 0;
    for (const c of chunks) {
      bytes.set(c, at);
      at += c.length;
    }
    return { bytes, type: res.headers.get('content-type') ?? '', finalUrl: checked.url.toString() };
  }
  throw new HttpError(502, 'That link redirects too many times.');
}

async function gatherLink(raw: string): Promise<LinkMaterial> {
  const checked = checkFetchUrl(raw);
  if (!checked.ok) throw new HttpError(400, checked.error);
  const material: LinkMaterial = { url: checked.url.toString(), platform: platformOf(checked.url), title: null, description: null, author: null, text: '', image: null };

  const oembed = oembedUrl(checked.url);
  if (oembed) {
    try {
      const { bytes } = await safeFetch(oembed, 64 * 1024, 'application/json');
      const o = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
      material.title = typeof o.title === 'string' ? o.title : null;
      material.author = typeof o.author_name === 'string' ? o.author_name : null;
      material.image = typeof o.thumbnail_url === 'string' ? o.thumbnail_url : null;
    } catch {
      // Fall through to the page itself.
    }
  }
  try {
    const page = await safeFetch(material.url, PAGE_LIMIT, 'text/html');
    if (page.type.includes('html')) {
      const m = extractPageMeta(new TextDecoder().decode(page.bytes));
      material.title ??= m.title;
      material.description = m.description;
      material.image ??= m.image;
      material.text = m.text;
      material.platform = platformOf(new URL(page.finalUrl));
    }
  } catch (e) {
    if (!material.title) throw e;
  }
  return material;
}

async function imageBlock(url: string | null): Promise<Anthropic.Beta.BetaImageBlockParam | null> {
  if (!url) return null;
  try {
    const img = await safeFetch(url, IMAGE_LIMIT, 'image/*');
    const type = img.type.split(';')[0].trim();
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(type)) return null;
    return { type: 'image', source: { type: 'base64', media_type: type as 'image/jpeg', data: toBase64(img.bytes) } };
  } catch {
    return null;
  }
}

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

const b64Size = (b64: string) => Math.floor((b64.length * 3) / 4);

async function ask(client: Anthropic, content: Anthropic.Beta.BetaContentBlockParam[], schema: unknown): Promise<unknown> {
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
    messages: [{ role: 'user', content }],
  } as unknown as Anthropic.Beta.MessageCreateParamsNonStreaming);
  if (response.stop_reason === 'refusal') throw new HttpError(502, 'Couldn’t read that one.');
  const text = response.content.find((b) => b.type === 'text');
  if (!text || text.type !== 'text') throw new HttpError(502, 'Couldn’t read that one.');
  return JSON.parse(text.text);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'POST only.' });
  try {
    const auth = req.headers.get('Authorization') ?? '';
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: auth } },
    });
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return json(401, { error: 'Sign in to import.' });

    const key = Deno.env.get('ANTHROPIC_API_KEY');
    if (!key) {
      console.error('import-ai: ANTHROPIC_API_KEY is not set');
      return json(503, { error: 'AI import isn’t set up on the server yet.' });
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || (body.kind !== 'link' && body.kind !== 'booking')) return json(400, { error: 'Nothing to import.' });
    const destination = typeof body.destination === 'string' ? body.destination.slice(0, 120) : 'the destination';

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: count, error: capError } = await admin.rpc('bump_ai_import', { p_uid: userData.user.id, p_limit: DAILY_LIMIT });
    if (capError) throw capError;
    if (typeof count === 'number' && count > DAILY_LIMIT) return json(429, { error: `Daily import limit reached (${DAILY_LIMIT}). Try again tomorrow.` });

    const client = new Anthropic({ apiKey: key });

    if (body.kind === 'link') {
      if (typeof body.url !== 'string') return json(400, { error: 'Paste a link.' });
      const material = await gatherLink(body.url);
      const cover = await imageBlock(material.image);
      const result = await ask(client, [...(cover ? [cover] : []), { type: 'text', text: placePrompt(material, destination) }], PLACE_SCHEMA);
      return json(200, { ...(result as object), material: { title: material.title, image: material.image, platform: material.platform } });
    }

    const trip = {
      destination,
      startDate: typeof body.startDate === 'string' ? body.startDate.slice(0, 10) : '',
      endDate: typeof body.endDate === 'string' ? body.endDate.slice(0, 10) : '',
    };
    const content: Anthropic.Beta.BetaContentBlockParam[] = [];
    const image = body.image as { mediaType?: string; data?: string } | undefined;
    const pdf = body.pdf as { data?: string } | undefined;
    if (typeof body.text === 'string' && body.text.trim()) {
      if (body.text.length > 60000) return json(400, { error: 'That’s too much text. Paste just the confirmation part.' });
      content.push({ type: 'text', text: `<confirmation>\n${body.text}\n</confirmation>` });
    } else if (image?.data && ['image/jpeg', 'image/png', 'image/webp'].includes(image.mediaType ?? '')) {
      if (b64Size(image.data) > UPLOAD_LIMIT) return json(400, { error: 'That image is too large.' });
      content.push({ type: 'image', source: { type: 'base64', media_type: image.mediaType as 'image/jpeg', data: image.data } });
    } else if (pdf?.data) {
      if (b64Size(pdf.data) > UPLOAD_LIMIT) return json(400, { error: 'That PDF is too large (8 MB max).' });
      content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdf.data } });
    } else {
      return json(400, { error: 'Paste a confirmation, or pick a screenshot or PDF.' });
    }
    content.push({ type: 'text', text: bookingPrompt(trip) });
    return json(200, await ask(client, content, BOOKING_SCHEMA));
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.message });
    console.error('import-ai failed', e instanceof Error ? e.message : e);
    return json(502, { error: 'Import didn’t work this time. Try again.' });
  }
});
