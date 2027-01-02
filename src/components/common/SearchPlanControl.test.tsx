import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SearchPlanControl } from './SearchPlanControl';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

const button = (name: RegExp) => {
  const found = [...container.querySelectorAll('button')].find((b) =>
    name.test(b.getAttribute('aria-label') ?? b.textContent ?? '')
  );
  if (!found) throw new Error(`no button named ${name}`);
  return found;
};

describe('SearchPlanControl', () => {
  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('opens search from its first half and the trip planner from its second', () => {
    const onSearch = vi.fn();
    const onPlan = vi.fn();
    act(() => root.render(<SearchPlanControl onPlan={onPlan} onSearch={onSearch} />));

    act(() => button(/search\.barPlaceholderLines/).click());
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onPlan).not.toHaveBeenCalled();

    act(() => button(/search\.planJourneyShort/).click());
    expect(onPlan).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledTimes(1);
  });

  it('says what the short label stands for', () => {
    act(() => root.render(<SearchPlanControl onPlan={() => {}} onSearch={() => {}} />));
    expect(button(/search\.planJourneyShort/).textContent).toMatch(/search\.planJourney$/);
  });
});
