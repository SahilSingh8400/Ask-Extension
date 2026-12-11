// Suppress non-fatal PDF.js spec warnings in worker threads so Extension Errors stays clean.
const originalWarn = console.warn.bind(console);
console.warn = (...args) => {
  if (typeof args[0] === 'string' && args[0].startsWith('Warning: ')) {
    return;
  }
  originalWarn(...args);
};

await import('./vendor/pdf.worker.min.mjs');
