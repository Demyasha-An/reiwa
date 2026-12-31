import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (relative: string) =>
  readFileSync(new URL(relative, import.meta.url), "utf8");

const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

describe("gift event typography and shadow CSS resets", () => {
  it("declares the font in document CSS under a game-specific family, never inside the shadow stylesheet", () => {
    const documentCss = read("../src/features/gift-event/gift-event-font.css");
    expect(documentCss).toContain("@font-face");
    expect(documentCss).toContain('font-family: "Gift Event Medeo"');
    expect(documentCss).toContain('url("/fonts/medeo.woff2")');
    expect(existsSync(new URL("../public/fonts/medeo.woff2", import.meta.url))).toBe(true);

    const shadowBase = withoutComments(read("../src/features/gift-event/ui/gift-event.css"));
    expect(shadowBase).not.toContain("@font-face");
    expect(shadowBase).toContain('"Gift Event Medeo"');

    const page = read("../src/features/gift-event/gift-event-page.tsx");
    expect(page).toContain('import "./gift-event-font.css"');
  });

  it("keeps the play button reachable above the floating nav on short narrow screens", () => {
    const css = withoutComments(read("../src/features/gift-event/ui/styles.css"));
    // The floating nav needs the layout's bottom clearance at least once its height grows…
    expect(css).toMatch(/\.layout\s*\{[^}]*padding:[^}]*calc\(env\(safe-area-inset-bottom\) \+ 104px\)/);
    // …and on 320×568-style screens the home cards compact so «Играть» stays above the nav.
    expect(css).toMatch(/@media \(max-width: 400px\) and \(max-height: 760px\)/);
    expect(css).toMatch(/\.preview h2 \{ font-size: 20px \}/);
    expect(css).toMatch(/\.home \.sphere \{ --size: clamp\(104px, 18dvh, 150px\) \}/);
  });

  it("keeps every element reset at element specificity so game classes can override it", () => {
    const css = withoutComments(read("../src/features/gift-event/ui/gift-event.css"));
    // No descendant selector may inflate the reset to class specificity:
    // `.gift-viewport svg` used to beat `.street` and shrink the yard to 22px,
    // and `.gift-viewport button` beat `.primary`/`.balance`/`.back`.
    expect(css).not.toMatch(/\.gift-viewport\s+(?:svg|button|input|h1|h2|p|small)\b/);
    expect(css).not.toMatch(/\.gift-viewport\s*\*/);
    expect(css).toMatch(/:where\(\.gift-viewport\)\s+svg\s*\{/);
    expect(css).toMatch(/:where\(\.gift-viewport\)\s+button\s*\{/);
    expect(css).toMatch(/:where\(\.gift-viewport\)\s+p,/);
    // The actual game rules still live in the stylesheet the shadow inlines.
    const game = read("../src/features/gift-event/ui/gift-game.css");
    expect(game).toMatch(/\.street\s*\{\s*position:\s*absolute;\s*inset:\s*0;\s*width:\s*100%;\s*height:\s*100%\s*\}/);
  });
});
