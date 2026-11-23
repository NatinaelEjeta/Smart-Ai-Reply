// BYOK wizard — reduced-motion rendering (change request: "Honor
// prefers-reduced-motion (static arrow instead of animation)").
//
// The illustration and pulsing arrow are pure components: reducedMotion=true
// renders the STATIC variant (data-motion="static", no animation classes,
// arrows still present), false renders the animated variant.

import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { AiStudioIllustration } from "@/components/settings/ai-provider/ai-studio-illustration";
import { PulsingArrow } from "@/components/settings/ai-provider/pulsing-arrow";

const CAPTIONS = {
  stage1: "Click Get API key.",
  stage2: "Click Create API key.",
  stage3: "Click Copy.",
};

describe("reduced-motion rendering", () => {
  test("illustration static variant: no animation classes, arrows still shown", () => {
    const html = renderToString(
      <AiStudioIllustration reducedMotion activeStage={0} captions={CAPTIONS} ariaLabel="guide" />
    );
    expect(html).toContain('data-motion="static"');
    expect(html).not.toContain("animate-bounce");
    expect(html).not.toContain("animate-pulse");
    // Static arrows are present for every stage (meaning never lost).
    expect((html.match(/rotate-90/g) ?? []).length).toBeGreaterThan(0);
    expect((html.match(/<svg/g) ?? []).length).toBeGreaterThanOrEqual(3);
    // Captions carry the words.
    expect(html).toContain("Click Get API key.");
    expect(html).toContain("Click Copy.");
    expect(html).toContain('aria-label="guide"');
  });

  test("illustration animated variant: cycling marks + animation classes", () => {
    const html = renderToString(
      <AiStudioIllustration reducedMotion={false} activeStage={1} captions={CAPTIONS} ariaLabel="guide" />
    );
    expect(html).toContain('data-motion="animated"');
    expect(html).toContain("animate-bounce"); // moving arrow
    expect(html).toContain("ring-2"); // highlighted active stage
  });

  test("pulsing arrow: static under reduced motion, pulsing otherwise", () => {
    const staticHtml = renderToString(<PulsingArrow reducedMotion label="Arrow pointing at the key input" />);
    expect(staticHtml).toContain('data-motion="static"');
    expect(staticHtml).not.toContain("animate-bounce");

    const animatedHtml = renderToString(
      <PulsingArrow reducedMotion={false} label="Arrow pointing at the key input" />
    );
    expect(animatedHtml).toContain('data-motion="animated"');
    expect(animatedHtml).toContain("animate-bounce");
    expect(animatedHtml).toContain("Arrow pointing at the key input");
  });
});
