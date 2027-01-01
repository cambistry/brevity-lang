// Whether the compile marks the calls that may go direct (src/direct_calls.js marks them;
// notes/local-calls-go-direct-2026-12-31.md decision 7): `direct: true`, or BREVITY_DIRECT=on;
// `direct: false`, or BREVITY_DIRECT=off, turns it off. Off by default.
export function directs(options = {}) {
  const env = process.env.BREVITY_DIRECT;
  if (options.direct === false || env === 'off') return false;
  return options.direct === true || env === 'on';
}
