/**
 * Where Vim mode's key box and write hint sit. Intent: the approved box is at
 * the lower right, never over the message box, in two columns when short. The
 * rectangles are the composer's and the box's as measured in the running app
 * at 768×590.
 */
import { describe, expect, it } from 'bun:test'

import { pinVimCorner, vimCornerPlacement } from '@/lib/keyboard/vim-corner'

const viewport = { width: 768, height: 590 }
const oneColumn = { width: 208, height: 198 }
const twoColumns = { width: 400, height: 138 }
const messageBox = (top: number, left = 25, right = 743) => ({ left, right, top, bottom: 569, width: right - left, height: 569 - top })

describe('Vim mode — the lower-right place', () => {
  it('sits in the corner when no message box is under it', () => {
    expect(vimCornerPlacement([oneColumn, twoColumns], viewport, [])).toEqual({ size: 0, bottom: 16 })
    expect(vimCornerPlacement([oneColumn], viewport, [messageBox(486, 25, 500)])).toEqual({ size: 0, bottom: 16 })
  })

  it('stands just above a message box that reaches under it', () => {
    expect(vimCornerPlacement([oneColumn, twoColumns], viewport, [messageBox(486)])).toEqual({ size: 0, bottom: 112 })
  })

  it('splits into two columns when one does not fit above the message box', () => {
    expect(vimCornerPlacement([oneColumn, twoColumns], viewport, [messageBox(170)])).toEqual({ size: 1, bottom: 428 })
  })

  it('stays inside the window, over as little of the message box as it can, when nothing fits', () => {
    // A new chat at 768×581 with a long draft and six files: the centred
    // composer leaves too little room both above and below it.
    const newChat = { left: 64, right: 704, top: 119, bottom: 461, width: 640, height: 342 }
    const sizes = [{ width: 207, height: 192 }, { width: 379, height: 132 }]
    expect(vimCornerPlacement(sizes, { width: 768, height: 581 }, [newChat])).toEqual({ size: 1, bottom: 441 })
  })
})

describe('Vim mode — the message boxes it keeps clear of', () => {
  it('ignores one in a chat the canvas covers, which is inert', () => {
    const size = { width: window.innerWidth, height: window.innerHeight }
    Object.assign(window, { innerWidth: viewport.width, innerHeight: viewport.height })
    const chat = document.body.appendChild(document.createElement('section'))
    const surface = chat.appendChild(document.createElement('div'))
    surface.setAttribute('data-composer-surface', '')
    surface.getBoundingClientRect = () => messageBox(486) as DOMRect
    const card = document.body.appendChild(document.createElement('div'))
    Object.defineProperties(card, { offsetWidth: { value: oneColumn.width }, offsetHeight: { value: oneColumn.height } })
    const bottomWhenPinned = () => {
      pinVimCorner(card, [() => {}])()
      return card.style.bottom
    }

    expect(bottomWhenPinned()).toBe('112px')
    chat.setAttribute('inert', '')
    expect(bottomWhenPinned()).toBe('16px')

    document.body.innerHTML = ''
    Object.assign(window, { innerWidth: size.width, innerHeight: size.height })
  })
})
