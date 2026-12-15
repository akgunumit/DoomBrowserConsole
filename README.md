# DoomBrowserConsole

Play Doom or Neon Relay as **colored ASCII art in Chrome’s DevTools Console**. The page reads your keys and draws the map. Every character in the Console comes from the live game.

[![Doom and Neon Relay running as colored text in the Chrome DevTools Console beside the live controls](media/preview.gif)](https://umit.cc/doom-browser-console)

[Play on umit.cc](https://umit.cc/doom-browser-console) · [Watch the full showcase](https://umit.cc/media/doom-browser-console/showcase.mp4)

## Play

1. Open [example.html](example.html) in desktop Chrome. Keep the included [doom.js](doom.js) beside it.
2. Open the Console with **⌘ Option J** on macOS or **Ctrl Shift J** on Windows and Linux. Dock it on the right or at the bottom.
3. Click **Play** on the page or enter `doom()` in the Console.
4. Choose a trusted local **DOOM.WAD** or **DOOM2.WAD** to start Doom. Prefer a game that needs no other file? Select **Neon Relay**.
5. Click back on the page. Leave DevTools open and keep keyboard focus on the page while playing.

**ASCII** is the default display. Choose **Image** for the original pixels and switch back at any time. Changing the display keeps your place, even when paused. Switching games starts a new run.

Doom mode reads the selected IWAD locally in the browser. The player never uploads it. Your last selected IWAD stays in memory until you quit.

**Neon Relay** is an original three-level game included in the script. Pick up the blue pass, open the gate and reach the green exit panel on Sky Dock, Split Circuit and Last Light.

## Embed the player

Copy **only `doom.js`** to your project. It includes the engine, WebAssembly, controls and Neon Relay. It has no runtime dependencies.

```html
<script src="./doom.js" defer></script>
<button type="button" id="play">Play</button>
<script>
  document.getElementById('play').addEventListener('click', () => doom.play());
</script>
```

Use a classic script. The page can now run `doom()` in its Console.

| Call | Effect |
| --- | --- |
| `doom()` | Open the player. Choose a local game when no default is configured. |
| `doom.play()` | Start immediately when a game is available and the page has focus. |
| `doom(file)` or `doom.play(file)` | Use a File, Blob, Uint8Array or ArrayBuffer containing a complete IWAD. |
| `doom.pick()` | Open the file chooser from a user click. |
| `doom.relay()` | Play the included Neon Relay game directly. |
| `doom.pause()` | Pause the current game. |
| `doom.stop()` | Close the player, stop the worker and audio, and return page focus. |
| `doom.active` | Check whether the player is open. |
| `doom.display` | Read the display mode or set `doom.display = 'ascii'` or `doom.display = 'image'` before or during a run. |
| `doom.layout` | Read the current layout or set it with `doom.layout = 'AZERTY'` or `doom.layout = 'QWERTY'`. |

The window dispatches `doomstart` and `doomstop`. In a single-page app, use these events to pause other Console output and call `doom.stop()` when navigating away.

### Optional host-provided game

If you control the host and have permission to distribute a compatible game, you can configure a same-origin URL on the script. The player requests it only when Doom starts.

```html
<script src="./doom.js" data-iwad="/games/my-game.wad" defer></script>
```

A visitor can retrieve any game data you serve this way. Leave out `data-iwad` for the normal local-file flow. The source archive and single-file player contain no commercial IWAD. The portfolio supplies its own game separately.

## Controls

Choose **AZERTY** or **QWERTY** at the top of the player. You can switch mid-game without restarting. The key labels and Console hints update immediately in both games.

The player starts with QWERTY and recognizes an AZERTY keyboard when you press a distinctive key such as Z. Choosing a layout yourself overrides detection. The player remembers your choice on this site when local storage is available.

| Action | AZERTY | QWERTY | Either layout |
| --- | --- | --- | --- |
| Move forward / back | Z / S | W / S | ↑ / ↓ |
| Turn left / right | Q / D | A / D | ← / → |
| Strafe left / right | A / E | Q / E | |

| Key | Action |
| --- | --- |
| Shift | Run |
| Space | Primary action |
| F | Use doors, switches and exits |
| 1–7 | Select an available slot in Doom. The top row works without Shift on AZERTY. |
| M | Toggle the automap |
| P | Pause or resume |
| R | Restart the current level |
| Enter | Start, resume or advance to the next Neon Relay deck |
| Esc | Quit |

Sound starts muted. Click **Sound off** to enable it. Doom mode plays the IWAD’s digital sound effects and synthesizes MUS scores with Web Audio. Synth instruments can sound different from the original driver. Neon Relay has its own soundtrack.

## How it works

The WebAssembly engine runs in a dedicated worker with a private in-memory filesystem. It simulates 35 game ticks per second. The display updates about 12 times a second and waits for the browser to present each frame before sending another.

In ASCII mode, the player samples the 320 × 200 frame on a grid sized to the dock. Bright areas become dense characters like `#` and `@`. Dark areas become dots and spaces. Nearby characters share colors through `console.log` and `%c`. You can select and copy the text. The player draws health, ammo and controls as separate text rows so they stay legible. Image mode embeds a WebP frame in the Console instead.

The controls use a modal dialog inside a shadow root. Losing page focus pauses the game. The small map shows nearby geometry revealed by the engine. A game switch discards the old worker. Closing the player removes the input handlers and releases the game data.

## Troubleshooting

- **No game in the Console** — Use desktop Chrome, clear Console filters, enable the Info log level and scroll to the newest message. Other browsers can format Console styles differently.
- **Game partly hidden** — Give the dock more space and reset DevTools zoom. A side dock usually provides the largest view. The Console must remain scrolled to the bottom.
- **Keys do nothing** — Click the page again. DevTools captures keystrokes while its prompt has focus.
- **File rejected** — Choose a complete Doom-compatible IWAD up to 64 MiB. Add-on PWADs and source-port extensions are outside the player’s scope.
- **Site restrictions** — Check that the host permits WebAssembly, blob workers and the player’s styles. Use the local example to isolate host integration issues.
- **Console memory** — DevTools keeps some log history. The player skips repeated frames and leaves your existing logs alone. Clear the Console manually after a long run if needed.

## Build and test

The checked-in script is ready to use. To rebuild it, use a recent Node.js with built-in Web APIs, `tar` and an activated Emscripten SDK. The player was built with Node 23.3.0 and Emscripten 4.0.10.

```sh
node source/build.mjs
node --check doom.js
node source/test.mjs
```

The test starts the bundled WebAssembly engine, checks the ASCII output at several dock sizes and plays all three Neon Relay levels to their exits. To also check a local IWAD without embedding it, pass its path.

```sh
node source/test.mjs /path/to/DOOM.WAD
```

For faster edits to the browser UI, cache a local engine build. Rebuild that cache after changing any C source or engine patches.

```sh
node source/engine.mjs core.cjs
node source/build.mjs core.cjs
node source/test.mjs
```

## Source and credits

- [id Software’s Doom engine](https://github.com/id-Software/DOOM) and the [DoomGeneric port](https://github.com/ozkl/doomgeneric/tree/e257a09527062bfb986b6e5e0780839b6cbd5b71) by Ozkl and contributors.
- `source/doomgeneric.tar.gz` contains the upstream engine sources, build files and license. `source/engine.mjs` extracts them to a temporary directory, applies the platform changes and calls Emscripten. `source/bridge.c` connects input, timing, frame output, automap geometry and audio events.
- `source/art.mjs`, `maps.mjs`, `pixels.mjs` and `relay.mjs` generate the original Neon Relay game. The other JavaScript, HTML and CSS files implement the Console display and controls.
- The player code and Neon Relay are provided under [GPL-2.0-or-later](LICENSE). Third-party games, names and artwork remain with their respective owners. The GIF and the full recording show a separately supplied game. The source ZIP includes the GIF and omits the full video.
