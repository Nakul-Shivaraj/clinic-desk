// Tests start with the first-time booking tour already seen (one test turns it back on),
// so its tips never sit on top of buttons the tests click.
import { test as base, expect, type BrowserContext } from "@playwright/test";

export const skipTour = (ctx: BrowserContext) =>
  ctx.addInitScript(() => {
    try {
      localStorage.setItem("clinic-tour-booking", "done");
    } catch {}
  });

export const test = base.extend({
  context: async ({ context }, use) => {
    await skipTour(context);
    await use(context);
  },
});
export { expect };
