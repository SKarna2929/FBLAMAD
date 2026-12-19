import { linkWorthOffering } from '@/logic/clipboardLink';

describe('linkWorthOffering: offer a copied link once', () => {
  test('a copied import link is offered', () => {
    expect(linkWorthOffering('  https://www.tiktok.com/@a/video/1234567 ', null)).toBe('https://www.tiktok.com/@a/video/1234567');
  });
  test('the same link is not offered twice', () => {
    expect(linkWorthOffering('https://www.tiktok.com/@a/video/1234567', 'https://www.tiktok.com/@a/video/1234567')).toBeNull();
  });
  test('ordinary text, http links, and long pastes are ignored', () => {
    expect(linkWorthOffering('see you at 7', null)).toBeNull();
    expect(linkWorthOffering('http://blog.com/x', null)).toBeNull();
    expect(linkWorthOffering('https://a.com/x and more words', null)).toBeNull();
    expect(linkWorthOffering(`https://a.com/${'x'.repeat(600)}`, null)).toBeNull();
    expect(linkWorthOffering('', null)).toBeNull();
  });
});
