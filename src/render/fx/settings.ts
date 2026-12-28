let screenShakeEnabled = true;
let cartoonSplatsEnabled = true;
let reducedMotionEnabled = false;
let reduceFlashesEnabled = false;

export function setScreenShake(enabled: boolean) {
  screenShakeEnabled = enabled;
}

export function isScreenShakeEnabled(): boolean {
  return screenShakeEnabled;
}

export function setCartoonSplats(enabled: boolean) {
  cartoonSplatsEnabled = enabled;
}

export function isCartoonSplatsEnabled(): boolean {
  return cartoonSplatsEnabled;
}

export function setReducedMotion(enabled: boolean) {
  reducedMotionEnabled = enabled;
}

export function isReducedMotionEnabled(): boolean {
  return reducedMotionEnabled;
}

export function setReduceFlashes(enabled: boolean) {
  reduceFlashesEnabled = enabled;
}

export function isReduceFlashesEnabled(): boolean {
  return reduceFlashesEnabled;
}
