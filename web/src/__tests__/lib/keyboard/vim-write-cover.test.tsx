/**
 * Intent: Vim's "Write a message from anywhere" (i, g i) also from a file over
 * the chat, where the message box under it is inert. The way back is the real
 * one on the canvas's strip, which is inert while the canvas covers nothing.
 */
import { afterEach, describe, expect, it, mock } from 'bun:test'
import { act, cleanup, render } from '@testing-library/react'

import { CanvasCoverLead } from '@/components/AgentChatView/CanvasCoverLead'
import { focusComposer } from '@/lib/keyboard/vim-motion'

const nextFrame = () => act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))

function strip(covering: boolean) {
  const onBackToChat = mock(() => {})
  render(
    <div inert={!covering}>
      <CanvasCoverLead isMacOverlay={false} sidebarShown onSidebarToggle={() => {}} chatTitle="Fix the pool" onBackToChat={onBackToChat} />
    </div>,
  )
  const asked = mock(() => {})
  window.addEventListener('focus-chat-input', asked)
  act(() => focusComposer())
  return { onBackToChat, asked, stop: () => window.removeEventListener('focus-chat-input', asked) }
}

afterEach(cleanup)

describe('Vim mode — the write keys and a covering canvas', () => {
  it('goes back to the chat, then asks the composer for focus once React has committed', async () => {
    const { onBackToChat, asked, stop } = strip(true)
    expect(onBackToChat).toHaveBeenCalledTimes(1)
    expect(asked).not.toHaveBeenCalled()
    await nextFrame()
    expect(asked).toHaveBeenCalledTimes(1)
    stop()
  })

  it('leaves a canvas that covers nothing alone', () => {
    const { onBackToChat, asked, stop } = strip(false)
    expect(onBackToChat).not.toHaveBeenCalled()
    expect(asked).toHaveBeenCalledTimes(1)
    stop()
  })
})
