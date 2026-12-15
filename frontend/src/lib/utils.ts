import { createCn } from "cn/config"

/** Merges classes, knowing the theme's type-scale steps are font sizes, so a passed step replaces a base size. */
export const cn = createCn({
  extend: {
    classGroups: {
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
