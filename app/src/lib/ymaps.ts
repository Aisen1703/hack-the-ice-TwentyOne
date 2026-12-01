export interface YMapsEvent {
  get: (key: string) => unknown;
}

export interface YMapsPlacemark {
  events: {
    add: (event: string, cb: (e: YMapsEvent) => void) => void;
  };
  geometry: {
    getCoordinates: () => [number, number];
    setCoordinates: (coords: [number, number]) => void;
  };
}

export interface YMapsMap {
  geoObjects: {
    add: (obj: YMapsPlacemark) => void;
    removeAll: () => void;
  };
  setCenter: (coords: [number, number], zoom?: number, options?: { duration?: number }) => void;
  events: {
    add: (event: string, cb: (e: YMapsEvent) => void) => void;
  };
  destroy: () => void;
}

export interface YMapsApi {
  ready: (cb: () => void) => void;
  Map: new (
    el: HTMLElement,
    state: { center: [number, number]; zoom: number; controls?: string[] }
  ) => YMapsMap;
  Placemark: new (
    coords: [number, number],
    properties?: Record<string, string>,
    options?: Record<string, string | boolean>
  ) => YMapsPlacemark;
}

declare global {
  interface Window {
    ymaps?: YMapsApi;
  }
}

let cachedPromise: Promise<YMapsApi> | null = null;
let cachedKey = "";

export function getYandexMapsKey(): string {
  return process.env.NEXT_PUBLIC_YANDEX_MAPS_KEY?.trim() || "";
}

export function loadYandexMaps(key: string, timeoutMs = 8000): Promise<YMapsApi> {
  const trimmedKey = key.trim();
  if (!trimmedKey) {
    return Promise.reject(new Error("Missing Yandex Maps key"));
  }
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(new Error("Browser environment required"));
  }
  if (cachedPromise && cachedKey === trimmedKey) {
    return cachedPromise;
  }

  let script: HTMLScriptElement | null = null;
  let settled = false;

  const promise = new Promise<YMapsApi>((resolve, reject) => {
    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (script) {
        script.onload = null;
        script.onerror = null;
        script.remove();
      }
      if (cachedPromise === promise) {
        cachedPromise = null;
        cachedKey = "";
      }
      reject(err);
    };

    const finishReady = (ym: YMapsApi) => {
      try {
        ym.ready(() => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(ym);
        });
      } catch (err) {
        fail(err instanceof Error ? err : new Error("Yandex Maps ready failed"));
      }
    };

    const timer = setTimeout(() => {
      fail(new Error("Yandex Maps load timeout"));
    }, timeoutMs);

    if (window.ymaps) {
      finishReady(window.ymaps);
      return;
    }

    script = document.createElement("script");
    script.src = `https://api-maps.yandex.ru/2.1/?apikey=${encodeURIComponent(trimmedKey)}&lang=ru_RU`;
    script.async = true;
    script.onload = () => {
      if (window.ymaps) {
        finishReady(window.ymaps);
      } else {
        fail(new Error("Yandex Maps object unavailable"));
      }
    };
    script.onerror = () => {
      fail(new Error("Yandex Maps script failed to load"));
    };
    document.head.appendChild(script);
  });

  cachedPromise = promise;
  cachedKey = trimmedKey;
  return promise;
}
