export function isNative(global = globalThis) {
  try {
    return global?.Capacitor?.isNativePlatform?.() === true;
  } catch {
    return false;
  }
}

export function nativePlugins(global = globalThis) {
  return global?.Capacitor?.Plugins ?? null;
}
