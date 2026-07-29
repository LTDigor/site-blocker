import assert from "node:assert/strict";
import test from "node:test";

test("adding the current site saves it and opens the block page immediately", async (t) => {
    const { elements, chrome, state, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://www.example.com/news"
        }
    });
    t.after(cleanup);

    await elements.currentSiteBtn.onclick();

    assert.deepEqual(state.blockedSites, ["example.com"]);
    assert.equal(elements.siteInput.value, "");
    assert.equal(elements.formHint.textContent, "Current site added.");
    assert.deepEqual(chrome.tabs.updatedTabs, [
        {
            tabId: 42,
            options: {
                url: "chrome-extension://test/src/blocked/block.html?blockedRule=example.com#https://www.example.com/news"
            }
        }
    ]);
    assert.equal(
        chrome.runtime.requestedPaths.includes(
            "src/blocked/block.html?blockedRule=example.com#https://www.example.com/news"
        ),
        false
    );
});

test("adding an already blocked current site still opens the block page", async (t) => {
    const { elements, chrome, state, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://example.com/news"
        },
        initialState: {
            blockedSites: ["example.com"]
        }
    });
    t.after(cleanup);

    await elements.currentSiteBtn.onclick();

    assert.deepEqual(state.blockedSites, ["example.com"]);
    assert.equal(elements.siteInput.value, "example.com");
    assert.equal(elements.formHint.textContent, "This site is already in the list.");
    assert.equal(elements.formHint.classList.has("is-error"), true);
    assert.deepEqual(chrome.tabs.updatedTabs, [
        {
            tabId: 42,
            options: {
                url: "chrome-extension://test/src/blocked/block.html?blockedRule=example.com#https://example.com/news"
            }
        }
    ]);
});

test("blocked sites starts collapsed and expands when clicked", async (t) => {
    const { elements, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://example.com/news"
        },
        initialState: {
            blockedSites: ["example.com", "openai.com"]
        }
    });
    t.after(cleanup);

    assert.equal(elements.rulesContent.hidden, true);
    assert.equal(elements.rulesToggle["aria-expanded"], "false");
    assert.equal(elements.rulesSection.classList.has("is-collapsed"), true);

    elements.rulesToggle.onclick();

    assert.equal(elements.rulesContent.hidden, false);
    assert.equal(elements.rulesToggle["aria-expanded"], "true");
    assert.equal(elements.rulesSection.classList.has("is-collapsed"), false);

    elements.rulesToggle.onclick();

    assert.equal(elements.rulesContent.hidden, true);
    assert.equal(elements.rulesToggle["aria-expanded"], "false");
    assert.equal(elements.rulesSection.classList.has("is-collapsed"), true);
});

test("manual regex rules keep their exact value and show a regex badge", async (t) => {
    const { elements, state, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://example.com/"
        }
    });
    t.after(cleanup);

    elements.siteInput.value = "ozon.ru/^$";
    await elements.ruleForm.onsubmit({
        preventDefault() {}
    });

    const ruleDetails = elements.list.children[0].children[0];
    assert.deepEqual(state.blockedSites, ["ozon.ru/^$"]);
    assert.equal(ruleDetails.children[0].textContent, "ozon.ru/^$");
    assert.equal(ruleDetails.children[1].textContent, "Regex");
    assert.equal(ruleDetails.children[1].className, "rule-type rule-type-regex");
});

test("popup shows the saved custom image preview and file name", async (t) => {
    const customImage = "data:image/png;base64,custom";
    const { elements, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://example.com/"
        },
        initialState: {
            blockedImageDataUrl: customImage,
            blockedImageFileName: "focus-screen.png"
        }
    });
    t.after(cleanup);

    assert.equal(elements.imageState.textContent, "Custom");
    assert.equal(elements.imagePreview.src, customImage);
    assert.equal(elements.imageFileName.textContent, "focus-screen.png");
    assert.equal(elements.imageFileName.title, "focus-screen.png");
    assert.equal(elements.resetImageBtn.disabled, false);
});

test("popup labels legacy custom images without stored file metadata", async (t) => {
    const { elements, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://example.com/"
        },
        initialState: {
            blockedImageDataUrl: "data:image/png;base64,legacy"
        }
    });
    t.after(cleanup);

    assert.equal(elements.imagePreview.src, "data:image/png;base64,legacy");
    assert.equal(elements.imageFileName.textContent, "Custom image");
});

test("popup preserves the default image URL resolved in its incognito context", async (t) => {
    const incognitoImageUrl = "chrome-extension://incognito-dynamic/assets/images/image.jpg";
    const { elements, chrome, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://example.com/"
        },
        defaultImageUrl: incognitoImageUrl
    });
    t.after(cleanup);

    assert.equal(elements.imagePreview.src, incognitoImageUrl);
    assert.equal(
        chrome.runtime.requestedPaths.includes("assets/images/image.jpg"),
        false
    );
});

test("choosing a local image saves its data and file name together", async (t) => {
    const customImage = "data:image/png;base64,new";
    const { elements, chrome, state, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://example.com/"
        }
    });
    t.after(cleanup);

    globalThis.FileReader = class {
        readAsDataURL() {
            this.result = customImage;
            this.onload();
        }
    };
    elements.imageInput.files = [{
        name: "new-focus.png",
        type: "image/png",
        size: 1024
    }];

    elements.imageInput.onchange();
    await Promise.resolve();
    await Promise.resolve();

    assert.equal(state.blockedImageDataUrl, customImage);
    assert.equal(state.blockedImageFileName, "new-focus.png");
    assert.equal(elements.imagePreview.src, customImage);
    assert.equal(elements.imageFileName.textContent, "new-focus.png");
    assert.equal(elements.imageHint.textContent, "Local block image saved.");
    assert.deepEqual(chrome.storage.local.setCalls, [{
        blockedImageDataUrl: customImage,
        blockedImageFileName: "new-focus.png"
    }]);
});

test("reset removes both the custom image and its file metadata", async (t) => {
    const { elements, chrome, state, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://example.com/"
        },
        initialState: {
            blockedImageDataUrl: "data:image/png;base64,custom",
            blockedImageFileName: "focus-screen.png"
        }
    });
    t.after(cleanup);

    await elements.resetImageBtn.onclick();

    assert.equal(state.blockedImageDataUrl, undefined);
    assert.equal(state.blockedImageFileName, undefined);
    assert.equal(elements.imageState.textContent, "Default");
    assert.equal(elements.imageFileName.textContent, "Default image");
    assert.equal(elements.resetImageBtn.disabled, true);
    assert.deepEqual(chrome.storage.local.removeCalls, [[
        "blockedImageDataUrl",
        "blockedImageFileName"
    ]]);
});

test("popup falls back to the default preview when saved image data is invalid", async (t) => {
    const { elements, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://example.com/"
        },
        initialState: {
            blockedImageDataUrl: "data:image/invalid",
            blockedImageFileName: "broken.png"
        }
    });
    t.after(cleanup);

    elements.imagePreview.onerror();

    assert.equal(
        elements.imagePreview.src,
        "chrome-extension://test/assets/images/image.jpg"
    );
    assert.equal(elements.imageHint.textContent, "Saved image could not be displayed.");
    assert.equal(elements.imageHint.classList.has("is-error"), true);
});

test("freshly added rules can be undone immediately without challenge", async (t) => {
    const { elements, state, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://example.com/"
        }
    });
    t.after(cleanup);

    elements.siteInput.value = "example.com";
    await elements.ruleForm.onsubmit({
        preventDefault() {}
    });

    const removeButton = elements.list.children[0].children[2];
    assert.equal(removeButton.textContent, "Undo");
    assert.equal(removeButton.className.includes("remove-button--undo"), true);
    assert.equal(removeButton["aria-label"], "Undo adding example.com");
    assert.equal(removeButton.title, "Undo adding this blocked site");
    assert.equal(elements.unblockDialog.open, false);

    await removeButton.onclick();

    assert.deepEqual(state.blockedSites, []);
    assert.equal(elements.unblockDialog.open, false);
    assert.equal(elements.formHint.textContent, "Blocked site removed.");
});

test("multiple fresh rules each get Undo controls and can be undone independently", async (t) => {
    const { elements, state, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://example.com/"
        }
    });
    t.after(cleanup);

    elements.siteInput.value = "example.com";
    await elements.ruleForm.onsubmit({
        preventDefault() {}
    });

    elements.siteInput.value = "openai.com";
    await elements.ruleForm.onsubmit({
        preventDefault() {}
    });

    assert.deepEqual(state.blockedSites, ["example.com", "openai.com"]);

    const firstRemoveButton = elements.list.children[0].children[2];
    const secondRemoveButton = elements.list.children[1].children[2];

    assert.equal(firstRemoveButton.textContent, "Undo");
    assert.equal(secondRemoveButton.textContent, "Undo");
    assert.equal(firstRemoveButton["aria-label"], "Undo adding example.com");
    assert.equal(secondRemoveButton["aria-label"], "Undo adding openai.com");

    await firstRemoveButton.onclick();

    assert.deepEqual(state.blockedSites, ["openai.com"]);
    assert.equal(elements.list.children[0].children[2].textContent, "Undo");
});

test("preloaded and duplicate rules retain the challenge-dialog removal path", async (t) => {
    const { elements, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://example.com/"
        },
        initialState: {
            blockedSites: ["example.com"]
        }
    });
    t.after(cleanup);

    elements.siteInput.value = "example.com";
    await elements.ruleForm.onsubmit({
        preventDefault() {}
    });

    const removeButton = elements.list.children[0].children[2];
    assert.equal(removeButton.textContent, "×");
    assert.equal(removeButton["aria-label"], "Remove example.com");
    assert.equal(removeButton.title, "Remove blocked site");
    assert.equal(elements.formHint.textContent, "This site is already in the list.");

    await removeButton.onclick();
    await Promise.resolve();

    assert.equal(elements.unblockDialog.open, true);
    assert.equal(elements.challengeDialogTitle.textContent, "Remove blocked site?");
});

test("removing a fresh rule clears temporary unblock state without challenge", async (t) => {
    const now = 1_700_000_000_000;
    const { elements, state, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://example.com/"
        },
        now
    });
    t.after(cleanup);

    elements.siteInput.value = "example.com";
    await elements.ruleForm.onsubmit({
        preventDefault() {}
    });

    elements.currentUnblockBtn.onclick();
    await Promise.resolve();
    await Promise.resolve();
    answerCurrentChallenge(elements);
    await submitUnblockForm(elements);

    assert.deepEqual(state.temporaryUnblocks, {
        "example.com": now + 5 * 60 * 1000
    });
    assert.equal(elements.currentBlockStatus.textContent.startsWith("Unblocked until "), true);

    const removeButton = elements.list.children[0].children[2];
    await removeButton.onclick();

    assert.deepEqual(state.temporaryUnblocks, {});
    assert.deepEqual(state.blockedSites, []);
    assert.equal(elements.unblockDialog.open, false);
});

test("a re-added rule is fresh again and stays undoable", async (t) => {
    const { elements, state, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://example.com/"
        }
    });
    t.after(cleanup);

    elements.siteInput.value = "example.com";
    await elements.ruleForm.onsubmit({
        preventDefault() {}
    });

    const removeButton = elements.list.children[0].children[2];
    await removeButton.onclick();

    assert.deepEqual(state.blockedSites, []);

    elements.siteInput.value = "example.com";
    await elements.ruleForm.onsubmit({
        preventDefault() {}
    });

    const readdRemoveButton = elements.list.children[0].children[2];
    assert.equal(readdRemoveButton.textContent, "Undo");
    await readdRemoveButton.onclick();
    assert.deepEqual(state.blockedSites, []);
});

test("fresh rule does not stay fresh after reopening popup", async (t) => {
    const firstSession = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://example.com/"
        }
    });
    const { cleanup: cleanupFirstSession } = firstSession;
    t.after(() => {
        cleanupFirstSession();
    });

    firstSession.elements.siteInput.value = "example.com";
    await firstSession.elements.ruleForm.onsubmit({
        preventDefault() {}
    });

    assert.deepEqual(firstSession.state.blockedSites, ["example.com"]);

    const { elements, state, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://example.com/"
        },
        initialState: firstSession.state
    });
    t.after(cleanup);

    const removeButton = elements.list.children[0].children[2];
    assert.equal(removeButton.textContent, "×");
    assert.equal(removeButton.className.includes("remove-button--undo"), false);
    assert.equal(removeButton["aria-label"], "Remove example.com");
    assert.equal(removeButton.title, "Remove blocked site");

    await removeButton.onclick();
    await Promise.resolve();

    assert.equal(elements.unblockDialog.open, true);
    assert.equal(elements.challengeDialogTitle.textContent, "Remove blocked site?");
    assert.deepEqual(state.blockedSites, ["example.com"]);
});

test("a failed fresh Undo keeps the rule and retries successfully", async (t) => {
    const { elements, chrome, state, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://example.com/"
        }
    });
    t.after(cleanup);

    elements.siteInput.value = "example.com";
    await elements.ruleForm.onsubmit({
        preventDefault() {}
    });

    const removeButton = elements.list.children[0].children[2];
    const originalSet = chrome.storage.local.set;
    const originalLastError = chrome.runtime.lastError;
    let shouldFail = true;

    chrome.storage.local.set = (nextState, callback) => {
        if (shouldFail) {
            shouldFail = false;
            chrome.runtime.lastError = { message: "Storage unavailable" };
            callback?.();
            return;
        }

        return originalSet(nextState, callback);
    };

    await removeButton.onclick();

    assert.equal(elements.formHint.textContent, "Storage unavailable");
    assert.equal(elements.formHint.classList.has("is-error"), true);
    assert.equal(removeButton.textContent, "Undo");
    assert.equal(removeButton["aria-label"], "Undo adding example.com");
    assert.deepEqual(state.blockedSites, ["example.com"]);

    chrome.storage.local.set = originalSet;
    chrome.runtime.lastError = originalLastError;
    await removeButton.onclick();

    assert.deepEqual(state.blockedSites, []);
    assert.equal(elements.formHint.classList.has("is-error"), false);
    assert.equal(elements.formHint.textContent, "Blocked site removed.");
});

test("temporarily unblocking a blocked site confirms with block image preview", async (t) => {
    const now = 1_700_000_000_000;
    const { elements, chrome, state, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "chrome-extension://test/src/blocked/block.html?blockedRule=example.com#https://example.com/watch?v=abc123"
        },
        initialState: {
            blockedSites: ["example.com", "openai.com"],
            blockedImageDataUrl: "data:image/png;base64,custom"
        },
        now
    });
    t.after(cleanup);

    const unblockButton = elements.currentUnblockBtn;
    unblockButton.onclick();
    await Promise.resolve();
    await Promise.resolve();

    assert.equal(elements.unblockDialog.open, true);
    assert.equal(elements.unblockPreview.src, "data:image/png;base64,custom");
    assert.equal(elements.unblockDialogText.textContent, "example.com will be available for 5 minutes.");
    answerCurrentChallenge(elements);

    await submitUnblockForm(elements);

    assert.deepEqual(state.blockedSites, ["example.com", "openai.com"]);
    assert.deepEqual(state.temporaryUnblocks, {
        "example.com": now + 5 * 60 * 1000
    });
    assert.equal(elements.formHint.textContent, "");
    assert.equal(elements.unblockDialog.open, false);
    assert.equal(elements.currentBlockStatus.textContent.startsWith("Unblocked until "), true);
    assert.deepEqual(chrome.tabs.updatedTabs, [
        {
            tabId: 42,
            options: {
                url: "https://example.com/watch?v=abc123"
            }
        }
    ]);
});

test("temporarily unblocking falls back to the rule URL without original block page context", async (t) => {
    const now = 1_700_000_000_000;
    const { elements, chrome, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "chrome-extension://test/src/blocked/block.html?blockedRule=example.com"
        },
        initialState: {
            blockedSites: ["example.com"]
        },
        now
    });
    t.after(cleanup);

    elements.currentUnblockBtn.onclick();
    await Promise.resolve();
    await Promise.resolve();
    answerCurrentChallenge(elements);
    await submitUnblockForm(elements);

    assert.deepEqual(chrome.tabs.updatedTabs, [
        {
            tabId: 42,
            options: {
                url: "https://example.com/"
            }
        }
    ]);
});

test("temporarily unblocking ignores unsafe original block page context", async (t) => {
    const now = 1_700_000_000_000;
    const { elements, chrome, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "chrome-extension://test/src/blocked/block.html?blockedRule=example.com#javascript:alert(1)"
        },
        initialState: {
            blockedSites: ["example.com"]
        },
        now
    });
    t.after(cleanup);

    elements.currentUnblockBtn.onclick();
    await Promise.resolve();
    await Promise.resolve();
    answerCurrentChallenge(elements);
    await submitUnblockForm(elements);

    assert.deepEqual(chrome.tabs.updatedTabs, [
        {
            tabId: 42,
            options: {
                url: "https://example.com/"
            }
        }
    ]);
});

test("temporarily unblocking preserves original URL hashes", async (t) => {
    const now = 1_700_000_000_000;
    const { elements, chrome, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "chrome-extension://test/src/blocked/block.html?blockedRule=example.com#https://example.com/watch?v=1#comments"
        },
        initialState: {
            blockedSites: ["example.com"]
        },
        now
    });
    t.after(cleanup);

    elements.currentUnblockBtn.onclick();
    await Promise.resolve();
    await Promise.resolve();
    answerCurrentChallenge(elements);
    await submitUnblockForm(elements);

    assert.deepEqual(chrome.tabs.updatedTabs, [
        {
            tabId: 42,
            options: {
                url: "https://example.com/watch?v=1#comments"
            }
        }
    ]);
});

test("temporarily unblocking path-specific rules restores the exact original URL", async (t) => {
    const now = 1_700_000_000_000;
    const { elements, chrome, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "chrome-extension://test/src/blocked/block.html?blockedRule=example.com%2Fnews#https://example.com/news/article?id=1"
        },
        initialState: {
            blockedSites: ["example.com/news"]
        },
        now
    });
    t.after(cleanup);

    elements.currentUnblockBtn.onclick();
    await Promise.resolve();
    await Promise.resolve();
    answerCurrentChallenge(elements);
    await submitUnblockForm(elements);

    assert.deepEqual(chrome.tabs.updatedTabs, [
        {
            tabId: 42,
            options: {
                url: "https://example.com/news/article?id=1"
            }
        }
    ]);
});

test("unblocking a different listed rule does not reuse the current block-page URL", async (t) => {
    const now = 1_700_000_000_000;
    const { elements, chrome, state, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "chrome-extension://test/src/blocked/block.html?blockedRule=example.com#https://example.com/private"
        },
        initialState: {
            blockedSites: ["example.com", "openai.com"]
        },
        now
    });
    t.after(cleanup);

    const openAiUnblockButton = elements.list.children[1].children[1];
    openAiUnblockButton.onclick();
    await Promise.resolve();
    await Promise.resolve();
    answerCurrentChallenge(elements);
    await submitUnblockForm(elements);

    assert.deepEqual(state.temporaryUnblocks, {
        "openai.com": now + 5 * 60 * 1000
    });
    assert.deepEqual(chrome.tabs.updatedTabs, [
        {
            tabId: 42,
            options: {
                url: "https://openai.com/"
            }
        }
    ]);
});

test("popup on a blocked page only shows the currently blocked site as unblockable", async (t) => {
    const { elements, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "chrome-extension://test/src/blocked/block.html?blockedRule=openai.com"
        },
        initialState: {
            blockedSites: ["example.com", "openai.com"]
        }
    });
    t.after(cleanup);

    assert.equal(elements.rulesContent.hidden, false);
    assert.equal(elements.counter.textContent, 2);
    assert.equal(elements.list.children.length, 2);
    assert.equal(elements.currentBlockSection.classList.has("is-hidden"), false);
    assert.equal(elements.currentBlockSite.textContent, "openai.com");
    assert.equal(elements.currentUnblockBtn.textContent, "Unblock 5 min");
});

test("popup ignores non-extension pages that look like the block page", async (t) => {
    const { elements, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://attacker.test/src/blocked/block.html?blockedRule=openai.com"
        },
        initialState: {
            blockedSites: ["example.com", "openai.com"]
        }
    });
    t.after(cleanup);

    assert.equal(elements.rulesContent.hidden, true);
    assert.equal(elements.currentBlockSection.classList.has("is-hidden"), true);
});

test("popup shows unblock action when only one blocked site exists without blocked page context", async (t) => {
    const { elements, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://example.com/"
        },
        initialState: {
            blockedSites: ["example.com"]
        }
    });
    t.after(cleanup);

    assert.equal(elements.rulesContent.hidden, true);
    assert.equal(elements.currentBlockSection.classList.has("is-hidden"), false);
    assert.equal(elements.currentBlockSite.textContent, "example.com");
    assert.equal(elements.currentUnblockBtn.textContent, "Unblock 5 min");
});

test("adding an already blocked site again clears its temporary unblock", async (t) => {
    const now = 1_700_000_000_000;
    const { elements, state, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "chrome-extension://test/src/blocked/block.html?blockedRule=youtube.com"
        },
        initialState: {
            blockedSites: ["youtube.com"],
            temporaryUnblocks: {
                "youtube.com": now + 10 * 60 * 1000
            }
        },
        now
    });
    t.after(cleanup);

    assert.equal(elements.currentBlockStatus.textContent.startsWith("Unblocked until "), true);

    elements.siteInput.value = "youtube.com";
    await elements.ruleForm.onsubmit({
        preventDefault() {}
    });

    assert.deepEqual(state.temporaryUnblocks, {});
    assert.equal(elements.currentBlockStatus.textContent, "");
    assert.equal(elements.currentUnblockBtn.textContent, "Unblock 5 min");
    assert.equal(elements.formHint.textContent, "Blocked site restored.");
});

test("temporary unblock requires solving the math challenge", async (t) => {
    const now = 1_700_000_000_000;
    const { elements, chrome, state, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "chrome-extension://test/src/blocked/block.html?blockedRule=example.com#https://example.com/"
        },
        initialState: {
            blockedSites: ["example.com"]
        },
        now
    });
    t.after(cleanup);

    elements.currentUnblockBtn.onclick();
    await Promise.resolve();
    await Promise.resolve();

    elements.unblockChallengeAnswer.value = String(getCurrentChallengeAnswer(elements) + 1);
    await submitUnblockForm(elements);

    assert.deepEqual(state.temporaryUnblocks, undefined);
    assert.deepEqual(chrome.tabs.updatedTabs, []);
    assert.equal(elements.unblockDialog.open, true);
    assert.equal(elements.unblockChallengeHint.textContent, "Solve the math example to continue.");

    answerCurrentChallenge(elements);
    await submitUnblockForm(elements);

    assert.deepEqual(state.temporaryUnblocks, {
        "example.com": now + 5 * 60 * 1000
    });
    assert.deepEqual(chrome.tabs.updatedTabs, [
        {
            tabId: 42,
            options: {
                url: "https://example.com/"
            }
        }
    ]);
});

test("math challenge uses addition, subtraction, and multiplication without division", async (t) => {
    const { elements, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "chrome-extension://test/src/blocked/block.html?blockedRule=example.com#https://example.com/"
        },
        initialState: {
            blockedSites: ["example.com"]
        },
        randomValues: [0.5, 0.5, 0.5, 0.5, 0.5]
    });
    t.after(cleanup);

    elements.currentUnblockBtn.onclick();
    await Promise.resolve();
    await Promise.resolve();

    const challenge = elements.unblockChallengeQuestion.textContent;
    assert.match(challenge, /^Solve: \d+ - \d+ \+ \d+ x \d+ =$/);
    assert.doesNotMatch(challenge, /[/÷]/);
    assert.equal(getCurrentChallengeAnswer(elements), 239);
});

test("removing a blocked site requires solving the math challenge", async (t) => {
    const { elements, state, cleanup } = await setupPopupTest({
        activeTab: {
            id: 42,
            url: "https://example.com/"
        },
        initialState: {
            blockedSites: ["example.com", "openai.com"],
            temporaryUnblocks: {
                "example.com": Date.now() + 10 * 60 * 1000
            }
        }
    });
    t.after(cleanup);

    const removeButton = elements.list.children[0].children[2];
    removeButton.onclick();
    await Promise.resolve();
    await Promise.resolve();

    assert.equal(elements.unblockDialog.open, true);
    assert.equal(elements.challengeDialogTitle.textContent, "Remove blocked site?");
    assert.equal(elements.unblockDialogText.textContent, "example.com will be removed from the block list.");
    assert.equal(elements.confirmUnblockBtn.textContent, "Remove");

    elements.unblockChallengeAnswer.value = String(getCurrentChallengeAnswer(elements) + 1);
    await submitUnblockForm(elements);

    assert.deepEqual(state.blockedSites, ["example.com", "openai.com"]);
    assert.equal(elements.unblockDialog.open, true);
    assert.equal(elements.unblockChallengeHint.textContent, "Solve the math example to continue.");

    answerCurrentChallenge(elements);
    await submitUnblockForm(elements);

    assert.deepEqual(state.blockedSites, ["openai.com"]);
    assert.deepEqual(state.temporaryUnblocks, {});
    assert.equal(elements.unblockDialog.open, false);
    assert.equal(elements.formHint.textContent, "Blocked site removed.");
});

async function setupPopupTest({
    activeTab,
    initialState = {},
    now,
    randomValues,
    defaultImageUrl = "chrome-extension://test/assets/images/image.jpg"
}) {
    const previousChrome = globalThis.chrome;
    const previousDocument = globalThis.document;
    const previousFileReader = globalThis.FileReader;
    const previousDateNow = Date.now;
    const previousMathRandom = Math.random;

    const elements = createPopupElements();
    elements.imagePreview.src = defaultImageUrl;
    const state = {
        blockedSites: [],
        ...initialState
    };
    const chrome = createChromeMock(state, activeTab);

    globalThis.chrome = chrome;
    globalThis.document = createDocumentMock(elements);
    globalThis.FileReader = class {};
    if (now) {
        Date.now = () => now;
    }
    if (randomValues) {
        let randomIndex = 0;
        Math.random = () => randomValues[randomIndex++] ?? randomValues.at(-1);
    }

    await import(`../../src/popup/popup.js?test=${Date.now()}-${Math.random()}`);
    await Promise.resolve();
    await Promise.resolve();

    return {
        elements,
        chrome,
        state,
        cleanup() {
            globalThis.chrome = previousChrome;
            globalThis.document = previousDocument;
            globalThis.FileReader = previousFileReader;
            Date.now = previousDateNow;
            Math.random = previousMathRandom;
        }
    };
}

function createPopupElements() {
    const ids = [
        "siteInput",
        "ruleForm",
        "currentSiteBtn",
        "rulesSection",
        "rulesToggle",
        "rulesContent",
        "imageInput",
        "imageHint",
        "imageState",
        "imagePreview",
        "imageFileName",
        "resetImageBtn",
        "list",
        "counter",
        "emptyState",
        "formHint",
        "currentBlockSection",
        "currentBlockSite",
        "currentBlockStatus",
        "currentUnblockBtn",
        "unblockDialog",
        "unblockForm",
        "unblockPreview",
        "challengeDialogTitle",
        "unblockDialogText",
        "unblockChallengeQuestion",
        "unblockChallengeAnswer",
        "unblockChallengeHint",
        "cancelUnblockBtn",
        "confirmUnblockBtn"
    ];

    return Object.fromEntries(ids.map((id) => [id, createElementMock()]));
}

function answerCurrentChallenge(elements) {
    elements.unblockChallengeAnswer.value = String(getCurrentChallengeAnswer(elements));
}

function submitUnblockForm(elements) {
    return elements.unblockForm.onsubmit({
        preventDefault() {}
    });
}

function getCurrentChallengeAnswer(elements) {
    const challenge = elements.unblockChallengeQuestion.textContent
        .replace(/^Solve: /, "")
        .replace(/ =$/, "");

    let match = challenge.match(/^\((\d+) \+ (\d+)\) x (\d+) - (\d+)$/);
    if (match) {
        return (Number(match[1]) + Number(match[2])) * Number(match[3]) - Number(match[4]);
    }

    match = challenge.match(/^(\d+) x (\d+) \+ (\d+) - (\d+)$/);
    if (match) {
        return Number(match[1]) * Number(match[2]) + Number(match[3]) - Number(match[4]);
    }

    match = challenge.match(/^(\d+) - (\d+) \+ (\d+) x (\d+)$/);
    if (match) {
        return Number(match[1]) - Number(match[2]) + Number(match[3]) * Number(match[4]);
    }

    match = challenge.match(/^(\d+) - \((\d+) \+ (\d+)\) x (\d+)$/);
    if (match) {
        return Number(match[1]) - (Number(match[2]) + Number(match[3])) * Number(match[4]);
    }

    assert.fail(`Unexpected challenge: ${elements.unblockChallengeQuestion.textContent}`);
}

function createDocumentMock(elements) {
    return {
        getElementById(id) {
            return elements[id];
        },
        createElement() {
            return createElementMock();
        }
    };
}

function createElementMock() {
    const element = {
        children: [],
        classList: createClassListMock(),
        disabled: false,
        files: [],
        textContent: "",
        value: "",
        open: false,
        appendChild(child) {
            this.children.push(child);
        },
        close() {
            this.open = false;
        },
        focus() {},
        select() {
            this.wasSelected = true;
        },
        showModal() {
            this.open = true;
        },
        setAttribute(name, value) {
            this[name] = value;
        }
    };

    Object.defineProperty(element, "innerHTML", {
        get() {
            return this._innerHTML || "";
        },
        set(value) {
            this._innerHTML = value;
            this.children = [];
        }
    });

    return element;
}

function createClassListMock() {
    const classes = new Set();

    return {
        has(className) {
            return classes.has(className);
        },
        toggle(className, force) {
            if (force) {
                classes.add(className);
                return true;
            }

            classes.delete(className);
            return false;
        }
    };
}

function createChromeMock(state, activeTab) {
    return {
        runtime: {
            requestedPaths: [],
            getURL(path) {
                this.requestedPaths.push(path);
                return `chrome-extension://test/${path}`;
            },
            sendMessage(message, callback) {
                if (message.type === "temporaryUnblock") {
                    state.temporaryUnblocks = {
                        ...(state.temporaryUnblocks || {}),
                        [message.site]: message.expiresAt
                    };
                    callback?.({ ok: true });
                    return;
                }

                callback?.({ ok: false, message: "Unknown message" });
            }
        },
        storage: {
            local: {
                setCalls: [],
                removeCalls: [],
                get(keys, callback) {
                    const result = Object.fromEntries(keys.map((key) => [key, state[key]]));
                    callback?.(result);
                    return result;
                },
                set(nextState, callback) {
                    this.setCalls.push({ ...nextState });
                    Object.assign(state, nextState);
                    callback?.();
                },
                remove(keys, callback) {
                    this.removeCalls.push(Array.isArray(keys) ? [...keys] : keys);
                    for (const key of Array.isArray(keys) ? keys : [keys]) {
                        delete state[key];
                    }

                    callback?.();
                }
            }
        },
        tabs: {
            updatedTabs: [],
            query(queryInfo, callback) {
                this.lastQuery = queryInfo;
                callback?.([activeTab]);
                return [activeTab];
            },
            update(tabId, options, callback) {
                this.updatedTabs.push({ tabId, options });
                callback?.();
            }
        }
    };
}
