// Vim mode: the switch in Settings → Keyboard shortcuts (desktop only), the
// leader key setting beside it, bare keys that never type and show the quiet
// i hint, i putting focus in the composer, j/k/gg/G reading the transcript,
// the next-keys box at the lower right opening on a prefix (leader, g),
// opening a group key's level, Backspace going up and Esc ending it, Ctrl+h, j,
// k, l and Space w then h, j, k, l moving by direction with no wrap and staying
// inert in a text field, Space leading off controls while a focused button
// keeps Space, Space w working right after a move, a send leaving focus on the
// chat, a maximized canvas restoring on a move toward the chat, the sheet's Vim mode group
// built from the one key table, and the same table in the sidebar, file and
// diff viewers, canvas tab strip, preview page and terminal, and a key-by-area
// walk of one key from each family (Moving j, Reading /, Writing i, App ?)
// through the sidebar, transcript, canvas and preview page at both widths. A
// phone never shows the switch and keeps native keys in every area.
// Feature notes: ../../features/vim-mode.md
import { execFileSync } from "node:child_process"
import { mkdirSync, writeFileSync } from "node:fs"

import { seedChat } from "../seed-chat.mjs"

const SHOTS = process.env.STAGE_SHOTS

export default async function vimMode({ page, expect, step, open, phone, sandbox, run, demo, seedSession, send, openInReviewPanel, sessionId, newSessionInDemo }) {
  const settings = page.getByRole("dialog", { name: "Settings" })
  const vimSwitch = page.getByRole("switch", { name: "Vim keybindings" })
  const transcript = page.getByLabel("Transcript", { exact: true })
  const input = page.getByRole("textbox", { name: "Message input" })
  const hint = page.getByText("Press i to write")
  const nextKeys = page.getByRole("status", { name: "Next keys" })
  const boxRows = () => nextKeys.locator("[data-vim-next-key]").evaluateAll((els) => els.map((el) => el.getAttribute("data-vim-next-key")))
  // The box sits at the lower right and never over the message box.
  const expectLowerRight = async (card) => {
    const box = await card.boundingBox()
    const message = await page.locator("[data-composer-surface]").boundingBox()
    expect(box.x + box.width).toBeCloseTo(page.viewportSize().width - 16, 0)
    expect(box.y + box.height).toBeLessThanOrEqual(message.y)
  }
  const scrollTop = () => transcript.evaluate((el) => el.scrollTop)
  const fromEnd = () => transcript.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop)
  // A reloaded session restores its terminal tab, whose open-time autofocus
  // can land after the first click; wait for the restored dock tab and, when
  // it is a terminal, for its input to attach and take focus before moving on.
  const settleRestoredTerminalFocus = async () => {
    const activeTab = page.locator('[data-focus-region="dock"] button[aria-current="true"]').first()
    await expect(activeTab).toBeVisible()
    const tabId = await activeTab.evaluate((el) => el.closest("[data-dock-tab]")?.getAttribute("data-dock-tab") ?? "")
    if (!tabId.startsWith("terminal:")) return
    const terminalInput = page.getByRole("textbox", { name: "Terminal input" })
    await expect(terminalInput).toBeAttached()
    await expect.poll(() => terminalInput.evaluate((el) => el === document.activeElement)).toBe(true)
  }
  const windowRows = () => transcript.locator("[data-window-row]").evaluateAll((els) => els.map((el) => el.getAttribute("data-window-row")))
  // Home scrolls to the top of the drawn rows; the row window brings in
  // earlier ones a frame later and holds the view, so let it redraw before
  // the second g g that reaches the very first turn.
  const goFirst = async () => {
    const before = JSON.stringify(await windowRows())
    await page.keyboard.press("g")
    await page.keyboard.press("g")
    await expect.poll(async () => JSON.stringify(await windowRows())).not.toBe(before)
    await page.keyboard.press("g")
    await page.keyboard.press("g")
    await expect.poll(scrollTop).toBe(0)
    await expect(transcript.getByText(/First turn /)).toBeAttached()
  }
  const shot = async (name) => {
    if (!SHOTS) return
    mkdirSync(`${SHOTS}/vim-mode`, { recursive: true })
    await page.screenshot({ path: `${SHOTS}/vim-mode/${name}-${phone ? "phone" : "desktop"}.png` })
  }
  const id = seedChat(sandbox, { title: `Vim mode ${run}`, mark: run, turns: 40 })

  const openKeyboardSettings = async () => {
    await openWithVim("/")
    if (phone) {
      // A phone lists Keyboard shortcuts only once a hardware key was pressed.
      await page.keyboard.press("Tab")
      await page.getByRole("button", { name: "Settings", exact: true }).first().click()
      await page.getByRole("button", { name: /^Keyboard shortcuts/ }).first().click()
    } else {
      await page.getByRole("button", { name: "Settings", exact: true }).click()
      await settings.getByRole("searchbox", { name: "Search settings" }).fill("keyboard")
      await settings.getByRole("list", { name: "Search results" }).getByRole("button", { name: /^Keyboard shortcuts/ }).first().click()
    }
    await expect(page.getByRole("heading", { name: "Keyboard shortcuts" }).first()).toBeAttached()
  }

  // Vim bindings load lazily in their own chunk after a full page load. Wait
  // until the gate answers a synthetic g from the page body and close the box
  // it opens, so a first real key is not lost while the chunk is still loading
  // and never types into an autofocused composer.
  const openWithVim = async (path) => {
    await open(path)
    if (phone) return
    const wantsVim = await page.evaluate(() => {
      try {
        return JSON.parse(localStorage.getItem("oa.display.v1") ?? "{}").state?.vimMode === true
      } catch {
        return false
      }
    })
    if (!wantsVim) return
    await expect.poll(() => page.evaluate(() => {
      if (document.querySelector("[data-vim-next-keys]")) return true
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "g", bubbles: true, cancelable: true }))
      return document.querySelector("[data-vim-next-keys]") !== null
    })).toBe(true)
    await page.evaluate(() => {
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }))
    })
    await expect(nextKeys).toHaveCount(0)
  }

  // WebKit can settle a freshly opened transcript's height a moment after its
  // last key is measured; wait for two equal readings before a scroll key.
  const settleTranscriptHeight = async () => {
    let last = -1
    await expect.poll(async () => {
      const height = await transcript.evaluate((el) => el.scrollHeight)
      const settled = height === last
      last = height
      return settled
    }).toBe(true)
  }

  await step("the Vim mode switch is offered on a desktop and never on a phone", async () => {
    if (phone) {
      // A stored switch from before the phone rule must not turn Vim mode on.
      await openWithVim("/")
      await page.evaluate(() => {
        const raw = JSON.parse(localStorage.getItem("oa.display.v1") ?? '{"state":{},"version":0}')
        raw.state = { ...raw.state, vimMode: true }
        localStorage.setItem("oa.display.v1", JSON.stringify(raw))
      })
      await openKeyboardSettings()
      await expect(vimSwitch).toHaveCount(0)
      await shot("phone-stored-vim-off")
      await openWithVim(`/${id}`)
      const finalTurn = transcript.getByText(`Final turn ${run}`)
      await expect(finalTurn).toBeVisible()
      await finalTurn.click()
      await page.keyboard.press("x")
      await page.keyboard.press("Space")
      await page.keyboard.press("g")
      await expect(hint).toHaveCount(0)
      await expect(nextKeys).toHaveCount(0)
      await input.click()
      await page.keyboard.type("phone typing")
      await expect(input).toHaveValue("phone typing")
      await input.fill("")
      return
    }
    await openKeyboardSettings()
    await expect(vimSwitch).toBeVisible()
    await expect(vimSwitch).toHaveAttribute("aria-checked", "false")
    await expect(page.getByRole("button", { name: "Change the leader key" })).toHaveCount(0)
    await shot("settings-off")
    await vimSwitch.click()
    await expect(vimSwitch).toHaveAttribute("aria-checked", "true")
    await expect(page.getByRole("button", { name: "Change the leader key" })).toBeVisible()
    await shot("settings-on")
    await page.keyboard.press("Escape")
  })

  const phoneFamilies = async () => {
    for (const key of ["j", "/", "i", "?"]) {
      await page.keyboard.press(key)
      await expect(hint).toHaveCount(0)
      await expect(nextKeys).toHaveCount(0)
      await expect(page.getByRole("dialog")).toHaveCount(0)
      await expect(page.getByRole("search")).toHaveCount(0)
    }
  }

  // Reach the other areas with the same table: files and sessions for the
  // area walk at both widths; the area-specific steps below run only on a
  // desktop because a phone has no Vim mode switch and returns after its walk.
  const sidebarOne = `Sidebar one ${run}`
  const sidebarTwo = `Sidebar two ${run}`
  const sidebarOneId = await seedSession(sidebarOne)
  const sidebarTwoId = await seedSession(sidebarTwo)
  const longFile = `vim-long-${run}.ts`
  const diffFile = `vim-diff-${run}.ts`
  const previewFile = `vim-preview-${run}.html`
  const git = (...args) => execFileSync("git", ["-C", demo, ...args]).toString()
  writeFileSync(`${demo}/${longFile}`, Array.from({ length: 500 }, (_, i) => `export const vimLong${i} = ${i} // ${run}`).join("\n") + "\n")
  writeFileSync(`${demo}/${diffFile}`, Array.from({ length: 20 }, (_, i) => `export const vimDiff${i} = ${i} // ${run}`).join("\n") + "\n")
  git("add", longFile, diffFile)
  git("-c", "user.name=drive", "-c", "user.email=drive@example.test", "commit", "-qm", `add vim reach files ${run}`)
  writeFileSync(`${demo}/${diffFile}`, Array.from({ length: 300 }, (_, i) => `export const vimDiff${i} = ${i * 2} // ${run}`).join("\n") + "\n")
  writeFileSync(`${demo}/${previewFile}`, `<!doctype html><html><head><meta charset="utf-8"><title>Vim preview ${run}</title><style>html,body{margin:0}body{font:16px/24px sans-serif}#tall{height:4000px;padding:16px}#field{display:block;margin:16px;width:240px}#claimed{display:inline-block;margin:16px;padding:4px 8px}</style></head><body><h1>Preview ${run}</h1><div id="tall">A tall page for Vim scrolling ${run}.</div><input id="field" aria-label="Preview field"><div id="claimed" tabindex="0" role="button">Claimed</div><script>document.getElementById("claimed").addEventListener("keydown", function (event) { if (event.key === "j") { event.preventDefault(); this.textContent = "Claimed j ${run}"; } });</script></body></html>\n`)

  if (phone) {
    await step("key-by-area walk at phone width: sidebar keeps native keys", async () => {
      await openWithVim("/")
      const back = page.getByRole("button", { name: "Back to Sessions" })
      if (await back.waitFor({ timeout: 3000 }).then(() => true, () => false)) await back.click()
      await expect(page.locator("[data-sessions-page-bar]")).toBeVisible()
      await expect(page.getByRole("button", { name: "Search sessions" })).toBeVisible()
      const rows = page.locator("[data-sidebar-session]")
      await expect(rows.first()).toBeVisible()
      await rows.first().focus()
      const urlBefore = page.url()
      await phoneFamilies()
      expect(page.url()).toBe(urlBefore)
      // The sessions search keeps native typing.
      await page.getByRole("button", { name: "Search sessions" }).click()
      const search = page.getByPlaceholder("Search sessions")
      await expect(search).toBeFocused()
      await page.keyboard.type("j/:?i")
      await expect(search).toHaveValue("j/:?i")
      await page.keyboard.press("Escape")
      await shot("walk-sidebar")
    })

    await step("key-by-area walk at phone width: transcript keeps native keys and typing", async () => {
      await openWithVim(`/${id}`)
      const finalTurn = transcript.getByText(`Final turn ${run}`)
      await expect(finalTurn).toBeVisible()
      await finalTurn.click()
      const before = await scrollTop()
      await phoneFamilies()
      expect(await scrollTop()).toBe(before)
      await expect(input).toHaveValue("")
      await input.click()
      await page.keyboard.type("j/:?i")
      await expect(input).toHaveValue("j/:?i")
      await input.fill("")
      await shot("walk-transcript")
    })

    await step("key-by-area walk at phone width: canvas viewers keep native keys and typing", async () => {
      await openWithVim(`/${id}`)
      await send(`Look at \`${longFile}:1\``)
      const citation = page.getByRole("button", { name: `${longFile}:1`, exact: true }).last()
      await expect(citation).toBeVisible()
      await citation.click()
      const canvas = page.getByRole("complementary", { name: "Canvas" })
      const scroller = canvas.locator('[data-scroll-capture="true"]').first()
      await expect(scroller).toBeVisible()
      await scroller.focus()
      const before = await scroller.evaluate((el) => el.scrollTop)
      await phoneFamilies()
      expect(await scroller.evaluate((el) => el.scrollTop)).toBe(before)
      await canvas.getByRole("button", { name: "Find in file" }).click()
      const find = page.getByRole("search", { name: "Find in file" })
      await expect(find).toBeVisible()
      const box = find.getByRole("searchbox", { name: "Find in file" })
      await expect(box).toBeFocused()
      await page.keyboard.type("j/:?i")
      await expect(box).toHaveValue("j/:?i")
      await find.getByRole("button", { name: "Close find" }).click()
      await expect(find).toHaveCount(0)
      await shot("walk-canvas-viewer")
    })

    await step("key-by-area walk at phone width: canvas diff keeps native keys and typing", async () => {
      await openWithVim(`/${id}`)
      const changes = await openInReviewPanel("Changes", (p) => p.getByRole("region", { name: "Changes" }))
      await changes.getByRole("button", { name: `More actions for ${diffFile}` }).click()
      const menu = page.getByRole("menu").getByRole("menuitem", { name: "Open diff in tab" })
      const sheetAction = page.getByRole("dialog").getByRole("button", { name: "Open diff in tab" })
      await menu.or(sheetAction).first().click()
      const canvas = page.getByRole("complementary", { name: "Canvas" })
      await expect(canvas.getByRole("button", { name: "Find in diff" })).toBeVisible()
      const scroller = canvas.locator('[data-scroll-view]').first()
      await scroller.focus()
      const before = await scroller.evaluate((el) => el.scrollTop)
      await phoneFamilies()
      expect(await scroller.evaluate((el) => el.scrollTop)).toBe(before)
      await canvas.getByRole("button", { name: "Find in diff" }).click()
      const find = page.getByRole("search", { name: "Find in diff" })
      const box = find.getByRole("searchbox", { name: "Find in diff" })
      await expect(box).toBeFocused()
      await page.keyboard.type("j/:?i")
      await expect(box).toHaveValue("j/:?i")
      await find.getByRole("button", { name: "Close find" }).click()
      await expect(find).toHaveCount(0)
      await shot("walk-canvas-diff")
    })

    await step("key-by-area walk at phone width: preview page keeps native keys and fields", async () => {
      await openWithVim(`/${id}`)
      await send(`drive:preview {"action": "open", "path": "${previewFile}"}`)
      await expect(page.locator("p").filter({ hasText: /^Stub \(chat\): the tool finished\.$/ })).toBeVisible()
      const iframe = page.locator(`iframe[title="Preview page of ${previewFile}"]`)
      if (!(await iframe.isVisible())) await page.getByRole("button", { name: "Open in Preview" }).last().click()
      await expect(iframe).toBeVisible()
      const frame = page.frameLocator(`iframe[title="Preview page of ${previewFile}"]`)
      const heading = frame.getByRole("heading", { name: `Preview ${run}` })
      await expect(heading).toBeVisible()
      const frameBody = frame.locator("body")
      const frameScroll = () => frameBody.evaluate(() => window.scrollY)
      await heading.click()
      const before = await frameScroll()
      await phoneFamilies()
      expect(await frameScroll()).toBe(before)
      const field = frame.getByRole("textbox", { name: "Preview field" })
      await field.click()
      await page.keyboard.type("j/:?i")
      await expect(field).toHaveValue("j/:?i")
      await expect(input).toHaveValue("")
      await shot("walk-preview")
    })
  }

  if (phone) return

  await step("the leader key is recorded beside the switch and drives the prefix and the box", async () => {
    await openKeyboardSettings()
    const leaderRow = page.locator("li", { has: page.getByText("Leader key", { exact: true }) })
    const status = settings.getByRole("status")
    await expect(leaderRow.getByText("Space", { exact: true })).toBeVisible()
    const change = page.getByRole("button", { name: "Change the leader key" })
    await change.click()
    await expect(page.getByRole("button", { name: "Press the new key for the leader key" })).toBeFocused()
    await page.keyboard.press("j")
    await expect(status).toHaveText("That key is already used for Move down. Press another, or Escape to cancel.")
    await page.keyboard.press("Escape")
    await expect(change).toBeVisible()
    await change.click()
    await page.keyboard.press(",")
    await expect(leaderRow.getByText(",", { exact: true })).toBeVisible()
    await expect(status).toHaveText("Leader key: ,")
    await page.keyboard.press("Escape")
    // The recorded leader persists on this device across a reload and opens the box.
    await openWithVim("/")
    await expect.poll(async () => {
      await page.keyboard.press(",")
      return nextKeys.count()
    }, { timeout: 5000 }).toBeGreaterThan(0)
    await expect.poll(boxRows).toContain("w")
    await page.keyboard.press("Escape")
    await expect(nextKeys).toHaveCount(0)
    await openKeyboardSettings()
    await page.getByRole("button", { name: "Change the leader key" }).click()
    await page.keyboard.press("Space")
    await expect(page.locator("li", { has: page.getByText("Leader key", { exact: true }) }).getByText("Space", { exact: true })).toBeVisible()
    await expect(settings.getByRole("status")).toHaveText("Leader key: Space")
    await page.keyboard.press("Escape")
  })

  await step("k reads back up the transcript and offers Jump to latest", async () => {
    await openWithVim(`/${id}`)
    const finalTurn = transcript.getByText(`Final turn ${run}`)
    await expect(finalTurn).toBeVisible()
    // The composer holds focus on open, so click the reading surface first:
    // a bare j or k in a field keeps typing.
    await finalTurn.click()
    await expect(input).not.toBeFocused()
    await settleTranscriptHeight()
    // Reading up moves the view away from the live end; absolute scrollTop can
    // rise if content lands above while reading, so measure the end distance.
    const before = await fromEnd()
    await page.keyboard.press("k")
    await expect.poll(fromEnd).toBeGreaterThan(before + 40)
    await expect(page.getByRole("button", { name: /^Jump to latest/ }).first()).toBeVisible()
  })

  await step("j scrolls the transcript down again, three lines at a time", async () => {
    const before = await fromEnd()
    await page.keyboard.press("j")
    await expect.poll(fromEnd).toBeLessThan(before)
  })

  await step("Mod+D and Ctrl+u do not scroll or type, z is swallowed, and PageUp and PageDown stay native", async () => {
    await transcript.getByText(`Final turn ${run}`).click()
    await expect(input).not.toBeFocused()
    await page.keyboard.press("Shift+G")
    await expect.poll(fromEnd).toBeLessThanOrEqual(1)
    // Mod+D is the app's canvas toggle (Ctrl+D on Linux, Meta+D on macOS).
    // Opening the canvas reflows the transcript and can bring in rows, so the
    // live end moves by itself; wait for the pair to restore the canvas, then
    // check Vim kept the reading position at the live end and typed nothing.
    const canvas = page.getByRole("complementary", { name: "Canvas" })
    const canvasWasVisible = await canvas.isVisible()
    await page.keyboard.press("ControlOrMeta+d")
    await expect.poll(() => canvas.isVisible()).toBe(!canvasWasVisible)
    await expect(input).toHaveValue("")
    await page.keyboard.press("ControlOrMeta+d")
    await expect.poll(() => canvas.isVisible()).toBe(canvasWasVisible)
    await expect.poll(fromEnd).toBeLessThanOrEqual(1)
    // Closing the canvas returns focus to the composer by the app's own focus
    // rule; click the reading area again so the next keys test the Vim gate.
    await transcript.getByText(`Final turn ${run}`).click()
    await expect(input).not.toBeFocused()
    const afterD = await scrollTop()
    await page.keyboard.press("Control+u")
    expect(await scrollTop()).toBe(afterD)
    await page.keyboard.press("z")
    expect(await scrollTop()).toBe(afterD)
    await expect(input).toHaveValue("")
    await expect(hint).toBeVisible()
    const prevented = await page.evaluate(() => {
      const target = document.activeElement ?? document.body
      const keys = [["u", true], ["PageUp", false], ["PageDown", false]]
      return keys.map(([key, ctrlKey]) => {
        const event = new KeyboardEvent("keydown", { key, ctrlKey, bubbles: true, cancelable: true })
        target.dispatchEvent(event)
        return event.defaultPrevented
      })
    })
    expect(prevented).toEqual([false, false, false])
  })

  await step("gg goes to the top and G to the bottom of the transcript", async () => {
    // The transcript draws a window of turns, and Home loads the older page as
    // it reaches the edge. Wait for those turns to land before the second gg:
    // the view hold keeps the old top while they come in, so a second gg sent
    // before they land would be moved back down when the page arrives.
    const pageHeight = await transcript.evaluate((el) => el.scrollHeight)
    await page.keyboard.press("g")
    await page.keyboard.press("g")
    await expect.poll(fromEnd).toBeGreaterThan(1000)
    await expect.poll(() => transcript.evaluate((el) => el.scrollHeight)).toBeGreaterThan(pageHeight)
    await page.keyboard.press("g")
    await page.keyboard.press("g")
    await expect.poll(scrollTop).toBe(0)
    await page.keyboard.press("Shift+G")
    await expect.poll(fromEnd).toBeLessThanOrEqual(1)
  })

  await step("a prefix opens the next-keys box at the lower right, Backspace goes up a level and Esc ends it", async () => {
    const leaderKeys = ["r", "R", "/", ":", "?", "g", "w"]
    // The canvas is closed here, so no tab row could do anything.
    const gKeys = ["g", "i"]
    // From the bottom the first g g reveals the window's earlier turns and
    // holds the view, so a second g g reaches the very first turn.
    await goFirst()
    await page.keyboard.press("g")
    await expect(nextKeys).toBeVisible()
    await expect.poll(boxRows).toEqual(gKeys)
    await expect(nextKeys.getByText("Go to the first item", { exact: true })).toBeVisible()
    await expect(nextKeys.getByText("Write a message from anywhere", { exact: true })).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(nextKeys).toHaveCount(0)
    await expect.poll(scrollTop).toBe(0)
    // Space opens the leader wait and the top level of the key table, and no
    // longer pages the transcript.
    await page.keyboard.press("Space")
    await expect(nextKeys).toBeVisible()
    await expect.poll(boxRows).toEqual(leaderKeys)
    await expectLowerRight(nextKeys)
    await expect.poll(scrollTop).toBe(0)
    await shot("leader-box")
    // A group key opens its next level; Backspace goes back up to the top.
    await page.keyboard.press("g")
    await expect.poll(boxRows).toEqual(gKeys)
    await expect(nextKeys.getByText("Go to the first item", { exact: true })).toBeVisible()
    await page.keyboard.press("Backspace")
    await expect.poll(boxRows).toEqual(leaderKeys)
    await page.keyboard.press("Escape")
    await expect(nextKeys).toHaveCount(0)
    // A key the leader menu leaves unlisted still runs.
    await page.keyboard.press("Space")
    await expect(nextKeys).toBeVisible()
    await page.keyboard.press("j")
    await expect.poll(scrollTop).toBeGreaterThan(0)
    await expect(nextKeys).toHaveCount(0)
  })

  await step("Space w then h, j, k or l moves by direction, and bare w is gone", async () => {
    const focusedRegion = () => page.evaluate(() => document.activeElement?.closest("[data-focus-region]")?.getAttribute("data-focus-region") ?? "")
    const canvas = page.getByRole("complementary", { name: "Canvas" })
    if (!(await canvas.isVisible())) await page.getByRole("button", { name: "Canvas", exact: true }).click()
    await expect(canvas).toBeVisible()
    // Clicking chat text leaves nothing focused: Space opens the leader there.
    const clickChat = () => transcript.getByText(/First turn /).click()
    await clickChat()
    await page.keyboard.press("Space")
    await expect(nextKeys).toBeVisible()
    await expect.poll(boxRows).toEqual(["r", "R", "/", ":", "?", "g", "w"])
    await page.keyboard.press("w")
    await expect.poll(boxRows).toEqual(["h", "j", "k", "l"])
    await expect(nextKeys.getByText("Move to the area left", { exact: true })).toBeVisible()
    await expect(nextKeys.getByText("Move to the area below", { exact: true })).toBeVisible()
    await expect(nextKeys.getByText("Move to the area above", { exact: true })).toBeVisible()
    await expect(nextKeys.getByText("Move to the area right", { exact: true })).toBeVisible()
    await shot("window-box")
    await page.keyboard.press("Escape")
    await expect(nextKeys).toHaveCount(0)
    // Bare w no longer moves between areas: it is swallowed with the write hint.
    // Clicking chat text leaves activeElement on body; the pointer press made
    // the chat the current pane without focusing it, which is the click rule.
    await clickChat()
    await page.keyboard.press("w")
    await expect(hint).toBeVisible()
    await expect(nextKeys).toHaveCount(0)
    // Space w then l moves right to the canvas; h goes back, j down, k up.
    await page.keyboard.press("Space")
    await page.keyboard.press("w")
    await page.keyboard.press("l")
    await expect.poll(focusedRegion).toBe("dock")
    await expect(nextKeys).toHaveCount(0)
    // Right after the move Space w still works, even with a canvas control focused.
    await page.keyboard.press("Space")
    await page.keyboard.press("w")
    await page.keyboard.press("h")
    await expect.poll(focusedRegion).toBe("transcript")
    await page.keyboard.press("Space")
    await page.keyboard.press("w")
    await page.keyboard.press("j")
    await expect.poll(focusedRegion).toBe("composer")
    await expect(input).not.toBeFocused()
    await shot("window-composer")
    await page.keyboard.press("Space")
    await page.keyboard.press("w")
    await page.keyboard.press("k")
    await expect.poll(focusedRegion).toBe("transcript")
    // A text field keeps Space w and its keys as typing.
    await input.click()
    await page.keyboard.type("w h")
    await expect(input).toHaveValue("w h")
    await input.fill("")
    await page.keyboard.press("Escape")
    await expect(input).not.toBeFocused()
    await expect.poll(focusedRegion).toBe("transcript")
  })

  await step("a bare letter never types: the quiet hint names i, which puts focus in the composer", async () => {
    // g g left the view at the top, where the first turn is on screen.
    await transcript.getByText(/First turn /).click()
    await expect(input).not.toBeFocused()
    await expect(input).toHaveValue("")
    await page.keyboard.press("h")
    await expect(input).toHaveValue("")
    // x has no entry in the table: nothing moves, nothing types, i is offered.
    await page.keyboard.press("x")
    await expect(input).toHaveValue("")
    await expect(hint).toBeVisible()
    await page.keyboard.press("q")
    await page.keyboard.press("7")
    await expect(input).toHaveValue("")
    await expect(hint).toBeVisible()
    await shot("write-hint")
    await page.keyboard.press("i")
    await expect(input).toBeFocused()
    await expect(hint).toHaveCount(0)
    // A real text field still keeps every key.
    await page.keyboard.type("h")
    await expect(input).toHaveValue("h")
    await page.keyboard.press("Backspace")
    await expect(input).toHaveValue("")
  })

  await step("Space presses a focused button while the leader still waits off controls", async () => {
    const jump = page.getByRole("button", { name: /^Jump to latest/ }).first()
    await expect(jump).toBeVisible()
    await jump.focus()
    await expect(jump).toBeFocused()
    await page.keyboard.press("Space")
    await expect.poll(fromEnd).toBeLessThanOrEqual(1)
    await expect(hint).toHaveCount(0)
  })

  await step(": opens the command palette and ? the keyboard shortcuts sheet", async () => {
    await transcript.getByText(`Final turn ${run}`).click()
    await page.keyboard.press(":")
    const palette = page.getByRole("dialog", { name: "Command palette" })
    await expect(palette).toBeVisible()
    await expect(palette.getByRole("combobox")).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(palette).toHaveCount(0)
    await transcript.getByText(`Final turn ${run}`).click()
    await page.keyboard.press("?")
    const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" })
    await expect(sheet).toBeVisible()
    await expect(sheet.getByRole("heading", { name: "Vim keybindings", exact: true })).toBeVisible()
    await expect(sheet.getByText("Find in the area in front", { exact: true })).toBeVisible()
    await expect(sheet.getByText("Next match", { exact: true })).toBeVisible()
    await expect(sheet.getByText("Previous match", { exact: true })).toBeVisible()
    await expect(sheet.getByText("Write a message from anywhere", { exact: true })).toBeVisible()
    await expect(sheet.getByText("Reload the window", { exact: true })).toBeVisible()
    await expect(sheet.getByText("Move to the area left", { exact: true })).toBeVisible()
    await expect(sheet.getByText("Move to the area right", { exact: true })).toBeVisible()
    await expect(sheet.getByText("Move to the previous area", { exact: true })).toHaveCount(0)
    await page.keyboard.press("Escape")
    await expect(sheet).toHaveCount(0)
  })

  await step("/ finds in the transcript and n and N step its matches", async () => {
    await transcript.getByText(`Final turn ${run}`).click()
    await page.keyboard.press("/")
    const find = page.getByRole("search", { name: "Find in session" })
    await expect(find).toBeVisible()
    const box = find.getByRole("searchbox", { name: "Find in session" })
    await expect(box).toBeFocused()
    await box.fill("turn")
    const count = find.getByRole("status")
    await expect.poll(async () => (await count.textContent()) ?? "").toMatch(/^1 of \d+$/)
    const first = (await count.textContent()) ?? ""
    const total = first.split(" of ")[1]
    // Enter keeps the match and leaves the field, so n and N step.
    await page.keyboard.press("Enter")
    await expect(box).not.toBeFocused()
    await page.keyboard.press("n")
    await expect(count).toHaveText(`2 of ${total}`)
    await expect(box).toHaveValue("turn")
    await shot("chat-find-n")
    await page.keyboard.press("Shift+N")
    await expect(count).toHaveText(`1 of ${total}`)
    // Esc closes the bar and stays on the chat: the next keys are commands.
    await page.keyboard.press("Escape")
    await expect(find).toHaveCount(0)
    await expect(transcript).toBeFocused()
    await page.keyboard.press("j")
    await expect(input).toHaveValue("")
    await shot("chat-find-closed")
    await page.keyboard.press("/")
    await expect(box).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(find).toHaveCount(0)
    await expect(transcript).toBeFocused()
    // The same Esc from the message box area, reached with the area keys.
    await page.keyboard.press("/")
    // The last turn, so the transcript stays at its end for the next step.
    await box.fill(`Final turn ${run}`)
    await expect(count).toHaveText(/^1 of \d+$/)
    await page.keyboard.press("Enter")
    await page.keyboard.press("Control+j")
    await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-focus-region"))).toBe("composer")
    await shot("chat-find-composer-area")
    await page.keyboard.press("Escape")
    await expect(find).toHaveCount(0)
    await expect(input).toHaveValue("")
    await shot("chat-find-composer-area-closed")
  })

  await step("Esc closes chat find during a running turn without starting to stop it", async () => {
    await transcript.getByText(`Final turn ${run}`).click()
    await page.keyboard.press("i")
    await send(`drive:shell ${JSON.stringify({ command: "sleep 20", description: `Hold ${run}` })}`)
    const stop = page.getByRole("button", { name: "Stop generation" })
    await expect(stop).toBeVisible()
    await transcript.getByText(`Final turn ${run}`).click()
    await page.keyboard.press("/")
    const find = page.getByRole("search", { name: "Find in session" })
    await find.getByRole("searchbox", { name: "Find in session" }).fill("turn")
    await expect(find.getByRole("status")).toHaveText(/^1 of \d+$/)
    await page.keyboard.press("Enter")
    await page.keyboard.press("Escape")
    await expect(find).toHaveCount(0)
    await expect(page.getByText("esc again to stop")).toHaveCount(0)
    await expect(stop).toBeVisible()
    await shot("chat-find-closed-running")
    await stop.click()
    await expect(stop).toHaveCount(0)
  })

  await step("g i puts focus in the composer from the transcript", async () => {
    await transcript.getByText(`Final turn ${run}`).click()
    await expect(input).not.toBeFocused()
    await page.keyboard.press("g")
    await expect(nextKeys).toBeVisible()
    await expect.poll(boxRows).toContain("i")
    await page.keyboard.press("i")
    await expect(input).toBeFocused()
    await expect(nextKeys).toHaveCount(0)
  })

  await step("Esc leaves the composer with the draft kept", async () => {
    await input.click()
    await input.fill(`keep draft ${run}`)
    await page.keyboard.press("Escape")
    await expect(input).not.toBeFocused()
    await expect(input).toHaveValue(`keep draft ${run}`)
    await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-focus-region") ?? "")).toBe("transcript")
    await input.fill("")
  })

  await step("the shortcuts sheet lists the mode's keys from the one key table", async () => {
    await transcript.getByText(`Final turn ${run}`).click()
    await page.keyboard.press("ControlOrMeta+/")
    const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" })
    await expect(sheet.getByRole("heading", { name: "Vim keybindings", exact: true })).toBeVisible()
    await expect(sheet.getByText("Go to the first item", { exact: true })).toBeVisible()
    await expect(sheet.getByText("Go to the last item", { exact: true })).toBeVisible()
    await expect(sheet.getByText("Go to the previous session", { exact: true })).toBeVisible()
    await expect(sheet.getByText("Go to the next canvas tab", { exact: true })).toBeVisible()
    await expect(sheet.getByText("Open the last canvas tab", { exact: true })).toBeVisible()
    await expect(sheet.getByText("Write a message", { exact: true })).toBeVisible()
    await expect(sheet.getByText("Find in the area in front", { exact: true })).toBeVisible()
    await expect(sheet.getByText("Next match", { exact: true })).toBeVisible()
    await expect(sheet.getByText("Previous match", { exact: true })).toBeVisible()
    await expect(sheet.getByText("Write a message from anywhere", { exact: true })).toBeVisible()
    await expect(sheet.getByText("Reload the window", { exact: true })).toBeVisible()
    await expect(sheet.getByText("Leader key", { exact: true })).toBeVisible()
    await expect(sheet.getByText("Scroll the area in front three lines")).toHaveCount(0)
    await sheet.getByRole("heading", { name: "Vim keybindings", exact: true }).scrollIntoViewIfNeeded()
    await shot("sheet")
    await page.keyboard.press("Escape")
    await expect(sheet).toHaveCount(0)
  })

  await step("R reloads the window and the mode stays on", async () => {
    await transcript.getByText(`Final turn ${run}`).click()
    await page.evaluate(() => { window.__vimMarker = "before-reload" })
    await Promise.all([page.waitForEvent("load"), page.keyboard.press("Shift+R")])
    await expect(page.getByLabel("Transcript", { exact: true }).getByText(`Final turn ${run}`)).toBeVisible()
    await expect.poll(() => page.evaluate(() => window.__vimMarker ?? null)).toBeNull()
  })

  await step("keys pressed while the key table is still loading never type", async () => {
    let release
    const held = new Promise((resolve) => { release = resolve })
    const keyTable = /\/vim-bindings\./
    await page.route(keyTable, async (route) => { await held; await route.continue() })
    const asked = page.waitForRequest(keyTable)
    await open(`/${id}`)
    await asked
    const finalTurn = transcript.getByText(`Final turn ${run}`)
    await finalTurn.click()
    await expect(input).not.toBeFocused()
    await page.keyboard.type("wlww")
    await expect(input).toHaveValue("")
    await expect(input).not.toBeFocused()
    await shot("loading-keys")
    release()
    // Once it arrives the same keys are commands again.
    await expect.poll(async () => {
      await page.keyboard.press("x")
      return hint.count()
    }).toBeGreaterThan(0)
    await expect(input).toHaveValue("")
    await page.unroute(keyTable)
  })

  await step("stored Vim mode switches off and unmounts its bindings at phone width", async () => {
    await page.evaluate(() => {
      const raw = JSON.parse(localStorage.getItem("oa.display.v1") ?? '{"state":{},"version":0}')
      raw.state = { ...raw.state, vimMode: true }
      localStorage.setItem("oa.display.v1", JSON.stringify(raw))
    })
    await page.setViewportSize({ width: 402, height: 874 })
    await transcript.getByText(`Final turn ${run}`).click()
    await page.keyboard.press("x")
    await page.keyboard.press("Space")
    await page.keyboard.press("g")
    await expect(hint).toHaveCount(0)
    await expect(nextKeys).toHaveCount(0)
    await input.click()
    await page.keyboard.type("phone width")
    await expect(input).toHaveValue("phone width")
    await input.fill("")
    await shot("phone-width-vim-off")
    // Back at desktop width, the stored switch runs Vim mode again.
    await page.setViewportSize({ width: 1440, height: 900 })
    await transcript.getByText(`Final turn ${run}`).click()
    await page.keyboard.press("x")
    await expect(hint).toBeVisible()
    await page.keyboard.press("i")
    await expect(input).toBeFocused()
    await expect(hint).toHaveCount(0)
    await transcript.getByText(`Final turn ${run}`).click()
  })

  await step("the sidebar walks rows with j and k, climbs and folds with h, enters with l, and Enter opens the row", async () => {
    await openWithVim(`/${id}`)
    const list = page.getByRole("complementary").first()
    const header = list.getByRole("button", { name: "Open workspace demo", exact: true })
    const collapse = list.getByRole("button", { name: "Collapse workspace demo", exact: true })
    const expand = list.getByRole("button", { name: "Expand workspace demo", exact: true })
    await expect(header).toBeVisible()
    if (await expand.isVisible()) await expand.click()
    await expect(collapse).toBeVisible()
    await header.focus()
    await expect(header).toBeFocused()
    // h folds an open workspace and l opens it again, like Left and Right.
    await page.keyboard.press("h")
    await expect(header).toHaveAttribute("aria-description", "Collapsed")
    await page.keyboard.press("l")
    await expect(header).toHaveAttribute("aria-description", "Expanded")
    // l on the open workspace steps into its first session row.
    await page.keyboard.press("l")
    await expect.poll(() => page.evaluate(() => document.activeElement?.hasAttribute("data-sidebar-session") ?? false)).toBe(true)
    const firstText = await page.evaluate(() => document.activeElement?.textContent ?? "")
    await page.keyboard.press("j")
    await expect.poll(() => page.evaluate(() => document.activeElement?.textContent ?? "")).not.toBe(firstText)
    await page.keyboard.press("k")
    await expect.poll(() => page.evaluate(() => document.activeElement?.textContent ?? "")).toBe(firstText)
    // h climbs from a session row to its workspace heading.
    await page.keyboard.press("h")
    await expect(header).toBeFocused()
    // Walk to the second seeded row and open it with Enter.
    await page.keyboard.press("j")
    await expect.poll(() => page.evaluate(() => document.activeElement?.hasAttribute("data-sidebar-session") ?? false)).toBe(true)
    for (let i = 0; i < 12; i++) {
      const text = await page.evaluate(() => document.activeElement?.textContent ?? "")
      if (text.includes(sidebarTwo)) break
      await page.keyboard.press("j")
    }
    await expect.poll(() => page.evaluate(() => document.activeElement?.textContent ?? "")).toContain(sidebarTwo)
    await page.keyboard.press("Enter")
    await expect(page.getByLabel("Transcript").getByText(`Stub reply (chat): ${sidebarTwo}`)).toBeVisible()
    expect(sessionId()).toBe(sidebarTwoId)
    // The sibling seeded row is also a session; keep its id checked so both seeds prove their turn.
    expect(sidebarOneId).not.toBe(sidebarTwoId)
  })

  await step("H and L step sessions through the session switcher from the transcript", async () => {
    await openWithVim(`/${sidebarTwoId}`)
    const reading = page.getByLabel("Transcript").getByText(`Stub reply (chat): ${sidebarTwo}`)
    await expect(reading).toBeVisible()
    await reading.click()
    await expect(input).not.toBeFocused()
    const startId = sessionId()
    await page.keyboard.press("Shift+H")
    await expect.poll(() => sessionId()).not.toBe(startId)
    await expect(reading).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-focus-region") ?? "")).toBe("transcript")
    // The step returns focus to the reading area, so the opposite key steps
    // back without a click and the composer stays empty.
    await page.keyboard.press("Shift+L")
    await expect.poll(() => sessionId()).toBe(startId)
    await expect(reading).toBeVisible()
    await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-focus-region") ?? "")).toBe("transcript")
    await expect(input).toHaveValue("")
  })

  let viewerId = ""
  await step("file and diff viewers scroll on j and k, and g g and G reach their ends", async () => {
    // A fresh chat keeps the citation reply on the first screen, as viewers.mjs does.
    await newSessionInDemo()
    await send(`Look at \`${longFile}:1\``)
    await expect.poll(() => sessionId() ?? "").not.toBe("")
    viewerId = sessionId() ?? ""
    await page.getByRole("button", { name: `${longFile}:1`, exact: true }).click()
    const canvas = page.getByRole("complementary", { name: "Canvas" })
    await expect(canvas.getByRole("button", { name: "Add comment for line 1" })).toBeVisible()
    const fileScroller = canvas.locator('[data-scroll-capture="true"]').first()
    await fileScroller.focus()
    await expect(fileScroller).toBeFocused()
    const fileTop = () => fileScroller.evaluate((el) => el.scrollTop)
    const fileBefore = await fileTop()
    await page.keyboard.press("j")
    await expect.poll(fileTop).toBeGreaterThan(fileBefore)
    await page.keyboard.press("k")
    await expect.poll(fileTop).toBe(fileBefore)
    await page.keyboard.press("g")
    await page.keyboard.press("g")
    await expect.poll(fileTop).toBe(0)
    await page.keyboard.press("Shift+G")
    await expect.poll(fileTop).toBeGreaterThan(100)
    await page.keyboard.press("k")
    await expect.poll(fileTop).toBeLessThan(await fileScroller.evaluate((el) => el.scrollHeight - el.clientHeight))

    const changes = await openInReviewPanel("Changes", (p) => p.getByRole("region", { name: "Changes" }))
    await changes.getByRole("button", { name: `More actions for ${diffFile}` }).click()
    await page.getByRole("menu").getByRole("menuitem", { name: "Open diff in tab" }).click()
    const tab = page.getByRole("complementary", { name: "Canvas" })
    await expect(tab.getByRole("button", { name: "Find in diff" })).toBeVisible()
    const diffScroller = tab.locator('[data-scroll-view]').first()
    await diffScroller.focus()
    await expect(diffScroller).toBeFocused()
    const diffTop = () => diffScroller.evaluate((el) => el.scrollTop)
    const diffBefore = await diffTop()
    await page.keyboard.press("j")
    await expect.poll(diffTop).toBeGreaterThan(diffBefore)
    await page.keyboard.press("k")
    await expect.poll(diffTop).toBe(diffBefore)
    await page.keyboard.press("g")
    await page.keyboard.press("g")
    await expect.poll(diffTop).toBe(0)
    await page.keyboard.press("Shift+G")
    await expect.poll(diffTop).toBeGreaterThan(100)
  })

  await step("/ finds in the file viewer and n and N step its matches", async () => {
    const canvas = page.getByRole("complementary", { name: "Canvas" })
    // The diff tab from the step above is in front and has its own find bar.
    const diffScroller = canvas.locator('[data-scroll-view]').first()
    await diffScroller.focus()
    await page.keyboard.press("/")
    const diffFind = page.getByRole("search", { name: "Find in diff" })
    await expect(diffFind).toBeVisible()
    await expect(diffFind.getByRole("searchbox", { name: "Find in diff" })).toBeFocused()
    await diffFind.getByRole("button", { name: "Close find" }).click()
    await expect(diffFind).toHaveCount(0)
    // The file's preview tab was replaced by the diff; open it again from its citation and step its matches.
    const citation = page.getByRole("button", { name: `${longFile}:1`, exact: true })
    await expect(citation).toBeVisible()
    await citation.click()
    const fileScroller = canvas.locator('[data-scroll-capture="true"]').first()
    await expect(fileScroller).toBeVisible()
    await fileScroller.focus()
    await page.keyboard.press("/")
    const find = page.getByRole("search", { name: "Find in file" })
    await expect(find).toBeVisible()
    const box = find.getByRole("searchbox", { name: "Find in file" })
    await expect(box).toBeFocused()
    await box.fill("vimLong")
    const count = find.getByRole("status")
    await expect(count).toHaveText("1 of 500")
    await page.keyboard.press("Enter")
    await expect(fileScroller).toBeFocused()
    await page.keyboard.press("n")
    await expect(count).toHaveText("2 of 500")
    await expect(box).toHaveValue("vimLong")
    await shot("file-find-n")
    await page.keyboard.press("Shift+N")
    await expect(count).toHaveText("1 of 500")
    await page.keyboard.press("Escape")
    await expect(find).toHaveCount(0)
    await expect(fileScroller).toBeFocused()
    await expect(input).toHaveValue("")
    await shot("file-find-closed")
    // Esc from the find field itself also lands on the file.
    await page.keyboard.press("/")
    await expect(box).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(find).toHaveCount(0)
    await expect(fileScroller).toBeFocused()
    // A maximized canvas gives Esc to its open find bar first, then restores.
    await canvas.getByRole("button", { name: /^Maximize canvas/ }).click()
    await fileScroller.focus()
    await page.keyboard.press("/")
    await box.fill("vimLong")
    await page.keyboard.press("Enter")
    await page.keyboard.press("Escape")
    await expect(find).toHaveCount(0)
    await expect(page.locator("[data-dock-maximized]")).toHaveCount(1)
    await page.keyboard.press("Escape")
    await expect(page.locator("[data-dock-maximized]")).toHaveCount(0)
  })

  await step("beside the Dashboard, Esc closes the file's find bar and keeps the canvas", async () => {
    await page.keyboard.press("ControlOrMeta+e")
    await expect(page).toHaveURL(/\/dashboard$/)
    const canvas = page.getByRole("complementary", { name: "Canvas" })
    const fileScroller = canvas.locator('[data-scroll-capture="true"]').first()
    const find = page.getByRole("search", { name: "Find in file" })
    const box = find.getByRole("searchbox", { name: "Find in file" })
    await fileScroller.focus()
    await page.keyboard.press("/")
    await box.fill("vimLong")
    await page.keyboard.press("Enter")
    await page.keyboard.press("Escape")
    await expect(find).toHaveCount(0)
    await expect(fileScroller).toBeVisible()
    await shot("dashboard-find-closed")
    await page.keyboard.press("ControlOrMeta+e")
    await expect(page).not.toHaveURL(/\/dashboard$/)
  })

  await step("the canvas tab strip takes h and l as previous and next tab, moving focus", async () => {
    const canvas = page.getByRole("complementary", { name: "Canvas" })
    const active = canvas.locator('button[aria-current="true"]').first()
    await expect(active).toBeVisible()
    const before = (await active.innerText()).trim()
    await active.focus()
    await expect(active).toBeFocused()
    await page.keyboard.press("h")
    const afterH = (await canvas.locator('button[aria-current="true"]').first().innerText()).trim()
    expect(afterH).not.toBe(before)
    await expect(canvas.locator('button[aria-current="true"]').first()).toBeFocused()
    await page.keyboard.press("l")
    await expect.poll(async () => (await canvas.locator('button[aria-current="true"]').first().innerText()).trim()).toBe(before)
    await expect(canvas.locator('button[aria-current="true"]').first()).toBeFocused()
  })

  await step("at desktop width, Ctrl+h, j, k, l and Space w h, j, k, l move from each pane", async () => {
    const area = () => page.evaluate(() => document.activeElement?.closest("[data-focus-region]")?.getAttribute("data-focus-region") ?? "")
    const ctrl = async (key) => { await page.keyboard.press(`Control+${key}`); return area() }
    const leaderMove = async (key) => {
      await page.keyboard.press("Space")
      await page.keyboard.press("w")
      await page.keyboard.press(key)
      return area()
    }
    const focusArea = async (target) => {
      for (let i = 0; i < 6 && (await area()) !== target; i++) await page.keyboard.press("F6")
      expect(await area()).toBe(target)
    }
    await openWithVim(`/${viewerId}`)
    await settleRestoredTerminalFocus()
    const canvas = page.getByRole("complementary", { name: "Canvas" })
    await expect(canvas).toBeVisible()
    await focusArea("transcript")
    // From the chat: h left, j down, l right, k up stays.
    expect(await ctrl("h")).toBe("sidebar")
    expect(await ctrl("l")).toBe("transcript")
    expect(await ctrl("j")).toBe("composer")
    expect(await ctrl("k")).toBe("transcript")
    expect(await ctrl("l")).toBe("dock")
    expect(await ctrl("h")).toBe("transcript")
    expect(await ctrl("k")).toBe("transcript")
    // From the message box area: h left, l right, j down stays, k up.
    expect(await ctrl("j")).toBe("composer")
    expect(await ctrl("h")).toBe("sidebar")
    await focusArea("transcript")
    expect(await ctrl("j")).toBe("composer")
    expect(await ctrl("l")).toBe("dock")
    await focusArea("transcript")
    expect(await ctrl("j")).toBe("composer")
    expect(await ctrl("j")).toBe("composer")
    expect(await ctrl("k")).toBe("transcript")
    // From the canvas: h left, l, j and k stay, no wrap in any direction.
    expect(await ctrl("l")).toBe("dock")
    expect(await ctrl("h")).toBe("transcript")
    expect(await ctrl("l")).toBe("dock")
    expect(await ctrl("l")).toBe("dock")
    expect(await ctrl("j")).toBe("dock")
    expect(await ctrl("k")).toBe("dock")
    // From the sidebar: l right, h, j and k stay.
    await focusArea("transcript")
    expect(await ctrl("h")).toBe("sidebar")
    expect(await ctrl("h")).toBe("sidebar")
    expect(await ctrl("j")).toBe("sidebar")
    expect(await ctrl("k")).toBe("sidebar")
    expect(await ctrl("l")).toBe("transcript")
    // The same four directions under Space w, from each pane.
    await focusArea("transcript")
    expect(await leaderMove("l")).toBe("dock")
    expect(await leaderMove("h")).toBe("transcript")
    expect(await leaderMove("j")).toBe("composer")
    expect(await leaderMove("k")).toBe("transcript")
    expect(await leaderMove("h")).toBe("sidebar")
    expect(await leaderMove("l")).toBe("transcript")
    expect(await ctrl("j")).toBe("composer")
    expect(await leaderMove("l")).toBe("dock")
    expect(await leaderMove("h")).toBe("transcript")
    expect(await ctrl("l")).toBe("dock")
    expect(await leaderMove("h")).toBe("transcript")
    expect(await leaderMove("l")).toBe("dock")
    expect(await leaderMove("l")).toBe("dock")
    await focusArea("transcript")
    expect(await ctrl("h")).toBe("sidebar")
    expect(await leaderMove("h")).toBe("sidebar")
    expect(await leaderMove("l")).toBe("transcript")
    await shot("pane-moves")
  })

  await step("after a send, Vim mode leaves the box for the chat and i writes again", async () => {
    const area = () => page.evaluate(() => document.activeElement?.closest("[data-focus-region]")?.getAttribute("data-focus-region") ?? "")
    await input.click()
    await input.fill(`after send ${run}`)
    await page.keyboard.press("Enter")
    await expect.poll(area).toBe("transcript")
    await expect(input).not.toBeFocused()
    await expect(input).toHaveValue("")
    await page.keyboard.press("i")
    await expect(input).toBeFocused()
    // The message box keeps the pane chords for its own editing.
    await page.keyboard.press("Control+h")
    await expect(input).toBeFocused()
    expect(await area()).toBe("composer")
    await input.fill("")
  })

  await step("a move toward the chat from a maximized canvas restores it and lands in the chat", async () => {
    const area = () => page.evaluate(() => document.activeElement?.closest("[data-focus-region]")?.getAttribute("data-focus-region") ?? "")
    const canvas = page.getByRole("complementary", { name: "Canvas" })
    await expect(canvas).toBeVisible()
    await canvas.getByRole("button", { name: /^Maximize canvas/ }).click()
    await expect(page.locator("[data-dock-maximized]")).toHaveCount(1)
    const activeTab = canvas.locator('button[aria-current="true"]').first()
    await activeTab.focus()
    await page.keyboard.press("Control+h")
    await expect(page.locator("[data-dock-maximized]")).toHaveCount(0)
    await expect(page.locator("#main")).not.toHaveAttribute("inert", "")
    await expect.poll(area).toBe("transcript")
    await shot("max-canvas-to-chat")
  })

  await step("the preview page forwards unhandled bare keys, keeps keys in a field and keeps its own j handler", async () => {
    await openWithVim(`/${viewerId}`)
    await send(`drive:preview {"action": "open", "path": "${previewFile}"}`)
    await expect(page.locator("p").filter({ hasText: /^Stub \(chat\): the tool finished\.$/ })).toBeVisible()
    const frame = page.frameLocator(`iframe[title="Preview page of ${previewFile}"]`)
    const previewHeading = frame.getByRole("heading", { name: `Preview ${run}` })
    await expect(previewHeading).toBeVisible()
    const frameBody = frame.locator("body")
    const frameScroll = () => frameBody.evaluate(() => window.scrollY)
    // Focus the page by its heading (clicking body would target its middle).
    await previewHeading.click()
    const start = await frameScroll()
    await page.keyboard.press("j")
    await expect.poll(frameScroll).toBeGreaterThan(start)
    await page.keyboard.press("k")
    await expect.poll(frameScroll).toBe(start)
    await page.keyboard.press("Shift+G")
    await expect.poll(frameScroll).toBeGreaterThan(1000)
    await page.keyboard.press("g")
    await page.keyboard.press("g")
    await expect.poll(frameScroll).toBe(0)
    // x has no table entry: it is swallowed and offers i, never typing.
    await page.keyboard.press("x")
    await expect(hint).toBeVisible()
    await expect(input).toHaveValue("")
    await page.keyboard.press("i")
    await expect(input).toBeFocused()
    await expect(hint).toHaveCount(0)
    // A field in the page keeps every key, and the composer stays empty.
    const field = frame.getByRole("textbox", { name: "Preview field" })
    await field.click()
    await page.keyboard.type("jhx")
    await expect(field).toHaveValue("jhx")
    await expect(input).toHaveValue("")
    await expect(hint).toHaveCount(0)
    // A page that handles j itself keeps it: no host scroll and no hint.
    const claimed = frame.getByText("Claimed", { exact: true })
    await claimed.click()
    const beforeClaim = await frameScroll()
    await page.keyboard.press("j")
    await expect(frame.getByText(`Claimed j ${run}`, { exact: true })).toBeVisible()
    expect(await frameScroll()).toBe(beforeClaim)
  })

  await step("r reloads the preview page of the tab in front", async () => {
    const frame = page.frameLocator(`iframe[title="Preview page of ${previewFile}"]`)
    const heading = frame.getByRole("heading", { name: `Preview ${run}` })
    await expect(heading).toBeVisible()
    await heading.click()
    await frame.locator("body").evaluate(() => { window.__vimPreviewMarker = "before-reload" })
    const reloaded = page.waitForEvent("framenavigated", (f) => f.url().includes(previewFile))
    await page.keyboard.press("r")
    await reloaded
    await expect(frame.getByRole("heading", { name: `Preview ${run}` })).toBeVisible()
    await expect.poll(() => frame.locator("body").evaluate(() => window.__vimPreviewMarker ?? null)).toBeNull()
  })

  await step("the canvas tab strip takes gt and gT, g1 to g9, and g g and G", async () => {
    const canvas = page.getByRole("complementary", { name: "Canvas" })
    // The reload in the preview step left only the preview tab; send a prompt
    // whose citation opens a file preview tab, and open a diff tab too, so the
    // strip has several tabs to step through.
    await send(`Look at \`${longFile}:1\``)
    await page.getByRole("button", { name: `${longFile}:1`, exact: true }).last().click()
    const changes = await openInReviewPanel("Changes", (p) => p.getByRole("region", { name: "Changes" }))
    await changes.getByRole("button", { name: `More actions for ${diffFile}` }).click()
    await page.getByRole("menu").getByRole("menuitem", { name: "Open diff in tab" }).click()
    await expect(canvas.getByRole("button", { name: "Find in diff" })).toBeVisible()
    const tabs = canvas.locator("[data-dock-tab]")
    const tabCount = await tabs.count()
    expect(tabCount).toBeGreaterThanOrEqual(3)
    const active = () => canvas.locator('button[aria-current="true"]').first()
    const activeId = () => active().evaluate((el) => el.closest("[data-dock-tab]")?.getAttribute("data-dock-tab") ?? null)
    const tabButton = (index) => tabs.nth(index).locator("button").first()
    await active().focus()
    await expect(active()).toBeFocused()
    const before = await activeId()
    await page.keyboard.press("g")
    await page.keyboard.press("t")
    await expect.poll(activeId).not.toBe(before)
    await expect(active()).toBeFocused()
    await page.keyboard.press("g")
    await page.keyboard.press("Shift+T")
    await expect.poll(activeId).toBe(before)
    await expect(active()).toBeFocused()
    for (let slot = 1; slot <= Math.min(tabCount, 8); slot++) {
      await page.keyboard.press("g")
      await page.keyboard.press(String(slot))
      const expectedId = await tabs.nth(slot - 1).getAttribute("data-dock-tab")
      await expect.poll(activeId).toBe(expectedId)
      await expect(tabButton(slot - 1)).toBeFocused()
    }
    await page.keyboard.press("g")
    await page.keyboard.press("9")
    const lastId = await tabs.nth(tabCount - 1).getAttribute("data-dock-tab")
    await expect.poll(activeId).toBe(lastId)
    await expect(tabButton(tabCount - 1)).toBeFocused()
    await page.keyboard.press("g")
    await page.keyboard.press("g")
    const firstId = await tabs.nth(0).getAttribute("data-dock-tab")
    await expect.poll(activeId).toBe(firstId)
    await expect(tabButton(0)).toBeFocused()
    await page.keyboard.press("Shift+G")
    await expect.poll(activeId).toBe(lastId)
    await expect(tabButton(tabCount - 1)).toBeFocused()
  })

  await step("on an empty new chat with nothing focused, Ctrl+h, j, k, l move from the message box", async () => {
    await newSessionInDemo()
    await expect(input).toBeVisible()
    const area = () => page.evaluate(() => document.activeElement?.closest("[data-focus-region]")?.getAttribute("data-focus-region") ?? "")
    const fromNothing = async (key) => {
      await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur())
      await page.keyboard.press(key)
    }
    await fromNothing("Control+h")
    await expect.poll(area).toBe("sidebar")
    await page.keyboard.press("Control+l")
    await expect.poll(area).toBe("composer")
    await fromNothing("Control+j")
    await expect.poll(area).toBe("composer")
    await expect(input).not.toBeFocused()
    await shot("new-chat-window-down")
  })

  await step("an empty canvas names the way back to the chat: Ctrl+h beside it, i over it", async () => {
    await newSessionInDemo()
    await expect(input).toBeVisible()
    const canvas = page.getByRole("complementary", { name: "Canvas" })
    const area = () => page.evaluate(() => document.activeElement?.closest("[data-focus-region]")?.getAttribute("data-focus-region") ?? "")
    if (!(await canvas.isVisible())) await page.keyboard.press("ControlOrMeta+d")
    await expect(canvas.getByText("No tab open")).toBeVisible()
    const add = canvas.getByRole("button", { name: "Open in canvas" })
    const wayOut = canvas.locator("[data-dock-way-out]")
    await expect(wayOut).toHaveText(/Back to chat with\s*(Ctrl\+H|⌃H)/)
    await add.focus()
    const url = page.url()
    for (const key of ["j", "k", "h", "l"]) await page.keyboard.press(key)
    await expect(add).toBeFocused()
    expect(page.url()).toBe(url)
    await shot("empty-canvas-beside")
    await page.keyboard.press("Control+h")
    await expect.poll(area).toBe("composer")
    await canvas.getByRole("button", { name: "Maximize canvas" }).click()
    await expect(wayOut).toHaveText(/Back to chat with\s*i$/)
    await add.focus()
    await shot("empty-canvas-over")
    await page.keyboard.press("i")
    await expect(input).toBeFocused()
    await expect(input).toHaveValue("")
  })

  await step("the terminal keeps its keys for the shell, and Ctrl+h, j, k, l and F6 leave it", async () => {
    await openWithVim(`/${viewerId}`)
    await expect(input).toBeVisible()
    await input.click()
    await page.keyboard.press("ControlOrMeta+k")
    const palette = page.getByRole("dialog", { name: "Command palette" })
    await expect(palette.getByRole("combobox")).toBeFocused()
    await page.keyboard.type("Open Terminal")
    await palette.getByRole("option", { name: /^Open Terminal/ }).click()
    await expect(palette).toHaveCount(0)
    const panel = page.getByRole("complementary", { name: "Canvas" })
    const terminalInput = panel.getByRole("textbox", { name: "Terminal input" })
    // A restored shell can replay its scrollback before xterm sizes its hidden
    // helper textarea, so check the visible terminal and that the input is
    // attached before focusing it.
    await expect(panel.locator(".xterm")).toBeVisible()
    await expect(terminalInput).toBeAttached()
    await terminalInput.focus()
    await expect(terminalInput).toBeFocused()
    await page.keyboard.press("Control+u")
    await page.keyboard.type(`echo jkh-${run}`)
    await page.keyboard.press("Enter")
    await expect(panel.locator(".xterm-rows")).toContainText(`jkh-${run}`)
    await expect(input).toHaveValue("")
    // LazyVim's window moves leave the shell and come back into it.
    const area = () => page.evaluate(() => document.activeElement?.closest("[data-focus-region]")?.getAttribute("data-focus-region") ?? "")
    await page.keyboard.press("Control+h")
    await expect.poll(area).toBe("transcript")
    await shot("window-left-of-terminal")
    await page.keyboard.press("Control+h")
    await expect.poll(area).toBe("sidebar")
    await page.keyboard.press("Control+l")
    await expect.poll(area).toBe("transcript")
    await page.keyboard.press("Control+j")
    await expect.poll(area).toBe("composer")
    await expect(input).not.toBeFocused()
    await page.keyboard.press("Control+k")
    await expect.poll(area).toBe("transcript")
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await page.keyboard.press("Control+l")
    await expect(terminalInput).toBeFocused()
    await shot("window-back-in-terminal")
    // In the message box itself the chord belongs to the field.
    await page.keyboard.press("Control+h")
    await expect.poll(area).toBe("transcript")
    await page.keyboard.press("i")
    await expect(input).toBeFocused()
    await page.keyboard.press("Control+h")
    await expect(input).toBeFocused()
    await terminalInput.focus()
    await page.keyboard.press("F6")
    await expect.poll(() => page.evaluate(() => document.activeElement?.closest("[data-focus-region]")?.getAttribute("data-focus-region") ?? "")).toBe("sidebar")
    await page.keyboard.press("Shift+F6")
    await expect(terminalInput).toBeFocused()
  })

  await step("/ opens the terminal find bar from its dock area and n and N step it", async () => {
    const panel = page.getByRole("complementary", { name: "Canvas" })
    const terminalInput = panel.getByRole("textbox", { name: "Terminal input" })
    await terminalInput.focus()
    await page.keyboard.type(`echo jkh-${run} jkh-${run}`)
    await page.keyboard.press("Enter")
    await expect(panel.locator(".xterm-rows")).toContainText(`jkh-${run} jkh-${run}`)
    const activeTab = panel.locator('button[aria-current="true"]').first()
    await activeTab.focus()
    await page.keyboard.press("/")
    const find = page.getByRole("search", { name: "Find in terminal" })
    await expect(find).toBeVisible()
    const box = find.getByRole("searchbox", { name: "Find in terminal" })
    await expect(box).toBeFocused()
    await box.fill(`jkh-${run}`)
    const count = find.getByRole("status")
    await expect.poll(async () => (await count.textContent()) ?? "").toMatch(/^1 of \d+$/)
    const first = (await count.textContent()) ?? ""
    await activeTab.focus()
    await page.keyboard.press("n")
    await expect.poll(async () => (await count.textContent()) ?? "").not.toBe(first)
    await page.keyboard.press("Shift+N")
    await expect.poll(async () => (await count.textContent()) ?? "").toBe(first)
    await find.getByRole("button", { name: "Close find" }).click()
    await expect(find).toHaveCount(0)
    // The shell input keeps / for the shell instead of opening find.
    await terminalInput.focus()
    await page.keyboard.type("/")
    await expect(page.getByRole("searchbox", { name: "Find in terminal" })).toHaveCount(0)
    await page.keyboard.press("Control+u")
  })

  await step("i leaves a maximized canvas and puts focus in the composer", async () => {
    const panel = page.getByRole("complementary", { name: "Canvas" })
    await panel.getByRole("button", { name: /^Maximize canvas/ }).click()
    await expect(page.locator("[data-dock-maximized]")).toHaveCount(1)
    await expect(page.locator("#main")).toHaveAttribute("inert", "")
    // Focus stays in the canvas strip, outside any field, so i is a bare key.
    const activeTab = panel.locator('button[aria-current="true"]').first()
    await activeTab.focus()
    await page.keyboard.press("i")
    await expect(input).toBeFocused()
    await expect(page.locator("[data-dock-maximized]")).toHaveCount(0)
    await expect(page.locator("#main")).not.toHaveAttribute("inert", "")
    await expect(input).toHaveValue("")
  })

  await step("key-by-area walk at desktop width: sidebar takes j, /, i and ? to their defined results", async () => {
    await openWithVim(`/${id}`)
    await settleRestoredTerminalFocus()
    const list = page.getByRole("complementary").first()
    const header = list.getByRole("button", { name: "Open workspace demo", exact: true })
    const expand = list.getByRole("button", { name: "Expand workspace demo", exact: true })
    if (await expand.isVisible()) await expand.click()
    await expect(header).toBeVisible()
    const rows = list.locator("[data-sidebar-session]")
    await expect(rows.nth(1)).toBeVisible()
    const firstText = (await rows.nth(0).textContent()) ?? ""
    await rows.nth(0).focus()
    // Moving: j walks to the next sidebar row.
    await page.keyboard.press("j")
    await expect.poll(() => page.evaluate(() => document.activeElement?.hasAttribute("data-sidebar-session") ?? false)).toBe(true)
    await expect.poll(() => page.evaluate(() => document.activeElement?.textContent ?? "")).not.toBe(firstText)
    // Reading: / has no find bar in the sidebar, so it stays and offers nothing.
    await page.keyboard.press("/")
    await expect(page.getByRole("search")).toHaveCount(0)
    await expect(hint).toHaveCount(0)
    // Writing: i puts focus in the composer; Esc leaves it.
    await page.keyboard.press("i")
    await expect(input).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(input).not.toBeFocused()
    // App: ? opens the keyboard shortcuts sheet.
    await rows.nth(0).focus()
    await page.keyboard.press("?")
    const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" })
    await expect(sheet.getByRole("heading", { name: "Vim keybindings", exact: true })).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(sheet).toHaveCount(0)
    await shot("walk-sidebar")
  })

  await step("key-by-area walk at desktop width: transcript takes j, /, i and ? to their defined results", async () => {
    await openWithVim(`/${id}`)
    await settleRestoredTerminalFocus()
    const finalTurn = transcript.getByText(`Final turn ${run}`)
    await expect(finalTurn).toBeVisible()
    await finalTurn.click()
    await expect(input).not.toBeFocused()
    // Moving: k moves up away from the end, then j scrolls down again.
    await page.keyboard.press("k")
    await expect.poll(fromEnd).toBeGreaterThan(40)
    const before = await fromEnd()
    await page.keyboard.press("j")
    await expect.poll(fromEnd).toBeLessThan(before)
    // Reading: / opens Find in session and focuses its searchbox.
    await finalTurn.click()
    await page.keyboard.press("/")
    const find = page.getByRole("search", { name: "Find in session" })
    await expect(find).toBeVisible()
    await expect(find.getByRole("searchbox", { name: "Find in session" })).toBeFocused()
    await find.getByRole("button", { name: "Close find" }).click()
    await expect(find).toHaveCount(0)
    // Writing: i puts focus in the composer; Esc leaves it.
    await finalTurn.click()
    await page.keyboard.press("i")
    await expect(input).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(input).not.toBeFocused()
    // App: ? opens the keyboard shortcuts sheet.
    await finalTurn.click()
    await page.keyboard.press("?")
    const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" })
    await expect(sheet.getByRole("heading", { name: "Vim keybindings", exact: true })).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(sheet).toHaveCount(0)
    await shot("walk-transcript")
  })

  await step("key-by-area walk at desktop width: canvas tabs, file viewer and diff take j, /, i and ? to their defined results", async () => {
    await openWithVim(`/${viewerId}`)
    await settleRestoredTerminalFocus()
    const canvas = page.getByRole("complementary", { name: "Canvas" })
    // Open the long file's preview tab so the tab strip and the viewer share it.
    const citation = page.getByRole("button", { name: `${longFile}:1`, exact: true }).last()
    await expect(citation).toBeVisible()
    await citation.click()
    const fileScroller = canvas.locator('[data-scroll-capture="true"]').first()
    await expect(fileScroller).toBeVisible()
    const activeTab = () => canvas.locator('button[aria-current="true"]').first()
    const activeTabId = () => activeTab().evaluate((el) => el.closest("[data-dock-tab]")?.getAttribute("data-dock-tab") ?? null)
    // Tabs: j stays on the strip; / opens the tab's find; i writes; ? opens the sheet.
    await activeTab().focus()
    const tabBefore = await activeTabId()
    await page.keyboard.press("j")
    await expect.poll(activeTabId).toBe(tabBefore)
    await expect(activeTab()).toBeFocused()
    await page.keyboard.press("/")
    const tabFind = page.getByRole("search", { name: "Find in file" })
    await expect(tabFind).toBeVisible()
    await tabFind.getByRole("button", { name: "Close find" }).click()
    await expect(tabFind).toHaveCount(0)
    await activeTab().focus()
    await page.keyboard.press("i")
    await expect(input).toBeFocused()
    await page.keyboard.press("Escape")
    await activeTab().focus()
    await page.keyboard.press("?")
    const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" })
    await expect(sheet.getByRole("heading", { name: "Vim keybindings", exact: true })).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(sheet).toHaveCount(0)
    await shot("walk-canvas-tabs")
    // File viewer: j scrolls; / opens Find in file; i writes; ? opens the sheet.
    await fileScroller.focus()
    const fileBefore = await fileScroller.evaluate((el) => el.scrollTop)
    await page.keyboard.press("j")
    await expect.poll(() => fileScroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(fileBefore)
    await page.keyboard.press("/")
    const fileFind = page.getByRole("search", { name: "Find in file" })
    await expect(fileFind).toBeVisible()
    await fileFind.getByRole("button", { name: "Close find" }).click()
    await expect(fileFind).toHaveCount(0)
    await fileScroller.focus()
    await page.keyboard.press("i")
    await expect(input).toBeFocused()
    await page.keyboard.press("Escape")
    await fileScroller.focus()
    await page.keyboard.press("?")
    await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" }).getByRole("heading", { name: "Vim keybindings", exact: true })).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toHaveCount(0)
    await shot("walk-canvas-viewer")
    // Diff viewer: open the diff tab and walk the same four keys.
    const changes = await openInReviewPanel("Changes", (p) => p.getByRole("region", { name: "Changes" }))
    await changes.getByRole("button", { name: `More actions for ${diffFile}` }).click()
    const menu = page.getByRole("menu").getByRole("menuitem", { name: "Open diff in tab" })
    const sheetAction = page.getByRole("dialog").getByRole("button", { name: "Open diff in tab" })
    await menu.or(sheetAction).first().click()
    await expect(canvas.getByRole("button", { name: "Find in diff" })).toBeVisible()
    const diffScroller = canvas.locator('[data-scroll-view]').first()
    await diffScroller.focus()
    const diffBefore = await diffScroller.evaluate((el) => el.scrollTop)
    await page.keyboard.press("j")
    await expect.poll(() => diffScroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(diffBefore)
    await page.keyboard.press("/")
    const diffFind = page.getByRole("search", { name: "Find in diff" })
    await expect(diffFind).toBeVisible()
    await diffFind.getByRole("button", { name: "Close find" }).click()
    await expect(diffFind).toHaveCount(0)
    await diffScroller.focus()
    await page.keyboard.press("i")
    await expect(input).toBeFocused()
    await page.keyboard.press("Escape")
    await diffScroller.focus()
    await page.keyboard.press("?")
    await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" }).getByRole("heading", { name: "Vim keybindings", exact: true })).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toHaveCount(0)
    await shot("walk-canvas-diff")
  })

  await step("key-by-area walk at desktop width: preview page takes j, /, i and ? to their defined results", async () => {
    await openWithVim(`/${viewerId}`)
    await settleRestoredTerminalFocus()
    await send(`drive:preview {"action": "open", "path": "${previewFile}"}`)
    await expect(page.locator("p").filter({ hasText: /^Stub \(chat\): the tool finished\.$/ })).toBeVisible()
    const frame = page.frameLocator(`iframe[title="Preview page of ${previewFile}"]`)
    const heading = frame.getByRole("heading", { name: `Preview ${run}` })
    await expect(heading).toBeVisible()
    const frameBody = frame.locator("body")
    const frameScroll = () => frameBody.evaluate(() => window.scrollY)
    // Moving: j scrolls the preview page.
    await heading.click()
    const start = await frameScroll()
    await page.keyboard.press("j")
    await expect.poll(frameScroll).toBeGreaterThan(start)
    // Reading: / has no find bar on a preview page, so it stays.
    await heading.click()
    await page.keyboard.press("/")
    await expect(page.getByRole("search")).toHaveCount(0)
    await expect(hint).toHaveCount(0)
    // Writing: i puts focus in the composer from the preview page; Esc leaves it.
    await heading.click()
    await page.keyboard.press("i")
    await expect(input).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(input).not.toBeFocused()
    // App: ? opens the keyboard shortcuts sheet from the preview page.
    await heading.click()
    await page.keyboard.press("?")
    const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" })
    await expect(sheet.getByRole("heading", { name: "Vim keybindings", exact: true })).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(sheet).toHaveCount(0)
    await shot("walk-preview")
  })
}
