import '@testing-library/jest-dom/vitest';

// Prevent jsdom navigation errors from anchor clicks in export tests
const originalClick = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function click(this: HTMLAnchorElement) {
  if (this.href?.startsWith('blob:')) {
    return;
  }
  return originalClick.call(this);
};

if (!Blob.prototype.text) {
  Object.defineProperty(Blob.prototype, 'text', {
    value: function text(this: Blob): Promise<string> {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsText(this);
      });
    },
    writable: true,
    configurable: true,
  });
}

// jsdom's URL.createObjectURL is not usable in tests (jsdom >= 31 removed the
// Blob internals it relies on), so the image-export path cannot exercise the
// real implementation. Install a deterministic stub for the tests.
Object.defineProperty(globalThis.URL, 'createObjectURL', {
  value: () => 'blob:mock',
  writable: true,
  configurable: true,
});
Object.defineProperty(globalThis.URL, 'revokeObjectURL', {
  value: () => undefined,
  writable: true,
  configurable: true,
});
