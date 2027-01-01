# Vim mode

An off-by-default reading mode on a device with a fine pointer. With it on,
bare printable keys never type: they run from one key table, or do nothing and
show a quiet hint that names i for writing. j k h l and gg G are the arrow,
Home and End keys pressed into the area in front, H and L step to the previous
and next session, gt and gT step to the previous and next canvas tab, g1 to g9
pick the canvas tab at that position (g9 the last), / opens find there with n
and N stepping its matches, Ctrl+h, j, k and l move left, down, up and right
between panes with no wrap, Space w then h, j, k or l makes the same moves,
i and g i put the cursor in the composer, : opens the command palette, ? the
keyboard shortcuts sheet, r reloads the preview page of the canvas tab in
front and R the window, and the leader (Space by default, or the recorded
leader key) opens a quiet next-keys box at the lower right of the window.
Esc closes an open menu, stops a running turn on a double press and closes
the top layer first; the last unused Esc moves focus out of the composer with
the draft kept, and a send leaves focus on the chat so i writes again. Turned on in Settings → Keyboard
shortcuts; mobile never shows Vim mode: the switch is hidden in the mobile
app, the phone layout and on touch-first screens, and a stored switch is
ignored there.

## Sub-features

- **The switch:** Settings → Keyboard shortcuts carries a Use Vim keybindings
  switch, noted as stored on this device, on a device with a mouse or trackpad outside mobile, stored per
  device. The mobile app, the phone layout and a touch-first screen show no
  switch and run no Vim bindings even when the stored switch says on, so
  mobile keeps normal typing.
- **The key table and the gate:** one table of keys (`id, label, group, keys,
  handler`) lists the mode's bare keys and prefix pairs; the keyboard dispatcher, the
  shortcuts sheet and the preview page's forwarded keys all read it. A bare
  printable key outside a text field runs its entry, or is swallowed with the
  quiet “Press i to write” hint. From the moment the mode is on, also while
  the table is still loading after a page opens, such a key never moves to the
  composer and types there. Of the modifier chords (⌘, Ctrl, Alt) it takes
  only Ctrl+h, j, k and l, keys during IME composition are left alone, and a focused widget's
  own handler runs first. Text fields and the preview page's own inputs keep
  every key; the terminal keeps every key but Ctrl+h, j, k, l and F6.
- **Writing with i and g i:** i moves focus into the composer and dismisses
  the hint; g i does the same from the g level. After sending, the composer
  leaves focus on the chat so pane keys work at once and i writes again. While
  the canvas covers the chat, both go back to it first, as the header's way
  back does: a maximized canvas is restored beside the chat, and one covering
  a narrow window is hidden with its tabs kept. Focus moves into the composer
  once the chat is no longer inert. A real field then types as usual. The
  Focus the message input chord only restores a maximized canvas.
- **The way out of an empty canvas:** an empty canvas has nothing for j, k, h
  and l to move, so under “No tab open” it names the key back to the chat:
  Ctrl+h while the chat is beside it, i while the canvas covers the chat
  (maximized or a narrow window), where the chat is inert. Vim mode off and
  phones show nothing extra.
- **Finding with /, n and N:** / opens the find bar of the area in front: the
  transcript's find bar, the viewer find for a file or diff in the dock, or
  the terminal's find bar when focus is in the terminal's dock area outside
  the shell input (in the shell, / is typed). The viewer find opens
  only when its bar can show: in source view, with the file loaded and neither
  deleted nor too large, not on rendered markdown. An area with no find, such
  as the sidebar or a preview tab, opens nothing. n and N step the open
  find bar of the area in front to the next and previous match by pressing its
  Next match and Previous match buttons. Enter in the chat or file find field
  keeps the current match and focuses the area searched, where n and N step,
  / returns to the field and Esc closes the bar, the chat's from the message
  box area under it too; with no match it stays in the
  field. Closing either bar leaves focus on the area searched, not the
  message input. The terminal find bar keeps Enter for stepping.
- **Opening overlays with : and ?:** : opens the command palette and ?
  opens the keyboard shortcuts sheet through the same overlay state actions
  as their chords; the sheet's Vim keybindings group lists every table entry,
  including the new keys.
- **Leaving the composer with Esc:** the last unused Escape. An open
  suggestion menu closes first, a running turn arms and stops on the double
  press, and the top layer closes, keeping focus and the draft in the
  composer. Only when none of those took the Escape does it move focus out of
  the composer, to the transcript when it is visible or otherwise to another
  visible area such as the sidebar or dock, with the draft text still in the
  field; with no other visible area focus stays in the composer. With Vim mode
  off, Esc behaves exactly as before.
- **Moving with j k h l gg G:** each motion key presses the matching arrow,
  Home or End key into the focused `data-focus-region` (else the transcript).
  In the sidebar j and k walk visible rows, h climbs from a session to its
  workspace (and folds an open group) and l opens a folded group or enters its
  first session, like Left and Right; Enter opens the focused row. On the
  canvas tab strip h and l are previous and next tab, wrapping and moving
  focus; stepping onto a terminal tab with a strip key keeps focus in the
  strip instead of letting the terminal's autofocus take it into the shell.
  File previews (source and rendered markdown), diff tabs and the dock's other
  scrolling views (Plan, Result, Changes, Commit, Command, Attachment,
  History) scroll three computed text lines per step, clamped at either end.
  The transcript scrolls the same three text lines and scrolling up stops
  following and shows Jump to latest. G is Shift+g; g g goes to the first row,
  first tab or top of the scrolling area in front; G goes to its last row,
  last tab or bottom.
  A press anywhere in a pane (chat, sidebar or canvas, their headers
  included) or focus moving there makes it the area in front, which Ctrl+h, j,
  k, l and the motion keys start from, also when the press leaves nothing
  focused (`lib/keyboard/vim-area`). A press in a menu, a dialog or between
  panes changes nothing. `vim-click-pane` drives it, in Chromium and, with
  `DRIVE_BROWSER=webkit`, in WebKit.
  Ctrl+h, j, k and l move to the area left, below, above and right through the
  existing focus-region geometry, with no wrap, from any area including a
  terminal's shell; Space w then h, j, k or l makes the same four moves. A
  move toward the chat from a maximized canvas restores the canvas beside the
  chat and lands in the chat. Space w works right after a key move even when
  the move focused a button or other Space-activated control. Reaching the
  composer focuses the area, not its field, so keys stay commands until i or a
  click; F6 still focuses the field. The moves are inert while focus is in a
  text field, and the message box keeps Win/Linux app shortcuts such as
  Ctrl+k; Esc leaves the box first, and F6 still leaves a field.
- **Stepping sessions with H and L:** H goes to the previous session and L to
  the next top-level session in the sidebar's recent-activity order, wrapping
  at both ends. Both call the same open action as a sidebar row (the session
  switcher's `applySessionSelection`); one session or none does nothing.
  After a step, focus returns to the area the key came from, so repeated H or
  L step again without clicking the reading area and the composer stays empty;
  a sidebar row or dock control keeps its focus, and a closed dock falls back
  to the transcript.
- **Picking canvas tabs with g t, g T and g 1–g 9:** gt goes to the next canvas
  tab and gT to the previous one, wrapping like the dock tab step chords; g1
  through g8 open the tab at that position and g9 opens the last tab, like the
  dock tab shortcuts. Focus follows only when it was already in the dock; a
  closed dock, one-tab strip or missing position does nothing. Picking a
  terminal tab with these keys keeps focus where it was instead of letting the
  terminal's autofocus take it into the shell, like the strip's arrow and h/l
  keys.
- **Reloading with r:** r reloads the preview page of the canvas tab in front
  through the preview's own reload command; the page forwards bare keys it
  left unhandled while the mode is on, and the host replays them on the frame
  through the key gate, so j and k scroll the page three lines, g g goes to its
  top and G to its bottom, r reloads it, and a page that handles its own key
  keeps it. Fields in the page keep their keys, and a focused control keeps
  Space.
- **Reloading the window with R:** capital R (Shift+R) does what the palette's
  Reload window does: the app's UI reloads while the server and any running
  turn keep going. It brings back a reload key the desktop app dropped on
  purpose so a stray press could not wipe a live turn's UI state, so it exists
  only behind the switch; Cmd or Ctrl+R stay the browser's own reload and are
  never swallowed. A key replayed from a preview page is ignored for R, so a
  page shown in a preview tab cannot reload the window while focus is inside
  it; R still reloads from the rest of the app.
- **Prefixes without a timeout:** g and the leader open a pending
  wait held by a state machine (w is reached under the leader, Space w). No timer ends it: Esc ends it, a matching
  second key runs its entry, and any other key ends it and acts as itself.
  A pointer press, focus entering a text
  field or the window losing focus also ends it. A held first key keeps waiting. Space on a focused control that Space
  activates (native button, summary, link, checkbox/radio input, or a
  button/switch/tab/menuitem/checkbox/radio/option/link role) belongs to that
  control, not the leader, because a focused control keeps its own Space
  activation and Zed scopes Vim keys to the editor rather than workspace
  controls; a wait pending on Space ends there and the control acts. Right
  after a Vim key move, one Space still starts the leader even with such a
  control focused, so Space w works under the control the move landed on.
  While the mode is on, Space no longer pages the transcript.
- **The next-keys box:** while a prefix waits, a box at the lower right of the
  window lists what may follow, styled after which-key.nvim. Its title is the
  keys pressed so far and each row is key ➜ label. Groups (+go to, +areas)
  come last, letters and digits before symbols, then alphabetically with lower
  case first. The leader's top level lists only commands and groups (r, R, /,
  :, ?, g, w); motions, H, L, n, N and i still run from it. Under w the box
  lists h, j, k and l with the four directional move labels, and w is shown
  with the leader's key (Space w). g 1 to g 9 share one 1-9 row, and it, g t
  and g T are left out unless the canvas is open with a tab. The footer shows esc close, and bs back below the leader. Where one
  column does not fit above the message box it splits into two. The box and
  the “Press i to write” hint sit in the lower right, above the message box
  when that reaches under them. The box takes no pointer and no focus, has no
  timer, and is absent whenever no prefix waits.
- **The leader setting:** beside the Vim switch in Settings → Keyboard
  shortcuts, when the mode is on, a Leader key row shows the current key
  (Space by default) and a Change button that records one printable key with
  the page's recorder. Keys the mode already uses are refused, Escape cancels,
  and the recorded key is stored on this device and used by the key table, the
  box and the shortcut sheet.
- **Dock viewers:** scroll-capture viewers stop counting as typing in the
  mode, so the gate and motions handle keys there; the file preview, diff tab
  and the dock's other scrolling views answer j, k, g g and G on their scroll
  container.
- **The shortcuts sheet:** while the mode is on, ⌘/ (Ctrl+/) lists a Vim
  keybindings group with every entry of the key table, spelled as typed and
  Space by name.

## How to get to it (user POV)

- **Desktop:** Settings → Keyboard shortcuts, turn on Vim mode, close Settings,
  then press j, k, h, l, g g or G with the cursor over the transcript, the
  sidebar, a viewer, a tab strip or a preview page; H and L step sessions,
  gt and gT step canvas tabs and g1 to g9 pick one; / finds in the area in
  front and n and N step matches; r reloads the preview and R the window; i or
  g i starts a message; : opens the command palette and ? the shortcuts sheet;
  Esc closes a menu, stops a run on a double press or closes the top layer
  first, and otherwise leaves the composer with the draft kept, while a send
  leaves focus on the chat for i to write again; Ctrl+h, j, k and l move left,
  down, up and right between panes with no wrap, and Space w then h, j, k or l
  makes the same moves (a move toward the chat from a maximized canvas
  restores it there); the leader (Space by default) opens the next-keys box,
  where g and w open their levels, Backspace goes back and Esc closes it.
- **Menu:** the Keyboard Shortcuts sheet (⌘/) names the mode's keys while it
  is on.
- **Phone:** the switch is not shown and Vim mode never runs, even in the
  phone layout with a mouse or with a stored switch; mobile keeps normal
  typing.

## Driving it with Playwright

- Settings dialog: the switch is `getByRole("switch", { name: "Vim keybindings" })`;
  the leader row's button is `getByRole("button", { name: "Change the leader key" })`
  and the page's status line says what it waits for and saved.
- The next-keys box is `getByRole("status", { name: "Next keys" })`; its
  rows name the keys and labels from the key table. It is absent when no
  prefix waits.
- The shortcuts sheet is the dialog "Keyboard shortcuts"; its Vim group is a
  `section` with the heading "Vim keybindings".
- The transcript is `getByLabel("Transcript")`; read its `scrollTop` to see
  j/k/gg/G.
- Sidebar: workspace header buttons are `Open workspace demo` (its
  `aria-description` is `Expanded` or `Collapsed`), `Collapse workspace demo` /
  `Expand workspace demo`; focused session rows carry `data-sidebar-session`.
- Viewers and the dock's scrolling views: the file preview scroll container
  carries `data-scroll-capture="true"`; the diff tab, the dock's other
  scrolling views and the PDF page list carry `data-scroll-view=""`; read
  the scroller's `scrollTop`.
- Canvas tab strip: the active tab is the canvas's `button[aria-current="true"]`;
  every tab button carries `data-dock-tab` with its id, in strip order.
- Areas: the focused area is `document.activeElement.closest("[data-focus-region]")`;
  Ctrl+h, j, k and l move left, down, up and right with no wrap, and after
  Space w the Next keys box lists h, j, k and l with Space w then h, j, k or l
  making the same moves. F6 and Shift+F6 still step focus through the areas in
  order. A click on chat text leaves `activeElement` on the body while making
  the chat the current pane for those moves.
- Preview page: `iframe[title="Preview page of <file>"]`; focus the body for
  j/k, a page field for keeping keys, a page element with its own key handler
  for keeping the page's key.
- Terminal: the textbox "Terminal input"; F6 leaves the dock area for the next area (the sidebar) and Shift+F6 returns to the terminal.
- The swallowed-key hint is the text “Press i to write”.
- The composer is the textbox "Message input". With it focused, typing a
  draft and pressing Escape moves focus to the transcript, or to another
  visible area when no transcript is shown, while the field keeps the draft.
  From a maximized canvas, `i` restores the canvas and focuses the composer.
- Find bars: `find in session` is the searchbox "Find in session", the viewer's
  is "Find in file" or "Find in diff", and the terminal's is "Find in
  terminal"; their `role="status"` count reads "1 of 3". The terminal find bar
  opens from `/` when a dock tab strip button (not the shell input) has focus.
- The command palette is the dialog "Command palette"; the shortcuts sheet is
  the dialog "Keyboard shortcuts", whose Vim keybindings section lists the new
  keys including "Find in the area in front", "Next match", "Previous match",
  "Write a message from anywhere" and "Reload the window".
- R reloads the page: set a `window.__vimMarker` value, press `Shift+R` with
  no field focused and wait for `load`; the marker is gone and the transcript
  loads again.

## Gotchas

- Shift+g is G (go to the last item), Shift+H and Shift+L step sessions and
  Shift+T goes to the previous canvas tab; other shifted letters are unbound
  and swallowed with the write hint instead of typing.
- The mode owns bare keys, and of the modifier chords only Ctrl+h, j, k and l.
- A press in a field, the terminal's shell input or an input inside a dialog
  keeps typing behavior; other keys while a dialog is open do not move the app
  behind it. A focused control in the dock keeps its own Home and End instead
  of scrolling the preview page. The terminal's find bar opens only where the
  dock area, not the shell input, holds focus; /, n and N in the shell still go
  to the shell.
- Ctrl+d, Ctrl+u and z are not bound: PageUp and PageDown stay native and no
  area draws a cursor line.
- App shortcuts use Mod (Meta on macOS, Control elsewhere), so the journey
  opens the canvas and Dashboard with `ControlOrMeta+d` and `ControlOrMeta+e`;
  Vim's Ctrl+h, j, k and l stay Control on every OS.
- The Vim key table loads lazily after a full navigation. The journey waits
  for the gate before pressing keys (a synthetic `g` from the body opens the
  next-keys box, then Escape closes it), and waits for the transcript's height
  to settle before measuring the first k. Without those waits WebKit can lose
  the first k while the chunk loads or a height change clamps the view.
- Finding: in WebKit at phone width every vim-mode step passes, but navigating
  while requests are in flight raises `pageerror` entries such as `Fetch API
  cannot load http://localhost:.../api/settings/providers due to access control
  checks`; the journey then fails its final uncaught-error check. The browser
  journey has not passed on WebKit.
- H and L put focus back in the area they were pressed from (the transcript
  when focus was on the page), so repeated H or L keep stepping without a
  click; a session opened by a click or Enter still starts in the composer as
  before.
- A focused find field keeps typing, so n and N step matches only after Enter
  or a click moves focus into the area.
- The preview page's own handler on a key runs first; the mode only forwards
  keys the page left alone, and never from a field in the page (shadow DOM
  fields included).
- Plain Left and Right step the canvas tab strip, and Right on an open
  sidebar workspace enters its first session, with Vim mode off too. A field
  inside a tab, such as the terminal's rename box, keeps its arrow keys.
- After a strip key opens a terminal tab, focus stays in the strip; click in
  the terminal, or switch to another tab and back, to focus the shell as
  before.
- Ctrl+h, j, k and l move to the area left, below, above or right, from the
  terminal's shell too, and stop at the edge with no wrap. A text field keeps
  them. Moving into a terminal types into its shell again; no other move
  focuses a text field. With text selected in the terminal, ⌘L on macOS and
  Ctrl+L elsewhere add it to the chat.
- The terminal keeps every other key for its shell; while the mode is on, F6 moves
  focus out of the terminal's dock area and Shift+F6 returns to it. With the
  mode off, both stay with the shell.
- On a long windowed transcript the first g g draws the earlier turns as Home
  does, and a second g g reaches the very first turn.
- g and the leader wait with no timeout; Esc ends the wait, Backspace goes up
  one level (and closes it at the top), and the next key otherwise acts as
  itself. The box reads the key table, so w lists h, j, k and l from it. Bare
  w no longer waits: it is swallowed with the write hint.
- Ctrl+h, j, k, l and Space w then h, j, k or l do nothing while focus is in a
  text field (the composer included); F6 and Shift+F6 still leave the field.
- With the leader on Space, one Space after any Vim key move still opens the
  leader even when focus landed on a button; a later Space belongs to the
  button as usual.
- Space on a focused control that Space activates presses it (or scrolls its
  native default) instead of starting the leader wait; the leader still works
  on the transcript, the page body and other areas without such a control.
  With the mode on, Space never pages the transcript, even when the leader is
  another key.
