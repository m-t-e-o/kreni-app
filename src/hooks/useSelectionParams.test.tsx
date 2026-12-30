import { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';

import { useSelectionParams } from './useSelectionParams';

vi.mock('../utils/haptics', () => ({ hapticSelection: () => {} }));

const probe = {} as {
  navigate: ReturnType<typeof useNavigate>;
  search: string;
  selection: ReturnType<typeof useSelectionParams>;
};
let root: ReturnType<typeof createRoot>;

async function open(url: string) {
  root = createRoot(document.createElement('div'));
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={[url]}>
        <Probe />
      </MemoryRouter>
    )
  );
}

function Probe() {
  const selection = useSelectionParams();
  const navigate = useNavigate();
  const { search } = useLocation();
  useEffect(() => {
    Object.assign(probe, { navigate, search, selection });
  });
  return null;
}

afterEach(async () => act(async () => root.unmount()));

it('opens a Bajs station over its stop, and Back returns to the stop', async () => {
  await open('/?stop=42');
  await act(async () => probe.selection.selectBikeStation(7, { keepStop: true }));
  expect(probe.search).toBe('?stop=42&bajs=7');
  await act(async () => probe.navigate(-1));
  expect(probe.search).toBe('?stop=42');
});

it('drops the stop and the line when the Bajs station was picked on its own', async () => {
  await open('/?route=11&dir=B&stop=42');
  await act(async () => probe.selection.selectBikeStation(7));
  expect(probe.search).toBe('?bajs=7');
});

it.each([
  ['closing', () => probe.selection.clearStop(), ''],
  ['another stop', () => probe.selection.selectStop('43'), '?stop=43'],
  ['a line', () => probe.selection.selectRoute('11'), '?route=11&dir=A'],
])('leaves the Bajs station on %s', async (_, leave, expected) => {
  await open('/?stop=42&bajs=7');
  await act(async () => leave());
  expect(probe.search).toBe(expected);
});
