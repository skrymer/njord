/** A word only a class is written as, such as `text-sm`, `w-[13px]` or `[mask:none]`, and never "rounded" or "[10:30]". */
const CLASS =
  /[a-z]-[[(]|[:!]rounded|\[(?:--[^\s:\]]+|[a-z-]+):|(?:^|:)[-!]*[a-z]+-[a-z0-9]/

/** What a string can sit in and still be the value itself: a choice, a template, a list, a map or a cast. */
const WITHIN = new Set([
  "ArrayExpression",
  "BinaryExpression",
  "ConditionalExpression",
  "JSXExpressionContainer",
  "LogicalExpression",
  "ObjectExpression",
  "Property",
  "TemplateLiteral",
  "TSAsExpression",
  "TSSatisfiesExpression",
])

/** Whether eslint-plugin-better-tailwindcss reads [node], as a constant, a class attribute or an argument of cn or cva. */
function readByPlugin(node) {
  let { parent } = node
  if (parent.type === "Property" && parent.key === node) return false
  while (WITHIN.has(parent.type)) parent = parent.parent
  switch (parent.type) {
    case "VariableDeclarator":
      return parent.id.type === "Identifier"
    case "JSXAttribute":
      return /classNames?$/i.test(parent.name.name)
    case "CallExpression":
      return ["cn", "cva"].includes(parent.callee.name)
    default:
      return false
  }
}

/**
 * Refuses a class of [restrict], patterns with messages as theme-rules.mjs lists them, in every string
 * eslint-plugin-better-tailwindcss has no selector for (skrymer-ai#645), wherever it is used.
 */
export const restrictedValues = {
  meta: {
    schema: [
      {
        type: "object",
        properties: { restrict: { type: "array" } },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const restrict = context.options[0].restrict.map(
      ({ pattern, message }) => ({ pattern: new RegExp(pattern), message })
    )
    const check = (node, text) => {
      if (readByPlugin(node)) return
      for (const name of text.split(/\s+/)) {
        const refused =
          CLASS.test(name) && restrict.find(({ pattern }) => pattern.test(name))
        if (refused) context.report({ node, message: refused.message })
      }
    }
    return {
      Literal: (node) => {
        if (typeof node.value === "string") check(node, node.value)
      },
      // A tagged template's broken escape leaves it no cooked text
      TemplateElement: (node) =>
        check(node, node.value.cooked ?? node.value.raw),
    }
  },
}
