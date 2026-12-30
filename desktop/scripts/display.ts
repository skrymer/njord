/**
 * The command that runs [args] on a display: on Linux a virtual X server of their own, so the tests
 * open no window on the developer's screen and leave their clipboard alone, as on CI
 * (https://www.electronjs.org/docs/latest/tutorial/testing-on-headless-ci). In a Wayland session
 * Electron would draw on that session all the same, so the command's isn't one. bash runs xvfb-run,
 * since a stopped dash, Debian's sh, skips its clean-up and leaves the X server running. The aliases
 * start that server in a session of its own, where Ctrl-C can't stop it before the app has quit. With
 * DESKTOP_E2E_DISPLAY=real, or where [xvfb], whether xvfb-run is installed, is false, they run on the
 * machine's own display, if it has one.
 */
export function onDisplay(
  args: string[],
  {
    platform,
    env,
    xvfb,
  }: {
    platform: NodeJS.Platform
    env: Record<string, string | undefined>
    xvfb: boolean
  }
): string[] {
  const real = env.DESKTOP_E2E_DISPLAY === "real"
  const display = env.DISPLAY || env.WAYLAND_DISPLAY
  return platform === "linux" && !real && (xvfb || !display)
    ? [
        "env",
        "XDG_SESSION_TYPE=x11",
        "bash",
        "-c",
        `shopt -s expand_aliases; alias exec='exec ' Xvfb='setsid Xvfb'; . xvfb-run "$@"`,
        "xvfb-run",
        "--auto-servernum",
        ...args,
      ]
    : args
}
