import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../dist/prod/components/statistics.js', import.meta.url), 'utf8');

function runStatistics(values, { reduced = false } = {}) {
  const observed = [];
  const elements = values.map((text) => ({
    textContent: text,
    childNodes: [{ nodeType: 3, data: text }],
    hasAttribute: () => false,
  }));
  const context = {
    matchMedia: () => ({ matches: reduced, addEventListener() {} }),
    document: {
      querySelectorAll: (selector) => {
        assert.equal(selector, '[data-statistics] [data-statistic-value]');
        return elements;
      },
      fonts: { ready: Promise.resolve(), addEventListener() {} },
    },
    Element: { prototype: { animate() {} } },
    IntersectionObserver: class {
      observe(element) {
        observed.push(element.textContent);
      }
      unobserve() {}
      disconnect() {}
    },
    window: { addEventListener() {} },
  };
  vm.runInNewContext(source, context);
  return observed;
}

test('statistics observes integer, decimal, percentage, and plus-suffixed values', () => {
  const observed = runStatistics(['99.55', '89', '46%', '40+', '150', 'N/A', 'Top 10']);
  assert.deepEqual(observed, ['99.55', '89', '46%', '40+', '150']);
});

test('statistics skips observing when reduced motion is preferred', () => {
  const observed = runStatistics(['99.55', '40+'], { reduced: true });
  assert.deepEqual(observed, []);
});
