// Vim mode: a click anywhere in a pane makes it the current one, so Ctrl+h, j,
// k and l move from there, also where the click leaves nothing focused. The
// ask: "I'm telling you the `ctrl hjkl` doesn't work." Desktop only: a phone
// has no Vim mode. Feature notes: ../../features/vim-mode.md
import { seedChat } from "../seed-chat.mjs"

export default async function vimClickPane({ page, expect, step, open, phone, sandbox, run }) {
  if (phone) return
  const id = seedChat(sandbox, { title: `Vim click ${run}`, mark: run, turns: 3 })
  const transcript = page.getByLabel("Transcript", { exact: true })
  const canvas = page.getByRole("complementary", { name: "Canvas" })
  const area = () => page.evaluate(() => document.activeElement?.closest("[data-focus-region]")?.getAttribute("data-focus-region") ?? "none")
  // A click where nothing takes focus: the given corner of an area's box.
  const clickBlank = async (locator, fromRight, fromBottom) => {
    const box = await locator.boundingBox()
    await page.mouse.click(box.x + box.width - fromRight, box.y + box.height - fromBottom)
    expect(await area()).toBe("none")
  }
  const sidebar = page.locator('[data-focus-region="sidebar"]')
  const dock = page.locator('[data-focus-region="dock"]')

  await step("with Vim mode on, the chat and an empty canvas are open side by side", async () => {
    // Before the app loads: a stored switch set while it runs is saved back off.
    await page.addInitScript(() => {
      const raw = JSON.parse(localStorage.getItem("oa.display.v1") ?? '{"state":{},"version":0}')
      raw.state = { ...raw.state, vimMode: true }
      localStorage.setItem("oa.display.v1", JSON.stringify(raw))
    })
    await open(`/${id}`)
    await expect(transcript.getByText(`Final turn ${run}`)).toBeVisible()
    await page.getByRole("button", { name: "Canvas", exact: true }).click()
    await expect(canvas.getByText("No tab open")).toBeVisible()
  })

  await step("after a click on chat text, Ctrl+h goes to the sidebar", async () => {
    await transcript.getByText(`Final turn ${run}`).click()
    expect(await area()).toBe("none")
    await page.keyboard.press("Control+h")
    expect(await area()).toBe("sidebar")
  })

  await step("after a click on empty canvas space, Ctrl+h goes to the chat", async () => {
    await clickBlank(dock, 20, 20)
    await page.keyboard.press("Control+h")
    expect(await area()).toBe("transcript")
  })

  await step("after a click on empty sidebar space, Ctrl+l goes to the chat", async () => {
    await clickBlank(sidebar.locator("xpath=.."), 12, 120)
    await page.keyboard.press("Control+l")
    expect(await area()).toBe("transcript")
  })

  await step("after a click on empty canvas space, Ctrl+h then Ctrl+h reaches the sidebar", async () => {
    await clickBlank(dock, 20, 20)
    await page.keyboard.press("Control+h")
    await page.keyboard.press("Control+h")
    expect(await area()).toBe("sidebar")
  })

  await step("after a click on the chat header's blank space, Ctrl+l goes to the canvas", async () => {
    const chat = await page.locator("#main").boundingBox()
    await page.mouse.click(chat.x + chat.width * 0.75, chat.y + 12)
    await page.keyboard.press("Control+l")
    expect(await area()).toBe("dock")
  })
}
