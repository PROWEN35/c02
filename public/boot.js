// Turns on Minimal mode before the first paint, so the animated background never flashes.
// It follows "reduce motion" in your system settings until you choose in C02's Settings.
try {
  const saved = JSON.parse(localStorage.getItem('c02-settings') || '{}');
  const minimal = typeof saved.minimal === 'boolean' ? saved.minimal : matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (minimal) document.documentElement.classList.add('minimal');
} catch {}
