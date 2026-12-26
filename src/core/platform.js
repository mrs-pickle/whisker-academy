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

export function hideSplash(plugins, nextFrame = globalThis.requestAnimationFrame?.bind(globalThis)) {
  const splash = plugins?.SplashScreen;
  if (typeof splash?.hide !== 'function') return Promise.resolve();
  return new Promise((resolve) => {
    const hide = () => { Promise.resolve().then(() => splash.hide()).catch(() => {}).finally(() => resolve()); };
    if (typeof nextFrame === 'function') nextFrame(hide);
    else hide();
  });
}

export function touchOnly(global = globalThis) {
  try {
    return global?.matchMedia?.('(hover: none) and (pointer: coarse)')?.matches === true;
  } catch {
    return false;
  }
}

export function nativePlatform(global = globalThis) {
  if (!isNative(global)) return 'web';
  try {
    const name = global.Capacitor.getPlatform?.();
    return name === 'ios' || name === 'android' ? name : 'web';
  } catch {
    return 'web';
  }
}

export async function appVersion(plugins = nativePlugins()) {
  try {
    const info = await plugins?.App?.getInfo?.();
    const version = typeof info?.version === 'string' ? info.version.trim() : '';
    if (!version) return null;
    const build = typeof info?.build === 'string' ? info.build.trim() : '';
    return build && build !== version ? `${version} (${build})` : version;
  } catch {
    return null;
  }
}
