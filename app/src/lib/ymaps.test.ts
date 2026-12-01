import assert from "node:assert/strict";
import test from "node:test";
import { getYandexMapsKey, loadYandexMaps, type YMapsApi } from "./ymaps";

interface FakeScript {
  src: string;
  async: boolean;
  onload: (() => void) | null;
  onerror: (() => void) | null;
  removed: boolean;
  remove: () => void;
}

function setupBrowserEnv(initialYmaps?: YMapsApi) {
  const scripts: FakeScript[] = [];
  const win: { ymaps?: YMapsApi } = initialYmaps ? { ymaps: initialYmaps } : {};
  const doc = {
    createElement(tag: string) {
      assert.equal(tag, "script");
      const el: FakeScript = {
        src: "",
        async: false,
        onload: null,
        onerror: null,
        removed: false,
        remove() {
          el.removed = true;
        },
      };
      return el;
    },
    head: {
      appendChild(el: FakeScript) {
        scripts.push(el);
        return el;
      },
    },
  };

  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevDocument = (globalThis as { document?: unknown }).document;
  (globalThis as { window?: unknown }).window = win;
  (globalThis as { document?: unknown }).document = doc;

  return {
    scripts,
    win,
    restore() {
      if (prevWindow === undefined) delete (globalThis as { window?: unknown }).window;
      else (globalThis as { window?: unknown }).window = prevWindow;
      if (prevDocument === undefined) delete (globalThis as { document?: unknown }).document;
      else (globalThis as { document?: unknown }).document = prevDocument;
    },
  };
}

function createFakeYmaps(): YMapsApi {
  return {
    ready(cb: () => void) {
      cb();
    },
    Map: class {} as unknown as YMapsApi["Map"],
    Placemark: class {} as unknown as YMapsApi["Placemark"],
  };
}

test("getYandexMapsKey trims env value and falls back to empty string", () => {
  const prev = process.env.NEXT_PUBLIC_YANDEX_MAPS_KEY;
  try {
    delete process.env.NEXT_PUBLIC_YANDEX_MAPS_KEY;
    assert.equal(getYandexMapsKey(), "");

    process.env.NEXT_PUBLIC_YANDEX_MAPS_KEY = "   ";
    assert.equal(getYandexMapsKey(), "");

    process.env.NEXT_PUBLIC_YANDEX_MAPS_KEY = "  test-key-123 \n";
    assert.equal(getYandexMapsKey(), "test-key-123");
  } finally {
    if (prev === undefined) delete process.env.NEXT_PUBLIC_YANDEX_MAPS_KEY;
    else process.env.NEXT_PUBLIC_YANDEX_MAPS_KEY = prev;
  }
});

test("loadYandexMaps rejects empty key without appending script", async () => {
  const env = setupBrowserEnv();
  try {
    await assert.rejects(() => loadYandexMaps("   "));
    assert.equal(env.scripts.length, 0);
  } finally {
    env.restore();
  }
});

test("loadYandexMaps encodes key in script URL, caches singleton promise, and resolves ready", async () => {
  const env = setupBrowserEnv();
  try {
    const fakeApi = createFakeYmaps();
    const p1 = loadYandexMaps("abc/123&x=1");
    const p2 = loadYandexMaps("abc/123&x=1");
    assert.equal(p1, p2);
    assert.equal(env.scripts.length, 1);
    assert.equal(
      env.scripts[0].src,
      "https://api-maps.yandex.ru/2.1/?apikey=abc%2F123%26x%3D1&lang=ru_RU"
    );
    assert.equal(env.scripts[0].async, true);

    env.win.ymaps = fakeApi;
    env.scripts[0].onload?.();

    const [api1, api2] = await Promise.all([p1, p2]);
    assert.equal(api1, fakeApi);
    assert.equal(api2, fakeApi);

    // Subsequent call after resolution reuses cached API without inserting another script.
    const api3 = await loadYandexMaps("abc/123&x=1");
    assert.equal(api3, fakeApi);
    assert.equal(env.scripts.length, 1);
  } finally {
    env.restore();
  }
});

test("loadYandexMaps resets cache on script error and timeout so retry succeeds", async () => {
  const env = setupBrowserEnv();
  try {
    // 1) Network/key script error resets cached promise
    const failed = loadYandexMaps("retry-key", 500);
    assert.equal(env.scripts.length, 1);
    env.scripts[0].onerror?.();
    await assert.rejects(() => failed);
    assert.equal(env.scripts[0].removed, true);

    // 2) Timeout resets cached promise
    const timedOut = loadYandexMaps("retry-key", 20);
    assert.equal(env.scripts.length, 2);
    await assert.rejects(() => timedOut);
    assert.equal(env.scripts[1].removed, true);

    // 3) Retry succeeds after prior failures
    const fakeApi = createFakeYmaps();
    const retry = loadYandexMaps("retry-key", 500);
    assert.equal(env.scripts.length, 3);
    env.win.ymaps = fakeApi;
    env.scripts[2].onload?.();
    assert.equal(await retry, fakeApi);
  } finally {
    env.restore();
  }
});

test("loadYandexMaps uses existing window.ymaps without adding script", async () => {
  const fakeApi = createFakeYmaps();
  const env = setupBrowserEnv(fakeApi);
  try {
    const api = await loadYandexMaps("existing-key");
    assert.equal(api, fakeApi);
    assert.equal(env.scripts.length, 0);
  } finally {
    env.restore();
  }
});
