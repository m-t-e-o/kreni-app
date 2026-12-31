import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { PageTracking } from './PageTracking';

const gtag = vi.fn();
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  window.gtag = gtag;
});
afterEach(() => {
  gtag.mockReset();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window, 'gtag');
});

const counted = () => gtag.mock.calls.map(([, name, params]) => [name, params.page_path]);

it('counts each later screen once, and not the stops and lines opened on the map', async () => {
  const router = createMemoryRouter([{ element: <PageTracking />, path: '*' }], {
    initialEntries: ['/'],
  });
  const root = createRoot(document.createElement('div'));
  await act(async () =>
    root.render(
      <StrictMode>
        <RouterProvider router={router} />
      </StrictMode>
    )
  );
  expect(counted()).toEqual([]);

  for (const to of ['/?stop=259_1', '/?route=11&dir=A', '/settings', '/feedback', '/']) {
    await act(async () => router.navigate(to));
  }
  expect(counted()).toEqual([
    ['page_view', '/settings'],
    ['page_view', '/feedback'],
    ['page_view', '/'],
  ]);
  await act(async () => root.unmount());
});
