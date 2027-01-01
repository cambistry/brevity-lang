import { extract } from '../../index.js';

// ── Interface extraction ──────────────────────────────────────────────────────

describe('type dependency — interface extraction', () => {
  it('interface is extractable from parse alone, independent of caller', () => {
    const { interface: iface } = extract(`
      @get = (
        url: Text
      ) -->
        return response: "hello" as Text
      end @get
    `);
    expect(iface.service).toEqual({ public: { get: ['=f', { args: { url: 'Text' }, re: { response: 'Text' }, writes: false }] } });
  });

  it('interface captures multiple ops with full signatures', () => {
    const { interface: iface } = extract(`
      @read = (
        key: Text
      ) -->
        return value: "v" as Text
      end @read

      @write. = (key: Text, value: Text) -> ...
    `);
    expect(iface.service).toEqual(
      {
        public: {
          read: ['=f', { args: { key: 'Text' }, re: { value: 'Text' }, writes: false }],
          'write.': ['=f', { args: { key: 'Text', value: 'Text' }, writes: true }],
        },
      },
    );
  });

  it('interface for silent public function shows -> .', () => {
    const { interface: iface } = extract('@notify. = (msg: Text) -> ...\n');
    expect(iface.service).toEqual({ public: { 'notify.': ['=f', { args: { msg: 'Text' }, writes: true }] } });
  });
});
