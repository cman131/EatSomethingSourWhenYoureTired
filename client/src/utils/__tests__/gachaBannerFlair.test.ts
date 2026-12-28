import fs from 'fs';
import path from 'path';
import {
  getTitleStyle,
  getIconStyle,
  getBackdropStyle,
  getNameColorStyle,
  isPremiumBorder,
  isMidTierBorder,
} from '../flairUtils';

// Reads the server banner definitions directly so the registry and CSS cannot drift from them.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { GACHA_BANNERS } = require('../../../../server/src/data/gachaBanners');

interface BannerItem {
  name: string;
  category: string;
  tier?: string;
  value: string;
}

interface Banner {
  name: string;
  isActive?: boolean;
  items: BannerItem[];
}

const css = fs.readFileSync(path.join(__dirname, '../../styles/flair.css'), 'utf8');
const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, '');

const cssDefines = (className: string): boolean =>
  new RegExp(`\\.${className}(?![\\w-])`).test(css);

// Selector lists of every rule whose declaration block matches `declaration`; finds rules nested
// in @media blocks too.
const selectorListsWith = (source: string, declaration: RegExp): string[] =>
  Array.from(source.matchAll(/([^{}]+)\{([^{}]*)\}/g))
    .filter(match => declaration.test(match[2]))
    .map(match => match[1]);

const isListed = (selectorLists: string[], selector: string): boolean =>
  selectorLists.some(list => list.split(',').map(s => s.trim()).includes(selector));

const banners: Banner[] = GACHA_BANNERS;
const liveBanners = banners.filter(banner => banner.isActive ?? true);
const itemsIn = (category: string): Array<[string, BannerItem]> =>
  liveBanners
    .flatMap(banner => banner.items)
    .filter(item => item.category === category)
    .map((item): [string, BannerItem] => [item.name, item]);

// Like test.each, but a category with no items on any live banner simply generates no tests.
const eachItem = (
  rows: Array<[string, BannerItem]>,
  title: string,
  body: (item: BannerItem) => void,
): void => {
  rows.forEach(([name, item]) => {
    test(title.replace('%s', name), () => body(item));
  });
};

const reducedMotionNoneLists = selectorListsWith(
  cssNoComments.slice(cssNoComments.indexOf('@media (prefers-reduced-motion: reduce)')),
  /animation:\s*none/,
);
const conicLists = selectorListsWith(cssNoComments, /var\(--flair-conic\)/);
const paddingLists = selectorListsWith(cssNoComments, /padding:\s*3px/);
const flowLists = selectorListsWith(cssNoComments, /animation:\s*flair-flow/);

describe('gacha banner flair ↔ client registry ↔ flair.css', () => {
  test('there is at least one live banner to check', () => {
    expect(liveBanners.length).toBeGreaterThan(0);
  });

  eachItem(itemsIn('title'), 'title %s is registered with its tier', item => {
    const style = getTitleStyle(item.value);
    expect(style?.tier).toBe(item.tier);
    if (item.tier !== 'entry') {
      expect(cssDefines(style?.className ?? '')).toBe(true);
    }
  });

  eachItem(itemsIn('nameIcon'), 'icon %s is registered with its tier', item => {
    const style = getIconStyle(item.value);
    expect(style?.tier).toBe(item.tier);
    if (item.tier !== 'entry') {
      expect(cssDefines(style?.className ?? '')).toBe(true);
    }
  });

  eachItem(itemsIn('nameColor'), 'name color %s is registered and styled', item => {
    expect(getNameColorStyle(item.value)?.tier).toBe(item.tier);
    expect(cssDefines(item.value)).toBe(true);
  });

  eachItem(itemsIn('profileBorder'), 'border %s matches its tier and is styled', item => {
    expect(cssDefines(item.value)).toBe(true);
    expect(isPremiumBorder(item.value)).toBe(item.tier === 'premium');
    expect(isMidTierBorder(item.value)).toBe(item.tier === 'mid');
  });

  const premiumBorders = itemsIn('profileBorder').filter(([, item]) => item.tier === 'premium');
  eachItem(premiumBorders, 'premium border %s spins a ring layer and stops under reduced motion', item => {
    expect(isListed(conicLists, `.${item.value}::before`)).toBe(true);
    expect(isListed(paddingLists, `.${item.value}`)).toBe(true);
    expect(isListed(reducedMotionNoneLists, `.${item.value}::before`)).toBe(true);
  });

  eachItem(itemsIn('profileBackdrop'), 'backdrop %s is registered and styled', item => {
    expect(getBackdropStyle(item.value)?.tier).toBe(item.tier);
    expect(cssDefines(item.value)).toBe(true);
  });

  const premiumBackdrops = itemsIn('profileBackdrop').filter(([, item]) => item.tier === 'premium');
  eachItem(premiumBackdrops, 'premium backdrop %s flows and stops under reduced motion', item => {
    expect(isListed(flowLists, `.${item.value}`)).toBe(true);
    expect(isListed(reducedMotionNoneLists, `.${item.value}`)).toBe(true);
  });
});
