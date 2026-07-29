import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("popup grows naturally without an internal blocked-sites scroll trap", async () => {
    const css = await readFile(new URL("../../src/popup/popup.css", import.meta.url), "utf8");
    const rootRule = getRule(css, ":root");
    const bodyRule = getRule(css, "body");
    const shellRule = getRule(css, "\\.popup-shell");
    const rulesContentRule = getRule(css, "\\.rules-content");

    assert.match(
        rootRule,
        /(^|\n)\s*scrollbar-gutter:\s*stable;/,
        "opening a tall blocked-sites list must not add scrollbar width to the popup",
    );
    assert.doesNotMatch(bodyRule, /(^|\n)\s*height:\s*560px;/);
    assert.doesNotMatch(bodyRule, /(^|\n)\s*overflow:\s*hidden;/);
    assert.doesNotMatch(shellRule, /(^|\n)\s*height:\s*100vh;/);
    assert.doesNotMatch(shellRule, /\bminmax\(0,\s*1fr\)/);
    assert.doesNotMatch(rulesContentRule, /\boverflow(?:-y)?:\s*(?:auto|scroll)/);
    assert.doesNotMatch(css, /\.popup-shell:has\(/);
});

test("popup renders a compact custom-image summary", async () => {
    const css = await readFile(new URL("../../src/popup/popup.css", import.meta.url), "utf8");

    assert.match(
        css,
        /\.image-summary\s*{[^}]*grid-template-columns:\s*56px minmax\(0,\s*1fr\);/s
    );
    assert.match(
        css,
        /\.image-preview\s*{[^}]*width:\s*56px;[^}]*height:\s*56px;[^}]*object-fit:\s*cover;/s
    );
    assert.match(
        css,
        /\.image-file-name\s*{[^}]*text-overflow:\s*ellipsis;[^}]*white-space:\s*nowrap;/s
    );
});

test("fresh rule remove action uses undo styling", async () => {
    const css = await readFile(new URL("../../src/popup/popup.css", import.meta.url), "utf8");

    assert.match(css, /\.remove-button--undo\s*{[^}]*background:\s*rgba\(37,\s*99,\s*235,\s*0\.1\);/s);
});

function getRule(css, selector) {
    const match = css.match(new RegExp(`${selector}\\s*{([^}]*)}`));

    assert.ok(match, `Missing ${selector} rule`);
    return match[1];
}
