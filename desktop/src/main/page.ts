/** What a page of the shell's may load: its inline styles, and nothing else. */
const PAGE_SOURCES = "default-src 'none'; style-src 'unsafe-inline'"

/**
 * The Content Security Policy of the shell's own pages, the failure page and the API key page: no
 * script at all, their preloads being all they run, and nothing fetched; their styles are inline.
 */
export const PAGE_CSP = `${PAGE_SOURCES}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`

/** [text] with the characters HTML gives meaning to escaped, for a page with no script. */
export const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]!
  )

/** The styles every page of the shell's shares. */
const COMMON_STYLE = `body{margin:0;padding:24px;font:14px/1.5 system-ui,sans-serif;background:#fafafa;color:#222}
h1{font-size:18px;margin:0 0 8px}
.actions{display:flex;gap:8px;margin-top:16px}
button{font:inherit;padding:6px 16px}`

/**
 * One of the shell's own pages: the document with its [title], escaped, the common styles and the
 * page's own [style], then its [body], which the caller has escaped. It has no script.
 */
export const shellPage = ({
  title,
  style,
  body,
}: {
  title: string
  style: string
  body: string
}) => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
${COMMON_STYLE}
${style}
</style>
${body}
</html>
`

/** What the splash alone may load too: an image built into the page. */
const SPLASH_IMAGE = "img-src data:"

/** The splash's policy: the shell's own pages', and its image. */
export const SPLASH_CSP = `${PAGE_CSP}; ${SPLASH_IMAGE}`

/** The splash's colour behind its image, and all there is of it when the image can't be shown. */
export const SPLASH_COLOUR = "#0c1e32"

/** How every splash's URL starts, which tells it from the shell's other data URLs. */
export const SPLASH_URL = `data:text/html;charset=utf-8,${encodeURIComponent(
  `<!doctype html><html lang="en" class="splash">`
)}`

/**
 * The splash the app shows while it starts, as a data URL: the app's [name], and what it is [doing]
 * near the bottom, both escaped, over the [image], a data URL, with no script and nothing fetched.
 * The image is a background, so a screen reader reads the text alone.
 */
export const splashUrl = (name: string, doing: string, image: string) =>
  `${SPLASH_URL}${encodeURIComponent(
    `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${PAGE_SOURCES}; ${SPLASH_IMAGE}"><title>${escapeHtml(name)}</title><style>html{height:100%;background:${SPLASH_COLOUR} url(${image}) center/contain no-repeat;color:#d9e2ec;font:14px system-ui,sans-serif}p{position:absolute;inset:auto 0 0;height:12%;margin:0;display:grid;place-items:center;white-space:nowrap}</style><p>${escapeHtml(doing)}</p></html>`
  )}`
