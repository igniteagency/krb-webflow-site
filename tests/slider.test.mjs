import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../dist/prod/components/slider.js', import.meta.url), 'utf8');

function createSlide(duration) {
  const attrs = new Map();
  return {
    dataset: duration === undefined ? {} : { sliderSlideDuration: String(duration) },
    setAttribute(name, value) {
      attrs.set(name, String(value));
    },
    removeAttribute(name) {
      attrs.delete(name);
    },
    getAttribute(name) {
      return attrs.get(name) ?? null;
    },
  };
}

function runSlider({ slideCount = 3, slideDurations = [], reducedMotion = false } = {}) {
  const styles = new Map();
  const paginationEl = {
    style: {
      setProperty(name, value) {
        styles.set(name, String(value));
      },
      getPropertyValue(name) {
        return styles.get(name) ?? '';
      },
    },
  };
  const slides = Array.from({ length: slideCount }, (_, i) => createSlide(slideDurations[i]));
  const swiperEl = {};
  const swiperWrapperEl = {};
  const component = {
    dataset: {},
    querySelector(selector) {
      if (selector === '.swiper') return swiperEl;
      if (selector === '.swiper-wrapper') return swiperWrapperEl;
      if (selector === '[data-slider-el="pagination"]') return paginationEl;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === '.swiper-slide') return slides;
      return [];
    },
  };

  const createdSwipers = [];
  const mqListeners = [];
  const mq = {
    matches: reducedMotion,
    addEventListener(type, listener) {
      if (type === 'change') mqListeners.push(listener);
    },
  };

  class MockSwiper {
    constructor(el, options) {
      this.el = el;
      this.options = options;
      this.params = { autoplay: options.autoplay ? { ...options.autoplay, enabled: true } : false };
      this.destroyed = false;
      this.autoplay = {
        running: Boolean(options.autoplay),
        paused: false,
        start: () => {
          this.autoplay.running = true;
          this.autoplay.paused = false;
          options.on?.autoplayStart?.(this);
        },
        stop: () => {
          this.autoplay.running = false;
          options.on?.autoplayStop?.(this);
        },
      };
      createdSwipers.push(this);
    }
  }

  const context = {
    console,
    Swiper: MockSwiper,
    window: {
      matchMedia: () => mq,
    },
    document: {
      readyState: 'complete',
      addEventListener() {},
      querySelector(selector) {
        return selector === '[data-slider-el="component"]' ? component : null;
      },
      querySelectorAll(selector) {
        return selector === '[data-slider-el="component"]' ? [component] : [];
      },
    },
  };

  vm.runInNewContext(source, context);
  return {
    swiper: createdSwipers[0],
    slides,
    paginationEl,
    styles,
    triggerReducedMotion(matches) {
      mq.matches = matches;
      mqListeners.forEach((fn) => fn({ matches }));
    },
  };
}

test('renderBullet adds accessible aria-label for each slide', () => {
  const { swiper } = runSlider();
  assert.equal(
    swiper.options.pagination.renderBullet(0, 'slider_pagination-bullet'),
    '<button type="button" class="slider_pagination-bullet" aria-label="Go to slide 1"></button>'
  );
  assert.equal(
    swiper.options.pagination.renderBullet(2, 'slider_pagination-bullet is-active'),
    '<button type="button" class="slider_pagination-bullet is-active" aria-label="Go to slide 3"></button>'
  );
});

test('autoplayTimeLeft maps remaining percentage to clamped --progress and resets cleanly across transitions', () => {
  const { swiper, styles } = runSlider({ slideDurations: [6000, 3000, 3000] });
  assert.equal(styles.get('--progress'), '0');
  assert.equal(swiper.options.autoplay.delay, 3000);
  assert.equal(swiper.options.autoplay.disableOnInteraction, false);
  assert.equal(swiper.options.autoplay.waitForTransition, false);

  // Normal countdown: percentage goes 1 -> 0, --progress goes 0 -> 1
  swiper.options.on.autoplayTimeLeft(swiper, 2250, 0.75);
  assert.equal(styles.get('--progress'), '0.25');

  swiper.options.on.autoplayTimeLeft(swiper, 600, 0.2);
  assert.equal(styles.get('--progress'), '0.8');

  // Clamping out-of-range and non-finite values
  swiper.options.on.autoplayTimeLeft(swiper, -50, -0.05);
  assert.equal(styles.get('--progress'), '1');
  swiper.options.on.autoplayTimeLeft(swiper, 3500, 1.15);
  assert.equal(styles.get('--progress'), '0');
  swiper.options.on.autoplayTimeLeft(swiper, Number.NaN, Number.NaN);
  assert.equal(styles.get('--progress'), '0');

  // During crossfade transition, stale paused ticks (e.g. mixed slide durations) stay at 0
  swiper.options.on.slideChange(swiper);
  swiper.autoplay.paused = true;
  swiper.options.on.beforeTransitionStart(swiper);
  assert.equal(styles.get('--progress'), '0');
  swiper.options.on.autoplayTimeLeft(swiper, 3000, 0.5);
  assert.equal(styles.get('--progress'), '0');

  // Once autoplay resumes on the new slide, progress ticks smoothly again
  swiper.autoplay.paused = false;
  swiper.options.on.autoplayResume(swiper);
  swiper.options.on.autoplayTimeLeft(swiper, 1500, 0.5);
  assert.equal(styles.get('--progress'), '0.5');
});

test('prefers-reduced-motion disables autoplay and sets full active bar progress', () => {
  const { swiper, styles, triggerReducedMotion } = runSlider({ reducedMotion: true });
  assert.equal(swiper.options.autoplay, false);
  assert.equal(styles.get('--progress'), '1');

  // Switching slides manually under reduced motion keeps --progress at 1
  swiper.options.on.slideChange(swiper);
  assert.equal(styles.get('--progress'), '1');

  // Turning reduced motion off dynamically enables autoplay and starts from 0
  triggerReducedMotion(false);
  assert.equal(swiper.autoplay.running, true);
  assert.equal(styles.get('--progress'), '0');

  // Turning reduced motion back on stops autoplay and restores full bar
  triggerReducedMotion(true);
  assert.equal(swiper.autoplay.running, false);
  assert.equal(styles.get('--progress'), '1');
});

test('single-slide slider disables autoplay and sets full progress', () => {
  const { swiper, styles } = runSlider({ slideCount: 1 });
  assert.equal(swiper.options.autoplay, false);
  assert.equal(styles.get('--progress'), '1');
});
