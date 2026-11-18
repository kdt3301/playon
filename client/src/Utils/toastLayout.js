export function toastTop(headerBottom,viewportHeight) {
 return Math.min(Math.max(16,headerBottom+16),Math.max(16,viewportHeight-64));
}
