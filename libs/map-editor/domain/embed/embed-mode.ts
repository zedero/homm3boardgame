// Embed mode: another site shows the editor in an iframe and exchanges the map
// with it through postMessage. The page asks for it with `?embed=<its origin>`.
// Without that parameter, or outside an iframe, the editor works as always.

function readEmbedOrigin(): string | null {
  if (window.parent === window) {
    return null;
  }
  const value = new URLSearchParams(window.location.search).get('embed');
  try {
    return value ? new URL(value).origin : null;
  } catch {
    return null;
  }
}

/** The origin of the page that embeds the editor, or null in normal use. */
export const embedOrigin = readEmbedOrigin();

/**
 * Where the editor keeps its data between visits. An embedded editor keeps
 * nothing: the page around it supplies the map, the editor must not overwrite
 * the visitor's own one, and a sandboxed iframe has no localStorage.
 */
export const storage: Pick<Storage, 'getItem' | 'setItem'> =
  embedOrigin === null
    ? localStorage
    : { getItem: () => null, setItem: () => undefined };
