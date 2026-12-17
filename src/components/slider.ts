/**
 * General Slider component
 *
 * If a `[data-slider-el="component"]` wrapper is present on the page, this script loads
 * Swiper's JS and initialises every matching component once Swiper is available.
 */
const COMPONENT_SELECTOR = '[data-slider-el="component"]';
const SWIPER_JS_URL = 'https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.js';
const DEFAULT_SWIPER_SPEED_IN_MS = 600;
const DEFAULT_AUTOPLAY_DELAY_IN_MS = 3000;
const DURATION_ATTRIBUTE = 'sliderDuration';
const SLIDE_DURATION_ATTRIBUTE = 'sliderSlideDuration';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function getSliderDuration(swiperComponent: HTMLElement) {
  const duration = Number(swiperComponent.dataset[DURATION_ATTRIBUTE]);

  return Number.isFinite(duration) && duration > 0 ? duration : DEFAULT_SWIPER_SPEED_IN_MS;
}

function applySlideDurationOverrides(slideEls: NodeListOf<HTMLElement>) {
  slideEls.forEach((slide) => {
    const duration = slide.dataset[SLIDE_DURATION_ATTRIBUTE];
    const durationNumber = Number(duration);

    if (duration && Number.isFinite(durationNumber) && durationNumber > 0) {
      slide.setAttribute('data-swiper-autoplay', duration);
    } else {
      slide.removeAttribute('data-swiper-autoplay');
    }
  });
}

function clampProgress(percentage: number) {
  if (!Number.isFinite(percentage)) {
    return 0;
  }

  return Math.round(Math.min(1, Math.max(0, 1 - percentage)) * 10000) / 10000;
}

function setPaginationProgress(paginationEl: HTMLElement | null, progress: number) {
  if (!paginationEl) {
    return;
  }

  paginationEl.style.setProperty('--progress', String(progress));
}

class Slider {
  COMPONENT_SELECTOR = COMPONENT_SELECTOR;
  NAV_PREV_BUTTON_SELECTOR = '[data-slider-el="nav-prev"]';
  NAV_NEXT_BUTTON_SELECTOR = '[data-slider-el="nav-next"]';
  PAGINATION_SELECTOR = '[data-slider-el="pagination"]';

  swiperComponents: NodeListOf<HTMLElement> | [];
  swiper: unknown | null = null;

  constructor() {
    this.swiperComponents = document.querySelectorAll(this.COMPONENT_SELECTOR);
    this.initSliders();
  }

  initSliders() {
    const reducedMotionQuery = window.matchMedia?.(REDUCED_MOTION_QUERY) ?? null;

    this.swiperComponents.forEach((swiperComponent) => {
      const swiperEl = swiperComponent.querySelector('.swiper');
      const swiperWrapperEl = swiperComponent.querySelector('.swiper-wrapper');
      const slideEls = swiperComponent.querySelectorAll('.swiper-slide');

      if (!swiperEl || !swiperWrapperEl || !slideEls.length) {
        console.warn('Skipping invalid slider component', swiperComponent);
        return;
      }

      const navPrevButtonEl = swiperComponent.querySelector(this.NAV_PREV_BUTTON_SELECTOR);
      const navNextButtonEl = swiperComponent.querySelector(this.NAV_NEXT_BUTTON_SELECTOR);
      const paginationEl = swiperComponent.querySelector(this.PAGINATION_SELECTOR);

      const navigationConfig =
        navPrevButtonEl && navNextButtonEl
          ? {
              nextEl: navNextButtonEl,
              prevEl: navPrevButtonEl,
              disabledClass: 'is-disabled',
            }
          : false;

      const paginationConfig = paginationEl
        ? {
            el: paginationEl,
            clickable: true,
            bulletClass: 'slider_pagination-bullet',
            bulletActiveClass: 'is-active',
            renderBullet: (index: number, className: string) =>
              `<button type="button" class="${className}" aria-label="Go to slide ${index + 1}"></button>`,
          }
        : false;
      const speed = getSliderDuration(swiperComponent);
      const canAutoplay = slideEls.length > 1;
      const prefersReducedMotion = reducedMotionQuery?.matches ?? false;
      const autoplayConfig =
        canAutoplay && !prefersReducedMotion
          ? {
              delay: DEFAULT_AUTOPLAY_DELAY_IN_MS,
              disableOnInteraction: false,
              waitForTransition: false,
            }
          : false;
      applySlideDurationOverrides(slideEls);
      setPaginationProgress(paginationEl, autoplayConfig ? 0 : 1);

      let isTransitioning = false;

      const swiper = new Swiper(swiperEl, {
        loop: false,
        rewind: true,
        speed,
        autoplay: autoplayConfig,
        effect: 'fade',
        fadeEffect: {
          crossFade: true,
        },
        spaceBetween: 0,
        slidesPerView: 1,
        navigation: navigationConfig,
        pagination: paginationConfig,
        slideActiveClass: 'is-active',
        slidePrevClass: 'is-previous',
        slideNextClass: 'is-next',
        a11y: {
          enabled: true,
        },
        on: {
          autoplayTimeLeft: (activeSwiper, _timeLeft, percentage) => {
            if (isTransitioning && activeSwiper.autoplay?.paused) {
              return;
            }
            isTransitioning = false;
            setPaginationProgress(paginationEl, clampProgress(percentage));
          },
          beforeTransitionStart: (activeSwiper) => {
            if (!activeSwiper.autoplay?.running) {
              return;
            }
            isTransitioning = true;
            setPaginationProgress(paginationEl, 0);
          },
          slideChange: (activeSwiper) => {
            if (!activeSwiper.autoplay?.running) {
              setPaginationProgress(paginationEl, 1);
              return;
            }
            isTransitioning = true;
            setPaginationProgress(paginationEl, 0);
          },
          autoplayStart: () => {
            isTransitioning = false;
          },
          autoplayResume: () => {
            isTransitioning = false;
          },
          autoplayStop: () => {
            isTransitioning = false;
            setPaginationProgress(paginationEl, 1);
          },
        },
      });

      this.swiper = swiper;

      if (canAutoplay && reducedMotionQuery?.addEventListener) {
        reducedMotionQuery.addEventListener('change', (event) => {
          if (swiper.destroyed) {
            return;
          }

          if (event.matches) {
            swiper.autoplay?.stop();
            setPaginationProgress(paginationEl, 1);
            return;
          }

          swiper.params.autoplay = {
            ...(typeof swiper.params.autoplay === 'object' ? swiper.params.autoplay : {}),
            delay: DEFAULT_AUTOPLAY_DELAY_IN_MS,
            disableOnInteraction: false,
            waitForTransition: false,
          };
          isTransitioning = false;
          setPaginationProgress(paginationEl, 0);
          swiper.autoplay?.start();
        });
      }
    });
  }
}

let hasInitialisedSlider = false;

function hasSliderComponent() {
  return Boolean(document.querySelector(COMPONENT_SELECTOR));
}

function isSwiperReady() {
  return typeof Swiper !== 'undefined';
}

function initSlider() {
  if (hasInitialisedSlider || !hasSliderComponent() || !isSwiperReady()) {
    return;
  }

  hasInitialisedSlider = true;
  new Slider();
}

function loadSwiper() {
  if (isSwiperReady()) {
    initSlider();
    return;
  }

  if (!window.loadScript) {
    console.error('window.loadScript is required to load Swiper. Make sure entry.js loads first.');
    return;
  }

  window
    .loadScript(SWIPER_JS_URL, {
      placement: 'head',
      scriptName: 'swiper',
    })
    .then(initSlider)
    .catch((error) => {
      console.error('Failed to load Swiper JS', error);
    });
}

document.addEventListener('scriptLoaded:swiper', initSlider);

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    if (hasSliderComponent()) {
      loadSwiper();
    }
  });
} else if (hasSliderComponent()) {
  loadSwiper();
}
