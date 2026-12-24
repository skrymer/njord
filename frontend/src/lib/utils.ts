import { createCn } from "cn/config"

/** Merges classes, knowing the theme's type-scale steps are font sizes and `strong` a weight, so a passed one replaces the base's. */
export const cn = createCn({
  extend: {
    classGroups: {
      "font-weight": [{ font: ["strong"] }],
      "font-size": [
        {
          text: [
            "page-title",
            "section-title",
            "body",
            "label",
            "caption",
            "figure-lg",
            "figure",
          ],
        },
      ],
    },
  },
})
