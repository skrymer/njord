import type { Locator, Page } from "@playwright/test"

import { expect } from "./network"

/** That [page] is longer than its window. */
export const expectToScroll = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(
        () =>
          document.documentElement.scrollHeight >
          document.documentElement.clientHeight
      )
    )
    .toBe(true)

/** Whether the box of [text] cuts it short, across or down. */
export const isCutShort = (text: Locator) =>
  text.evaluate(
    (node) =>
      node.scrollWidth > node.clientWidth ||
      node.scrollHeight > node.clientHeight
  )
