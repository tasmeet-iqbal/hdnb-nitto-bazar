'use strict';
// class3-deck.spec: end to end checks for the CLASS deck at
// /slides/class3.html (the teaching deck, not the demo /slides/deck.html).
// Every page load carries ?nomotion=1 (work order requirement) via the
// withNoMotion helper, so reveal and step animations are off and one
// ArrowRight advances one whole slide. No waitForTimeout anywhere; waits are
// on visible test ids or on auto retrying expect() assertions.
//
// No em or en dashes and no emojis in this file (the repo lint bans both
// everywhere, comments included).
//
// The deck is actively edited, so its real slide count moves. The counter
// (which hardcodes a stale value such as "1 / 35" in the markup) is
// rewritten by the deck script on load. Tests that care about the slide
// count read it from the DOM (section.slide count) at test start instead of
// hardcoding a number, with a sanity floor of 30 slides. The go-to target
// test below is written against correct behavior: if any deck button points
// at a slide id that does not exist, that test goes red and names the
// broken button.

const { test, expect } = require('@playwright/test');
const { withNoMotion } = require('./helpers');

const DECK = '/slides/class3.html';
const TOTAL = 44;
const RESOLVE_BASE = 'http://localhost:4173/slides/class3.html';
const ORIGIN = 'http://localhost:4173';

function trackCleanliness(page) {
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  page.on('console', function (msg) {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', function (err) {
    pageErrors.push(err.message);
  });
  page.on('requestfailed', function (req) {
    failedRequests.push(req.url() + ' (' + (req.failure() ? req.failure().errorText : 'failed') + ')');
  });
  page.on('response', function (res) {
    if (res.status() >= 400) failedRequests.push(res.url() + ' -> ' + res.status());
  });
  return { consoleErrors, pageErrors, failedRequests };
}

test.describe('class3 deck: /slides/class3.html', () => {
  test('deck loads clean: zero console errors, page errors, failed requests', async ({ page }) => {
    const { consoleErrors, pageErrors, failedRequests } = trackCleanliness(page);
    await page.goto(withNoMotion(DECK));
    await page.getByTestId('slide-1').waitFor({ state: 'visible' });
    expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
    expect(pageErrors, pageErrors.join('\n')).toEqual([]);
    expect(failedRequests, failedRequests.join('\n')).toEqual([]);
  });

  test('slide count is at least 30 and the counter overwrites the hardcoded value', async ({ page }) => {
    await page.goto(withNoMotion(DECK));
    await page.getByTestId('slide-1').waitFor({ state: 'visible' });

    // Read the real count from the DOM: the deck is actively edited, so a
    // hardcoded number would go stale. 30 is only a sanity floor.
    const count = await page.locator('section.slide').count();
    expect(count).toBeGreaterThanOrEqual(30);

    // The markup hardcodes a stale counter value; the deck script must
    // rewrite it on load to match the real, counted slide total.
    await expect(page.getByTestId('deck-counter')).toHaveText('1 / ' + count);
  });

  test('ArrowRight reaches the last slide and Home returns to the first', async ({ page }) => {
    await page.goto(withNoMotion(DECK));
    await page.getByTestId('slide-1').waitFor({ state: 'visible' });

    const count = await page.locator('section.slide').count();
    expect(count).toBeGreaterThanOrEqual(30);

    const counter = page.getByTestId('deck-counter');
    await expect(counter).toHaveText('1 / ' + count);

    // Some slides carry internal .step reveals, so one ArrowRight may only
    // advance a reveal rather than the slide. Press up to a sane bound until
    // the counter reports the last slide, then assert it got there.
    const lastText = count + ' / ' + count;
    for (let i = 0; i < 200; i++) {
      if ((await counter.textContent()) === lastText) break;
      await page.keyboard.press('ArrowRight');
    }
    await expect(counter).toHaveText(lastText);
    await expect(page).toHaveURL(new RegExp('#' + count + '$'));

    await page.keyboard.press('Home');
    await expect(counter).toHaveText('1 / ' + count);
    await expect(page).toHaveURL(/#1$/);
  });

  test('hash #10 opens slide 10', async ({ page }) => {
    await page.goto(withNoMotion(DECK) + '#10');
    await page.getByTestId('deck-counter').waitFor({ state: 'visible' });

    const count = await page.locator('section.slide').count();
    expect(count).toBeGreaterThanOrEqual(30);

    await expect(page.getByTestId('deck-counter')).toHaveText('10 / ' + count);
  });

  test('every sandbox s-link resolves with status 200', async ({ page, request }) => {
    await page.goto(withNoMotion(DECK));
    await page.getByTestId('slide-1').waitFor({ state: 'visible' });

    const hrefs = await page.locator('a.s-link').evaluateAll(function (nodes) {
      return nodes.map(function (a) { return a.getAttribute('href'); });
    });
    expect(hrefs.length).toBeGreaterThan(0);

    const resolved = Array.from(new Set(hrefs.map(function (href) {
      return new URL(href, RESOLVE_BASE).toString();
    })));

    const failures = [];
    for (const url of resolved) {
      const res = await request.get(url);
      if (res.status() !== 200) failures.push(url + ' -> ' + res.status());
    }
    expect(failures, failures.join('\n')).toEqual([]);
  });

  test('every data-goto and data-target points at a slide id that exists', async ({ page }) => {
    await page.goto(withNoMotion(DECK));
    await page.getByTestId('slide-1').waitFor({ state: 'visible' });

    const result = await page.evaluate(function () {
      var ids = new Set();
      ['data-goto', 'data-target'].forEach(function (attr) {
        document.querySelectorAll('[' + attr + ']').forEach(function (el) {
          var v = el.getAttribute(attr);
          // Skip the empty placeholder (the "open the case" button gets its
          // data-goto filled in by JS when a calendar meeting is selected).
          if (v) ids.add(v);
        });
      });
      var all = Array.from(ids);
      return {
        all: all,
        missing: all.filter(function (id) { return !document.getElementById(id); })
      };
    });

    expect(result.all.length).toBeGreaterThan(0);
    // A missing id here means a deck button (a calendar "open the case" target
    // or a back-to-calendar control) points at a slide that does not exist,
    // i.e. a dead button in the deck.
    expect(result.missing, result.missing.join('\n')).toEqual([]);
  });

  test('every image loads (naturalWidth greater than 0)', async ({ page }) => {
    await page.goto(withNoMotion(DECK));
    await page.getByTestId('slide-1').waitFor({ state: 'visible' });

    const broken = await page.evaluate(async function () {
      var imgs = Array.prototype.slice.call(document.querySelectorAll('img'));
      await Promise.all(imgs.map(function (img) {
        if (img.complete) return Promise.resolve();
        return new Promise(function (resolve) {
          img.addEventListener('load', resolve);
          img.addEventListener('error', resolve);
        });
      }));
      return imgs
        .filter(function (img) { return !(img.naturalWidth > 0); })
        .map(function (img) { return img.currentSrc || img.src; });
    });
    expect(broken, broken.join('\n')).toEqual([]);
  });

  test('no request leaves localhost:4173 during load and slide advances', async ({ page }) => {
    const external = [];
    page.on('request', function (req) {
      var url = req.url();
      // Only network (http/https) requests can go off origin. Inline schemes
      // (data:, blob:) are not external hosts, so they are not tracked here.
      if (/^https?:\/\//.test(url) && url.indexOf(ORIGIN) !== 0) {
        external.push(url);
      }
    });

    await page.goto(withNoMotion(DECK));
    await page.getByTestId('slide-1').waitFor({ state: 'visible' });
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('ArrowRight');
    }
    await expect(page.getByTestId('deck-counter')).not.toHaveText('1 / ' + TOTAL);

    expect(external, external.join('\n')).toEqual([]);
  });
});
