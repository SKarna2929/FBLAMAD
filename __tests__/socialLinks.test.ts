import {
  clampText,
  inviteMessage,
  recapMessage,
  socialShareUrl,
  whatsappShareUrl,
  WHATSAPP_MAX_CHARS,
  xShareUrl,
  X_MAX_CHARS,
} from '../src/logic/socialLinks';

const decoded = (url: string) => decodeURIComponent(url.split('text=')[1]);

describe('socialLinks', () => {
  it('builds a WhatsApp click-to-chat link with the message encoded', () => {
    const url = whatsappShareUrl('Join “Rome” → code ABC 123 & go!');
    expect(url.startsWith('https://wa.me/?text=')).toBe(true);
    expect(url.slice('https://wa.me/?'.length)).not.toMatch(/[ “→]|&(?!$)/); // spaces, symbols and & are encoded
    expect(decoded(url)).toBe('Join “Rome” → code ABC 123 & go!');
  });

  it('builds an X post intent and appends cleaned hashtags', () => {
    const url = xShareUrl('Kyoto was amazing', ['TogetherWeGo', 'FBLA 2027!', '']);
    expect(url.startsWith('https://twitter.com/intent/tweet?text=')).toBe(true);
    expect(decoded(url)).toBe('Kyoto was amazing #TogetherWeGo #FBLA2027');
  });

  it('keeps X posts within 280 characters, hashtags included', () => {
    const text = decoded(xShareUrl('a'.repeat(500), ['TogetherWeGo']));
    expect(Array.from(text).length).toBeLessThanOrEqual(X_MAX_CHARS);
    expect(text.endsWith('#TogetherWeGo')).toBe(true);
    expect(text).toContain('…');
  });

  it('caps WhatsApp prefills', () => {
    expect(Array.from(decoded(whatsappShareUrl('b'.repeat(5000)))).length).toBe(WHATSAPP_MAX_CHARS);
  });

  it('never splits an emoji when trimming', () => {
    const out = clampText('🌸'.repeat(10), 5);
    expect(Array.from(out)).toHaveLength(5);
    expect(out).toBe('🌸🌸🌸🌸…');
  });

  it('collapses whitespace and rejects empty messages', () => {
    expect(clampText('  hi   there\t\t!  ', 50)).toBe('hi there !');
    expect(() => whatsappShareUrl('   ')).toThrow('Nothing to share.');
    expect(() => xShareUrl('')).toThrow('Nothing to share.');
  });

  it('routes by target', () => {
    expect(socialShareUrl('whatsapp', 'hi')).toBe('https://wa.me/?text=hi');
    expect(socialShareUrl('x', 'hi')).toBe('https://twitter.com/intent/tweet?text=hi');
  });

  it('writes the invite and recap messages', () => {
    expect(inviteMessage('Rome with the crew', 'TWG-4821')).toBe('Join my trip “Rome with the crew” on Together We Go! Open the app → Join a trip → code TWG-4821');
    expect(recapMessage({ name: 'Amalfi Coast summer', destination: 'Amalfi Coast, Italy', days: 6, photos: 1, places: 5, travelers: 5 })).toBe(
      'Amalfi Coast summer in Amalfi Coast, Italy: 6 days, 5 places, 1 photo and 5 travelers. Planned together on Together We Go.',
    );
  });
});
