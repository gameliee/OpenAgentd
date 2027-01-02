import { afterEach, describe, expect, it, mock } from "bun:test"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"

// Pele measures text with canvas, which the test DOM lacks.
mock.module("pele/lazy", () => ({
  mountAsync: async (element: HTMLElement, _source: string, options: { sanitize: (svg: string) => Node }) => {
    element.replaceChildren(options.sanitize('<svg xmlns="http://www.w3.org/2000/svg" class="pele"></svg>'))
    return { result: { svg: "" }, error: undefined, destroy() {} }
  },
}))

import { BASE_SLASH_COMMANDS, parseBuiltInSlashCommand } from "@/components/AgentChatView/helpers"
import { FileRefContext, type FileRefOpener } from "@/components/FileRefLink"
import { restoreDockStrip } from "@/components/WorkspacePanel/dock-strip"
import { RESULT_TAB } from "@/components/WorkspacePanel/dock-tabs"
import { sectionDef } from "@/components/settings/sections"
import { parseDeepLinkUrl } from "@/hooks/useDeepLinkRouter"
import { isShellLanguage, registerTerminalRunner } from "@/lib/terminal-run"
import { VIM_KEY_TABLE, vimKeyLabel } from "@/lib/keyboard/vim-key-table"
import { MarkdownBlock } from "@/utils/markdown"

// The backend appends `app_guide` to every lead agent's prompt: it tells the
// agent what this app does with a reply. Each test renders what one of its
// lines promises, so the guide and the app cannot drift apart. When one
// fails, change the app back or change the guide (builtin_prompts.json) in
// the same commit.
const guide = (
  JSON.parse(
    readFileSync(fileURLToPath(new URL("../../../../appv3/crates/agent/data/builtin_prompts.json", import.meta.url)), "utf8"),
  ) as { app_guide: string }
).app_guide

/** The guide's bullet that starts with ``**title.**``. */
function rule(title: string): string {
  const line = guide.split("\n").find((l) => l.startsWith(`- **${title}.**`))
  if (!line) throw new Error(`the app guide has no "${title}" rule`)
  return line
}

let withdrawRunner: (() => void) | null = null

function renderReply(content: string, opener: Partial<FileRefOpener> = {}) {
  const value: FileRefOpener = { canOpen: () => true, open: () => {}, ...opener }
  return render(
    <FileRefContext.Provider value={value}>
      <MarkdownBlock content={content} sessionId="s1" />
    </FileRefContext.Provider>,
  )
}

afterEach(() => {
  cleanup()
  withdrawRunner?.()
  withdrawRunner = null
})

describe("app guide contract (appv3/crates/agent/data/builtin_prompts.json app_guide)", () => {
  it("has a rule for each thing checked here, and no others", () => {
    const titles = guide.split("\n").flatMap((l) => l.match(/^- \*\*(.+?)\.\*\*/)?.[1] ?? [])
    expect(titles).toEqual(["Commands the user must run", "Documents", "Local pages", "Goals", "Images and video", "Diagrams and math", "Code", "Dashboard", "Shortcuts and themes", "Vim mode", "Plugins", "About the user"])
  })

  it("names Vim mode's keys as the app's one key table has them", () => {
    const vim = rule("Vim mode")
    expect(vim).toContain(`Settings → ${sectionDef("keyboard")?.label}`)
    expect(vim).toContain("Vim keybindings")
    expect(vim).toContain("phones and touch screens never show it")
    expect(vim).toContain(`leader key (${vimKeyLabel(" ")} by default)`)
    expect(vim).toContain("Esc leaves the composer after its other jobs")
    expect(vim).toContain("a send leaves focus on the chat")
    const phrases: Record<string, string> = {
      "prefix-g": "g or the leader key",
      "move-first": "g g and G go to its first and last",
      "move-last": "g g and G go to its first and last",
      "tab-next": "g t and g T step canvas tabs",
      "tab-prev": "g t and g T step canvas tabs",
      "tab-1": "g 1 to g 8 pick a tab",
      "tab-2": "g 1 to g 8 pick a tab",
      "tab-3": "g 1 to g 8 pick a tab",
      "tab-4": "g 1 to g 8 pick a tab",
      "tab-5": "g 1 to g 8 pick a tab",
      "tab-6": "g 1 to g 8 pick a tab",
      "tab-7": "g 1 to g 8 pick a tab",
      "tab-8": "g 1 to g 8 pick a tab",
      "tab-9": "g 9 the last",
      "move-left": "j, k, h and l move in the area in front",
      "move-down": "j, k, h and l move in the area in front",
      "move-up": "j, k, h and l move in the area in front",
      "move-right": "j, k, h and l move in the area in front",
      "session-prev": "H and L step sessions",
      "session-next": "H and L step sessions",
      "prefix-w": "Space w then h, j, k or l",
      "window-left": "Space w then h, j, k or l",
      "window-down": "Space w then h, j, k or l",
      "window-up": "Space w then h, j, k or l",
      "window-right": "Space w then h, j, k or l",
      "leader": `leader key (${vimKeyLabel(" ")} by default)`,
      "find": "/ finds in the area in front",
      "find-next": "n and N step matches",
      "find-previous": "n and N step matches",
      "reload-preview": "r reloads the preview page",
      "reload-window": "R the window",
      "command-palette": ": opens the command palette",
      "shortcuts": "? opens the keyboard shortcuts sheet",
      "write": "i or g i writes",
      "write-from-anywhere": "i or g i writes",
    }
    expect(Object.keys(phrases).sort()).toEqual(VIM_KEY_TABLE.map((entry) => entry.id).sort())
    for (const entry of VIM_KEY_TABLE) {
      expect([entry.id, vim.includes(phrases[entry.id]!)]).toEqual([entry.id, true])
    }
  })

  it("names the Plugins page, its buttons and the install link as the app has them", () => {
    const source = (path: string) => readFileSync(fileURLToPath(new URL(`../../${path}`, import.meta.url)), "utf8")
    const plugins = rule("Plugins")
    expect(plugins).toContain(`Settings → ${sectionDef("plugins")?.label} → Marketplace`)
    for (const label of ["Install plugin", "Remove plugin"]) expect(plugins).toContain(label)
    expect(source("components/settings/PluginMarketplace.tsx")).toContain("'Install plugin'")
    expect(source("components/settings/pages/settings.plugins.tsx")).toContain(">Remove plugin<")
    expect(plugins).toContain("`openagentd://plugin/<id>`")
    expect(parseDeepLinkUrl("openagentd://plugin/release-notes")).toEqual({ kind: "install_plugin", id: "release-notes" })
  })

  it("names the Dashboard as the app offers it: a /dashboard route, the sidebar row and Open Dashboard in ⌘K", () => {
    const source = (path: string) => readFileSync(fileURLToPath(new URL(`../../${path}`, import.meta.url)), "utf8")
    expect(rule("Dashboard")).toContain("Open Dashboard")
    expect(source("components/AgentChatView/useAgentCommands.ts")).toContain("label: 'Open Dashboard'")
    expect(source("router.ts")).toContain("path: '/dashboard'")
    expect(source("components/Sidebar.tsx")).toContain("<DashboardRow")
  })

  it("names the Settings pages for shortcuts and themes as the app labels them", () => {
    expect(rule("Shortcuts and themes")).toContain(`Settings → ${sectionDef("keyboard")?.label}`)
    expect(rule("Shortcuts and themes")).toContain(`Settings → ${sectionDef("appearance")?.label}`)
  })

  it("names /onboard, which the app's slash menu lists and opens as a form", () => {
    expect(rule("About the user")).toContain("`/onboard` opens a short form")
    expect(BASE_SLASH_COMMANDS.map((command) => command.id)).toContain("onboard")
    expect(parseBuiltInSlashCommand("/onboard")).toBe("onboard")
  })

  it("names the canvas tab a goal's check opens, and a saved Goal tab comes back as it", () => {
    // That the tab opens by itself when a check ends is AgentChatView.session-work.test.
    expect(rule("Goals")).toContain(`${RESULT_TAB.title} tab opens by itself`)
    const restored = restoreDockStrip({ v: 3, tabs: [{ id: "goal", type: "goal", title: "Goal" }], active: "goal" })
    expect(restored?.tabs.map((tab) => tab.title)).toEqual([RESULT_TAB.title])
  })

  it("runs a block in every fence language the guide names for commands", () => {
    const commands = rule("Commands the user must run")
    expect(commands).toContain("Run in terminal button")
    // `shell` there is the agent's tool; it is a runnable language too.
    const languages = [...commands.matchAll(/`([a-z]+)`/g)].map((m) => m[1])
    expect(languages).toEqual(expect.arrayContaining(["bash", "sh", "zsh", "fish"]))
    const ran: string[] = []
    withdrawRunner = registerTerminalRunner((command) => ran.push(command))
    for (const language of languages) {
      expect(isShellLanguage(language)).toBe(true)
      renderReply(["```" + language, "gh auth login", "```"].join("\n"))
      fireEvent.click(screen.getByRole("button", { name: "Run in terminal" }))
      cleanup()
    }
    expect(ran).toEqual(languages.map(() => "gh auth login"))
  })

  it("opens the guide's own document link in the viewer", () => {
    const sample = rule("Documents").match(/\[[^\]]+\]\(([^)]+\.md)\)/)
    expect(sample).toBeTruthy()
    const opened: string[] = []
    renderReply(`See ${sample![0]}.`, { open: (ref) => opened.push(ref.path) })
    fireEvent.click(screen.getByRole("link"))
    expect(opened).toEqual([sample![1]])
  })

  it("opens a localhost link in Preview", () => {
    const pages = rule("Local pages")
    expect(pages).toContain("`localhost`")
    expect(pages).toContain("Preview tab")
    expect(pages).toContain("bare or linked")
    const previewed: unknown[] = []
    renderReply("Open [the app](http://localhost:5173/pricing) or http://localhost:5173/pricing.", { openPreview: (target) => previewed.push(target) })
    for (const link of screen.getAllByRole("link")) fireEvent.click(link)
    expect(previewed).toEqual([1, 2].map(() => ({ kind: "url", url: "http://localhost:5173/pricing" })))
  })

  it("shows a workspace image and a workspace video inline", () => {
    expect(rule("Images and video")).toContain("`![alt](path)`")
    renderReply("![chart](out/chart.png)\n\n![clip](out/clip.mp4)")
    expect(document.querySelector("img")?.getAttribute("src")).toContain("/agent/s1/media/out/chart.png")
    expect(document.querySelector("video")?.getAttribute("src")).toContain("/agent/s1/media/out/clip.mp4")
  })

  it("draws a mermaid fence and renders both math forms", async () => {
    const visuals = rule("Diagrams and math")
    expect(visuals).toContain("`mermaid`")
    expect(visuals).toContain("`$…$`")
    expect(visuals).toContain("`$$…$$`")
    renderReply(["```mermaid", "flowchart LR", "  A --> B", "```", "", "Inline $x^2$ here.", "", "$$", "y = x^2", "$$"].join("\n"))
    await waitFor(() => expect(document.querySelector(".oa-diagram svg.pele")).toBeTruthy())
    expect(document.querySelector(".oa-math-inline")).toBeTruthy()
    expect(document.querySelector(".oa-math-block")).toBeTruthy()
  })

  it("gives a fenced block a Copy button and shows raw HTML as text", () => {
    const code = rule("Code")
    expect(code).toContain("Copy button")
    expect(code).toContain("Raw HTML in a reply is shown as text")
    renderReply(["```ts", "const x = 1", "```", "", "Use <b>bold</b> sparingly."].join("\n"))
    expect(screen.getByRole("button", { name: "Copy code" })).toBeTruthy()
    expect(document.querySelector("code .th-token")).toBeTruthy()
    expect(document.querySelector("b")).toBeNull()
    expect(document.body.textContent).toContain("<b>bold</b>")
  })
})
