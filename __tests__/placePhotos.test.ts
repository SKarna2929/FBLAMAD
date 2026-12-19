import type { Attraction, PlaceSuggestion, WikiPage } from '../src/logic/places';
import { attachTourismImages, attachWikiImages, attractionsFromPages, bundledKeyFor, isPlacePhoto } from '../src/logic/places';
import { findPlacePhoto, PhotoDeps } from '../src/services/placePhotoService';
import { covers, tripCover } from '../src/theme/images';

/**
 * Every photo of a place must show that place. A Rome trip never shows Kyoto, a country never shows
 * its flag, and when no real photo exists the app shows no photo rather than another city's.
 */

const FLAG = 'https://upload.wikimedia.org/wikipedia/en/thumb/9/9e/Flag_of_Japan.svg/250px-Flag_of_Japan.svg.png';
const KIYOMIZU = 'https://upload.wikimedia.org/wikipedia/commons/thumb/k/Kiyomizu.jpg/640px-Kiyomizu.jpg';

function place(over: Partial<PlaceSuggestion> = {}): PlaceSuggestion {
  return { id: 'p', name: 'Japan', subtitle: 'Country', country: 'Japan', kind: 'country', lat: 36, lng: 138, imageUrl: null, wikiTitle: null, source: 'online', ...over };
}

describe('what counts as a photo of a place', () => {
  test('flags, maps, coats of arms and satellite pictures are never used', () => {
    expect(isPlacePhoto(FLAG)).toBe(false);
    expect(isPlacePhoto('https://upload.wikimedia.org/x/Portugal_Static_Map.png')).toBe(false);
    expect(isPlacePhoto('https://upload.wikimedia.org/x/Pat_map.PNG')).toBe(false);
    expect(isPlacePhoto('https://upload.wikimedia.org/x/Satellite_image_of_Japan_in_May_2003.jpg')).toBe(false);
    expect(isPlacePhoto('https://upload.wikimedia.org/x/Brazil_topo.jpg')).toBe(false);
    expect(isPlacePhoto('https://upload.wikimedia.org/x/Bali_in_Indonesia_(special_marker).svg/320px-x.png')).toBe(false);
    expect(isPlacePhoto('https://upload.wikimedia.org/x/960px-California_comparison.png')).toBe(false);
  });

  test('a real photo is used', () => {
    expect(isPlacePhoto('https://upload.wikimedia.org/x/Colosseo_2020.jpg')).toBe(true);
    expect(isPlacePhoto(KIYOMIZU)).toBe(true);
  });

  test('a country whose Wikipedia image is its flag gets no photo from it, but keeps its article', () => {
    const [out] = attachWikiImages([place()], [{ title: 'Japan', thumbnail: { source: FLAG } }]);
    expect(out.imageUrl).toBeNull();
    expect(out.wikiTitle).toBe('Japan');
  });

  test('countries and regions fall back to their "Tourism in" article photo', () => {
    const [out] = attachTourismImages([place({ wikiTitle: 'Japan' })], [{ title: 'Tourism in Japan', thumbnail: { source: KIYOMIZU } }]);
    expect(out.imageUrl).toBe(KIYOMIZU);
  });

  test('a "Tourism in" article that redirects to a bigger place is not used (Bali is not all of Indonesia)', () => {
    const [out] = attachTourismImages(
      [place({ name: 'Bali', kind: 'island', wikiTitle: 'Bali' })],
      [{ title: 'Tourism in Indonesia', thumbnail: { source: 'https://x/PIAYNEMO.jpg' } }],
      [{ from: 'Tourism in Bali', to: 'Tourism in Indonesia' }],
    );
    expect(out.imageUrl).toBeNull();
  });

  test('a sight whose Wikipedia image is a map keeps no photo', () => {
    const [a] = attractionsFromPages(
      [{ title: 'Fushimi Inari-taisha', description: 'Shinto shrine in Kyoto, Japan', thumbnail: { source: 'https://upload.wikimedia.org/x/Fushimi_location_map.svg/300px-x.png' }, coordinates: [{ lat: 34.967, lon: 135.773 }], index: 1 }],
      { lat: 35.01, lng: 135.77 },
      'Kyoto',
    );
    expect(a.imageUrl).toBeNull();
  });
});

describe('the bundled photos belong to one place each', () => {
  test('Rome in another country is not Rome, Italy', () => {
    expect(bundledKeyFor('Rome', 'Italy')).toBe('rome');
    expect(bundledKeyFor('Rome', 'United States')).toBe('other');
    expect(bundledKeyFor('Kyoto', 'Japan')).toBe('kyoto');
    expect(bundledKeyFor('Male', 'Maldives')).toBe('maldives');
  });
});

describe('a trip’s cover', () => {
  const base = { coverKey: 'kyoto' as const, coverUrl: null, destinationKey: 'other' as const };

  test('a trip to a bundled destination shows that destination, whatever cover key it saved', () => {
    expect(tripCover({ ...base, destinationKey: 'rome' })).toBe(covers.rome);
  });

  test('any other trip never borrows a bundled city’s photo', () => {
    expect(tripCover(base)).toBeNull();
  });

  test('a saved real photo is shown; a saved flag is not', () => {
    expect(tripCover({ ...base, coverUrl: KIYOMIZU })).toEqual({ uri: KIYOMIZU });
    expect(tripCover({ ...base, coverUrl: FLAG })).toBeNull();
  });
});

describe('finding a photo for a chosen place', () => {
  const attraction = (imageUrl: string | null): Attraction => ({
    title: 'Tanah Lot',
    description: 'Temple',
    category: 'sight',
    emoji: '',
    estCostCents: 0,
    costModel: 'perPerson',
    durationMin: 60,
    location: { name: 'Tanah Lot', lat: -8.62, lng: 115.09 },
    tags: [],
    imageUrl,
  });

  function deps(pages: Record<string, WikiPage>, nearby: Attraction[] = []): PhotoDeps & { asked: string[] } {
    const asked: string[] = [];
    return {
      asked,
      pages: async (titles) => {
        asked.push(...titles);
        return { pages: titles.map((t) => pages[t]).filter(Boolean) };
      },
      nearby: async () => nearby,
    };
  }

  test('uses the place’s own Wikipedia photo when it is a real one', async () => {
    const d = deps({ Lisbon: { title: 'Lisbon', thumbnail: { source: 'https://x/Lisbon.jpg' }, coordinates: [{ lat: 38.72, lon: -9.14 }] } });
    expect(await findPlacePhoto({ name: 'Lisbon', country: 'Portugal', kind: 'city', lat: 38.72, lng: -9.14 }, d)).toBe('https://x/Lisbon.jpg');
  });

  test('a country with a flag gets its tourism photo instead', async () => {
    const d = deps({ Japan: { title: 'Japan', thumbnail: { source: FLAG } }, 'Tourism in Japan': { title: 'Tourism in Japan', thumbnail: { source: KIYOMIZU } } });
    expect(await findPlacePhoto({ name: 'Japan', country: 'Japan', kind: 'country', lat: 36, lng: 138 }, d)).toBe(KIYOMIZU);
  });

  test('with no photo of its own, uses the best-known sight there', async () => {
    const d = deps({ Bali: { title: 'Bali', thumbnail: { source: 'https://x/Bali_in_Indonesia.svg/320px-x.png' }, coordinates: [{ lat: -8.4, lon: 115.2 }] } }, [attraction(null), attraction('https://x/Tanah_Lot.jpg')]);
    expect(await findPlacePhoto({ name: 'Bali', country: 'Indonesia', kind: 'island', lat: -8.4, lng: 115.2 }, d)).toBe('https://x/Tanah_Lot.jpg');
  });

  test('a same-named place far away is not used', async () => {
    const d = deps({ Paris: { title: 'Paris', thumbnail: { source: 'https://x/Eiffel.jpg' }, coordinates: [{ lat: 48.85, lon: 2.35 }] } });
    expect(await findPlacePhoto({ name: 'Paris', country: 'United States', kind: 'town', lat: 33.66, lng: -95.55 }, d)).toBeNull();
  });

  test('nothing real found means no photo at all', async () => {
    expect(await findPlacePhoto({ name: 'Nowhere', country: null, kind: 'town', lat: 1, lng: 1 }, deps({}))).toBeNull();
  });
});
