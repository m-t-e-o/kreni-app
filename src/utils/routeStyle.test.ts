import { afterEach, describe, expect, it } from 'vitest';

import { resolveColor, routeBadgeColor, routeSoftColor, routeTypeColor } from './routeStyle';

describe('mode colours', () => {
  it('follow the route type, with night lines on their own shade', () => {
    expect(routeTypeColor(0)).toBe('var(--mode-tram)');
    expect(routeTypeColor(3)).toBe('var(--mode-bus)');
    expect(routeTypeColor(null)).toBe('var(--mode-mixed)');
    expect(routeBadgeColor({ shortName: '6', type: 0 })).toBe('var(--mode-tram)');
    expect(routeBadgeColor({ shortName: '31', type: 0 })).toBe('var(--mode-night)');
    expect(routeSoftColor({ shortName: '109', type: 3 })).toBe('var(--mode-bus-soft)');
  });
});

describe('resolveColor', () => {
  const root = document.documentElement;
  afterEach(() => root.removeAttribute('style'));

  it('looks a variable up as it is now', () => {
    root.style.setProperty('--mode-tram', ' #112233');
    expect(resolveColor('var(--mode-tram)')).toBe('#112233');
    root.style.setProperty('--mode-tram', '#ddeeff');
    expect(resolveColor('var(--mode-tram)')).toBe('#ddeeff');
  });

  it('passes other colours through', () => {
    expect(resolveColor('#123456')).toBe('#123456');
  });
});
