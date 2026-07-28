import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("popup grows naturally without an internal blocked-sites scroll trap", async () => {
    const css = await readFile(new URL("../../src/popup/popup.css", import.meta.url), "utf8");
    const bodyRule = getRule(css, "body");
    const shellRule = getRule(css, "\\.popup-shell");
    const rulesContentRule = getRule(css, "\\.rules-content");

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

function getRule(css, selector) {
    const match = css.match(new RegExp(`${selector}\\s*{([^}]*)}`));

    assert.ok(match, `Missing ${selector} rule`);
    return match[1];
}
