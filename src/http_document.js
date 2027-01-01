// HTTP, a service of the host as `HTML` is a browser's (notes/http-is-a-host-service-2026-12-27.md),
// served by the browser (src/codegen/browser/runtime.js) and by the wire host (wire/http.mjs): `get`
// reads a URL, replying its body as Text when it's answered; a failed request (no response, or a
// status not 2xx) replies an `ex`.
export const httpDocument = {
  public: {
    get: ['=f', { args: 'Text', re: 'Text', writes: false }],
  },
};
