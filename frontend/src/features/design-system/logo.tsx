import { Wordmark } from "@/components/wordmark"

import { Block, Example } from "./showcase"
import splash from "./splash.jpg"

const sizes = [
  [64, "size-16"],
  [32, "size-8"],
  [16, "size-4"],
] as const

/** njord's logo in each place the app has it. The splash is the Electron shell's, so it is a picture. */
export function Logo() {
  return (
    <Block
      title="Logo"
      use="The rune, alone in the app and gold on dark blue outside it."
      wide
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Example caption="Wordmark: the rune at 24px beside the name, in the text's own colour. It heads the sidebar.">
          <Wordmark />
        </Example>
        <Example caption="App icon: the logo cropped to its ring, corners rounded. The launcher, the dock, the windows and the browser tab.">
          {/* In a box of their own: a card takes an image directly in it for its cover. */}
          <div className="flex items-center gap-3">
            {sizes.map(([size, className]) => (
              <img
                key={size}
                src="/icon.png"
                alt={`The app's icon at ${size} pixels`}
                className={className}
              />
            ))}
          </div>
        </Example>
        <Example
          className="p-0"
          caption="Splash: 630 × 360, the rune centred with no name, and one line of text below it. The same in light and dark mode."
        >
          <div className="dark relative w-full">
            <img
              src={splash}
              alt="The splash, without its text"
              className="w-full"
            />
            <span className="absolute inset-x-0 bottom-2 text-center text-caption text-foreground">
              Starting njord…
            </span>
          </div>
        </Example>
      </div>
    </Block>
  )
}
