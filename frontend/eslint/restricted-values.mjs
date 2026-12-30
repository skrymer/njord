/** The strings [node] may be: a template's, those on both sides of a choice, and a map's values. */
function* strings(node) {
  switch (node?.type) {
    case "Literal":
      if (typeof node.value === "string") yield [node, node.value]
      break
    case "TemplateLiteral":
      for (const quasi of node.quasis) yield [quasi, quasi.value.raw]
      break
    case "ConditionalExpression":
      yield* strings(node.consequent)
      yield* strings(node.alternate)
      break
    case "LogicalExpression":
      yield* strings(node.left)
      yield* strings(node.right)
      break
    case "ObjectExpression":
      for (const { value } of node.properties) yield* strings(value)
  }
}

/**
 * Refuses a class of [restrict], patterns with messages as theme-rules.mjs lists them, as a default or as
 * what a function returns: the places eslint-plugin-better-tailwindcss has no selector for (skrymer-ai#645).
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
    const check = (value) => {
      for (const [node, text] of strings(value))
        for (const name of text.split(/\s+/)) {
          const refused = restrict.find(({ pattern }) => pattern.test(name))
          if (refused) context.report({ node, message: refused.message })
        }
    }
    return {
      AssignmentPattern: ({ right }) => check(right),
      ReturnStatement: ({ argument }) => check(argument),
      ArrowFunctionExpression: ({ body }) => check(body),
    }
  },
}
