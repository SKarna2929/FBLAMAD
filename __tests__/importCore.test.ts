import { BOOKING_SCHEMA, bookingPrompt, checkFetchUrl, extractPageMeta, isPrivateIp, oembedUrl, PLACE_SCHEMA, placePrompt } from '../supabase/functions/_shared/importCore';

describe('checkFetchUrl: the server only fetches public https pages', () => {
  test.each([
    'http://www.tiktok.com/@a/video/123456',
    'https://127.0.0.1/',
    'https://10.0.0.5/x',
    'https://192.168.1.4/',
    'https://169.254.169.254/latest/meta-data',
    'https://[::1]/',
    'https://localhost/',
    'https://printer.local/',
    'https://db.internal/',
    'https://user:pw@example.com/',
    'https://example.com:8443/',
    'not a url',
  ])('rejects %s', (u) => {
    expect(checkFetchUrl(u).ok).toBe(false);
  });

  test('accepts an ordinary public https link', () => {
    const r = checkFetchUrl('https://www.tiktok.com/@a/video/123456');
    expect(r.ok && r.url.hostname).toBe('www.tiktok.com');
  });
});

describe('oembedUrl', () => {
  test('TikTok and YouTube have public oEmbed; other sites none', () => {
    expect(oembedUrl(new URL('https://www.tiktok.com/@a/video/123456'))).toBe(
      'https://www.tiktok.com/oembed?url=' + encodeURIComponent('https://www.tiktok.com/@a/video/123456'),
    );
    expect(oembedUrl(new URL('https://youtu.be/abc123'))).toContain('https://www.youtube.com/oembed?format=json&url=');
    expect(oembedUrl(new URL('https://www.youtube.com/watch?v=abc'))).toContain('youtube.com/oembed');
    expect(oembedUrl(new URL('https://someblog.com/kyoto'))).toBeNull();
  });
});

describe('extractPageMeta', () => {
  const html = `<html><head><title>Plain title</title>
    <meta property="og:title" content="Best ramen in Kyoto &amp; more">
    <meta name="description" content="Menbakaichidai, the fire ramen">
    <meta property="og:image" content="https://img.example.com/a.jpg">
    <script>var secret = "do not read";</script><style>.x{}</style></head>
    <body><h1>Fire ramen</h1><p>Located in Kamigyo.</p></body></html>`;

  test('reads open-graph tags, decodes entities, strips scripts and styles', () => {
    const m = extractPageMeta(html);
    expect(m.title).toBe('Best ramen in Kyoto & more');
    expect(m.description).toBe('Menbakaichidai, the fire ramen');
    expect(m.image).toBe('https://img.example.com/a.jpg');
    expect(m.text).toContain('Located in Kamigyo.');
    expect(m.text).not.toContain('do not read');
  });

  test('caps the text at 4000 characters', () => {
    expect(extractPageMeta(`<p>${'a '.repeat(5000)}</p>`).text.length).toBeLessThanOrEqual(4000);
  });

  test('falls back to <title> and copes with nothing', () => {
    expect(extractPageMeta('<title>Only this</title>').title).toBe('Only this');
    expect(extractPageMeta('')).toEqual({ title: null, description: null, image: null, text: '' });
  });
});

describe('schemas and prompts', () => {
  const closed = (s: unknown): boolean => {
    if (!s || typeof s !== 'object') return true;
    const o = s as Record<string, unknown>;
    if (o.type === 'object' && o.additionalProperties !== false) return false;
    return Object.values(o).every((v) => (Array.isArray(v) ? v.every(closed) : closed(v)));
  };

  test('every object in both schemas is closed', () => {
    expect(closed(PLACE_SCHEMA)).toBe(true);
    expect(closed(BOOKING_SCHEMA)).toBe(true);
  });

  test('the place prompt names the trip and forbids guessing', () => {
    const p = placePrompt(
      { url: 'https://x.com', platform: 'tiktok', title: 'Fire ramen!!', description: null, author: 'foodie', text: '', image: null },
      'Kyoto, Japan',
    );
    expect(p).toContain('Kyoto, Japan');
    expect(p).toContain('Fire ramen!!');
    expect(p).toContain('If the material does not name or clearly show a specific place, return an empty list.');
  });

  test('the booking prompt gives the trip dates and forbids invention', () => {
    const p = bookingPrompt({ destination: 'Tokyo', startDate: '2027-06-12', endDate: '2027-06-18' });
    expect(p).toContain('2027-06-12');
    expect(p).toContain('2027-06-18');
    expect(p).toContain('Never invent a value');
  });
});

describe('isPrivateIp: resolved addresses are checked too', () => {
  test.each(['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.0.9', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1'])('%s is private', (ip) => {
    expect(isPrivateIp(ip)).toBe(true);
  });
  test.each(['8.8.8.8', '151.101.1.69', '2606:4700::1111'])('%s is public', (ip) => {
    expect(isPrivateIp(ip)).toBe(false);
  });
});
