// The browser host's service documents (notes/opre-type-encoding-2026-11-21.md):
// `document`, the page's singleton actor, and `HTML`, the element classes.
//
// `document` is self-contained: a caller can `use :document` without also using
// HTML, so its document can't inherit Node's ops from HTML's; it mirrors
// Document's full surface, so the runtime answers identically whichever entry
// point a caller uses.
//
// HTML: Element is an abstract parent with every non-event-handler attribute
// that applies to every HTML tag, plus content fields (`inner_html`, `children`),
// so one typed constructor covers construction end to end. Per-attribute typing
// (Boolean / Integer / Decimal / Text) lets the validator catch wrong types at
// compile time. Aria buckets ARIA state and properties as one sub-type; its `role`
// serialises to the bare `role=` attribute. Concrete tags use lowercase names
// matching the HTML tag (`div`, `p`); a tag with attributes of its own (`<a>`
// with `href`, `<input>` with `type`, `value`, …) takes them after Element's.
//
// `children` is a list of wire tokens: text runs as bare strings, element
// references as `#<HTML:tag:N>`, closure subscriptions as `#<actor:@N>`; the
// runtime parses each entry to decide what to attach. `inner_html` is read after
// construction; initial content comes through `children`.
//
// Every attribute is optional: the caller may omit any of them, and the runtime
// supplies the default (null for an absent attribute). A few are unions where the
// HTML spec admits several shapes: `hidden` is a boolean attribute that also takes
// "until-found"; `class` is one space-separated string or a list of names;
// `<input value>` straddles text, number and decimal.
//
// Each class's instances list their own ops here; `expandInheritance` adds what
// they inherit from their parents.

import { expandInheritance } from '../../service_doc.js';
import { unionOf, optionalOf, fnOf, genericOf } from '../../type_enc.js';

// Element's attributes. A subclass with params of its own takes only those
// (notes/super-2026-11-19.md), so each such class's `$new` states Element's too.
const ELEMENT_ARGS = {
  id: optionalOf('Text'),
  class: optionalOf(unionOf(['Text', genericOf('List', [['Text']])])),
  style: optionalOf('Text'),
  title: optionalOf('Text'),
  lang: optionalOf('Text'),
  dir: optionalOf('Text'),
  translate: optionalOf('Text'),
  hidden: optionalOf(unionOf(['Boolean', 'Text'])),
  tabindex: optionalOf('Integer'),
  accesskey: optionalOf('Text'),
  draggable: optionalOf('Boolean'),
  contenteditable: optionalOf(unionOf(['Boolean', 'Text'])),
  spellcheck: optionalOf('Boolean'),
  inert: optionalOf('Boolean'),
  autofocus: optionalOf('Boolean'),
  autocapitalize: optionalOf('Text'),
  autocorrect: optionalOf('Text'),
  inputmode: optionalOf('Text'),
  enterkeyhint: optionalOf('Text'),
  is: optionalOf('Text'),
  nonce: optionalOf('Text'),
  popover: optionalOf(unionOf(['Boolean', 'Text'])),
  slot: optionalOf('Text'),
  part: optionalOf('Text'),
  exportparts: optionalOf('Text'),
  itemid: optionalOf('Text'),
  itemprop: optionalOf('Text'),
  itemref: optionalOf('Text'),
  itemscope: optionalOf('Boolean'),
  itemtype: optionalOf('Text'),
  writingsuggestions: optionalOf('Text'),
  virtualkeyboardpolicy: optionalOf('Text'),
  data: optionalOf('Object'),
  aria: optionalOf(':Aria'),
};

// Arbitrary JavaScript, its own grant: a file that can run anything says so in its
// header (`use :eval = JS`). `eval` runs its text at global scope and replies the
// result as Text.
export const jsDocument = {
  public: {
    eval: [{ args: ['Text'], re: ['Text'], writes: false }],
  },
};

export const documentDocument = {
  ':document': {
    public: { $new: [{ re: [':document'], writes: false }] },
    instance: {
      public: {
        title: [{ re: ['Text'], writes: false }],
        first: [{ args: [{ selector: 'Text' }], re: ['Element'], writes: false }],
        body: [{ re: ['body'], writes: false }],
        node_name: [{ re: ['Text'], writes: false }],
        node_type: [{ re: ['Integer'], writes: false }],
        node_value: [{ re: [unionOf(['Text', null])], writes: false }],
        parent_node: [{ re: [unionOf(['Node', null])], writes: false }],
        parent_element: [{ re: [unionOf(['Element', null])], writes: false }],
        child_nodes: [{ re: [genericOf('List', [['Nodes']])], writes: false }],
        first_child: [{ re: [unionOf(['Node', null])], writes: false }],
        last_child: [{ re: [unionOf(['Node', null])], writes: false }],
        next_sibling: [{ re: [unionOf(['Node', null])], writes: false }],
        previous_sibling: [{ re: [unionOf(['Node', null])], writes: false }],
        owner_document: [{ re: [unionOf(['Node', null])], writes: false }],
        is_connected: [{ re: ['Boolean'], writes: false }],
        get_root_node: [{ re: ['Node'], writes: false }],
        contains: [
          { args: ['Node'], re: ['Boolean'], writes: false },
          { args: [{ other: 'Node' }], re: ['Boolean'], writes: false },
        ],
        compare_document_position: [
          { args: ['Node'], re: ['Integer'], writes: false },
          { args: [{ other: 'Node' }], re: ['Integer'], writes: false },
        ],
        clone_node: [
          { re: ['Node'], writes: false },
          { args: ['Boolean'], re: ['Node'], writes: false },
          { args: [{ deep: 'Boolean' }], re: ['Node'], writes: false },
        ],
        is_equal_node: [
          { args: ['Node'], re: ['Boolean'], writes: false },
          { args: [{ other: 'Node' }], re: ['Boolean'], writes: false },
        ],
        is_same_node: [
          { args: ['Node'], re: ['Boolean'], writes: false },
          { args: [{ other: 'Node' }], re: ['Boolean'], writes: false },
        ],
        'normalize!': [{ re: [':*'], writes: true }],
        query_selector: [
          { args: ['Text'], re: [unionOf(['Element', null])], writes: false },
          { args: [{ selector: 'Text' }], re: [unionOf(['Element', null])], writes: false },
        ],
        query_selector_all: [
          { args: ['Text'], re: [genericOf('List', [['Elements']])], writes: false },
          { args: [{ selector: 'Text' }], re: [genericOf('List', [['Elements']])], writes: false },
        ],
        get_elements_by_tag_name: [
          { args: ['Text'], re: [genericOf('List', [['Elements']])], writes: false },
          { args: [{ name: 'Text' }], re: [genericOf('List', [['Elements']])], writes: false },
        ],
        get_elements_by_class_name: [
          { args: ['Text'], re: [genericOf('List', [['Elements']])], writes: false },
          { args: [{ names: 'Text' }], re: [genericOf('List', [['Elements']])], writes: false },
        ],
      },
    },
  },
};

export const domDocument = expandInheritance({
  types: {
    ':Event': [
      {
        prevent: fnOf([{ writes: true }]),
        stop: fnOf([{ writes: true }]),
        stop_immediate: fnOf([{ writes: true }]),
        kind: optionalOf('Text'),
        phase: optionalOf('Integer'),
        bubbles: optionalOf('Boolean'),
        cancelable: optionalOf('Boolean'),
        composed: optionalOf('Boolean'),
        default_prevented: optionalOf('Boolean'),
        is_trusted: optionalOf('Boolean'),
        time_stamp: optionalOf('Float'),
        target: optionalOf(':Element'),
        current_target: optionalOf(':Element'),
        related_target: optionalOf(':Element'),
        key: optionalOf('Text'),
        code: optionalOf('Text'),
        repeat: optionalOf('Boolean'),
        location: optionalOf('Integer'),
        is_composing: optionalOf('Boolean'),
        alt_key: optionalOf('Boolean'),
        ctrl_key: optionalOf('Boolean'),
        shift_key: optionalOf('Boolean'),
        meta_key: optionalOf('Boolean'),
        button: optionalOf('Integer'),
        buttons: optionalOf('Integer'),
        client_x: optionalOf('Float'),
        client_y: optionalOf('Float'),
        screen_x: optionalOf('Float'),
        screen_y: optionalOf('Float'),
        page_x: optionalOf('Float'),
        page_y: optionalOf('Float'),
        offset_x: optionalOf('Float'),
        offset_y: optionalOf('Float'),
      },
    ],
  },
  ':Node': {
    public: { $new: [{ re: [':Node'], writes: false }] },
    instance: {
      public: {
        node_name: [{ re: ['Text'], writes: false }],
        node_type: [{ re: ['Integer'], writes: false }],
        node_value: [{ re: [unionOf(['Text', null])], writes: false }],
        parent_node: [{ re: [unionOf([':Node', null])], writes: false }],
        parent_element: [{ re: [unionOf([':Element', null])], writes: false }],
        child_nodes: [{ re: [genericOf('List', [['Nodes']])], writes: false }],
        first_child: [{ re: [unionOf([':Node', null])], writes: false }],
        last_child: [{ re: [unionOf([':Node', null])], writes: false }],
        next_sibling: [{ re: [unionOf([':Node', null])], writes: false }],
        previous_sibling: [{ re: [unionOf([':Node', null])], writes: false }],
        owner_document: [{ re: [unionOf([':Node', null])], writes: false }],
        is_connected: [{ re: ['Boolean'], writes: false }],
        get_root_node: [{ re: [':Node'], writes: false }],
        contains: [
          { args: [':Node'], re: ['Boolean'], writes: false },
          { args: [{ other: ':Node' }], re: ['Boolean'], writes: false },
        ],
        compare_document_position: [
          { args: [':Node'], re: ['Integer'], writes: false },
          { args: [{ other: ':Node' }], re: ['Integer'], writes: false },
        ],
        clone_node: [
          { re: [':Node'], writes: false },
          { args: ['Boolean'], re: [':Node'], writes: false },
          { args: [{ deep: 'Boolean' }], re: [':Node'], writes: false },
        ],
        is_equal_node: [
          { args: [':Node'], re: ['Boolean'], writes: false },
          { args: [{ other: ':Node' }], re: ['Boolean'], writes: false },
        ],
        is_same_node: [
          { args: [':Node'], re: ['Boolean'], writes: false },
          { args: [{ other: ':Node' }], re: ['Boolean'], writes: false },
        ],
        'normalize!': [{ re: [':*'], writes: true }],
      },
    },
  },
  ':Text': { extends: [':Node'], public: { $new: [{ re: ['Text'], writes: false }] }, instance: {} },
  ':Comment': { extends: [':Node'], public: { $new: [{ re: [':Comment'], writes: false }] }, instance: {} },
  ':Document': {
    extends: [':Node'],
    public: { $new: [{ re: [':Document'], writes: false }] },
    instance: {
      public: {
        title: [{ re: ['Text'], writes: false }],
        first: [{ args: [{ selector: 'Text' }], re: [':Element'], writes: false }],
        body: [{ re: [':body'], writes: false }],
        query_selector: [
          { args: ['Text'], re: [unionOf([':Element', null])], writes: false },
          { args: [{ selector: 'Text' }], re: [unionOf([':Element', null])], writes: false },
        ],
        query_selector_all: [
          { args: ['Text'], re: [genericOf('List', [['Elements']])], writes: false },
          { args: [{ selector: 'Text' }], re: [genericOf('List', [['Elements']])], writes: false },
        ],
        get_elements_by_tag_name: [
          { args: ['Text'], re: [genericOf('List', [['Elements']])], writes: false },
          { args: [{ name: 'Text' }], re: [genericOf('List', [['Elements']])], writes: false },
        ],
        get_elements_by_class_name: [
          { args: ['Text'], re: [genericOf('List', [['Elements']])], writes: false },
          { args: [{ names: 'Text' }], re: [genericOf('List', [['Elements']])], writes: false },
        ],
      },
    },
  },
  ':Element': {
    extends: [':Node'],
    public: { $new: [{ args: [{ ...ELEMENT_ARGS }], re: [':Element'], writes: false }] },
    instance: {
      ':scroll_top': { public: { $set: [{ args: ['Decimal'], writes: true }] } },
      ':scroll_left': { public: { $set: [{ args: ['Decimal'], writes: true }] } },
      public: {
        id: [{ re: [unionOf(['Text', null])], writes: false }],
        class: [{ re: [unionOf(['Text', null])], writes: false }],
        style: [{ re: [unionOf(['Text', null])], writes: false }],
        title: [{ re: [unionOf(['Text', null])], writes: false }],
        lang: [{ re: [unionOf(['Text', null])], writes: false }],
        dir: [{ re: [unionOf(['Text', null])], writes: false }],
        translate: [{ re: [unionOf(['Text', null])], writes: false }],
        hidden: [{ re: [unionOf(['Boolean', null])], writes: false }],
        tabindex: [{ re: [unionOf(['Integer', null])], writes: false }],
        accesskey: [{ re: [unionOf(['Text', null])], writes: false }],
        draggable: [{ re: [unionOf(['Boolean', null])], writes: false }],
        contenteditable: [{ re: [unionOf(['Text', null])], writes: false }],
        spellcheck: [{ re: [unionOf(['Boolean', null])], writes: false }],
        inert: [{ re: [unionOf(['Boolean', null])], writes: false }],
        autofocus: [{ re: [unionOf(['Boolean', null])], writes: false }],
        autocapitalize: [{ re: [unionOf(['Text', null])], writes: false }],
        autocorrect: [{ re: [unionOf(['Text', null])], writes: false }],
        inputmode: [{ re: [unionOf(['Text', null])], writes: false }],
        enterkeyhint: [{ re: [unionOf(['Text', null])], writes: false }],
        is: [{ re: [unionOf(['Text', null])], writes: false }],
        nonce: [{ re: [unionOf(['Text', null])], writes: false }],
        popover: [{ re: [unionOf(['Text', null])], writes: false }],
        slot: [{ re: [unionOf(['Text', null])], writes: false }],
        part: [{ re: [unionOf(['Text', null])], writes: false }],
        exportparts: [{ re: [unionOf(['Text', null])], writes: false }],
        itemid: [{ re: [unionOf(['Text', null])], writes: false }],
        itemprop: [{ re: [unionOf(['Text', null])], writes: false }],
        itemref: [{ re: [unionOf(['Text', null])], writes: false }],
        itemscope: [{ re: [unionOf(['Boolean', null])], writes: false }],
        itemtype: [{ re: [unionOf(['Text', null])], writes: false }],
        writingsuggestions: [{ re: [unionOf(['Text', null])], writes: false }],
        virtualkeyboardpolicy: [{ re: [unionOf(['Text', null])], writes: false }],
        aria: [{ re: [unionOf([':Aria', null])], writes: false }],
        class_list: [{ re: [':ClassList'], writes: false }],
        dataset: [{ re: [':Dataset'], writes: false }],
        outer_html: [{ re: ['Text'], writes: false }],
        outer_text: [{ re: ['Text'], writes: false }],
        tag_name: [{ re: ['Text'], writes: false }],
        local_name: [{ re: ['Text'], writes: false }],
        namespace_uri: [{ re: [unionOf(['Text', null])], writes: false }],
        prefix: [{ re: [unionOf(['Text', null])], writes: false }],
        children: [{ re: [genericOf('List', [['Elements']])], writes: false }],
        first_element_child: [{ re: [unionOf([':Element', null])], writes: false }],
        last_element_child: [{ re: [unionOf([':Element', null])], writes: false }],
        next_element_sibling: [{ re: [unionOf([':Element', null])], writes: false }],
        previous_element_sibling: [{ re: [unionOf([':Element', null])], writes: false }],
        child_element_count: [{ re: ['Integer'], writes: false }],
        has_attributes: [{ re: ['Boolean'], writes: false }],
        get_attribute_names: [{ re: [genericOf('List', [['Text']])], writes: false }],
        get_attribute: [
          { args: ['Text'], re: [unionOf(['Text', null])], writes: false },
          { args: [{ name: 'Text' }], re: [unionOf(['Text', null])], writes: false },
        ],
        has_attribute: [
          { args: ['Text'], re: ['Boolean'], writes: false },
          { args: [{ name: 'Text' }], re: ['Boolean'], writes: false },
        ],
        'set_attribute!': [
          { args: ['Text', 'Text'], re: [':*'], writes: true },
          { args: [{ name: 'Text', value: 'Text' }], re: [':*'], writes: true },
        ],
        'remove_attribute!': [
          { args: ['Text'], re: [':*'], writes: true },
          { args: [{ name: 'Text' }], re: [':*'], writes: true },
        ],
        'toggle_attribute!': [
          { args: ['Text'], re: [':*'], writes: true },
          { args: ['Text', 'Boolean'], re: [':*'], writes: true },
          {
            args: [{ name: 'Text', force: optionalOf('Boolean') }],
            re: [':*'],
            writes: true,
          },
        ],
        query_selector: [
          { args: ['Text'], re: [unionOf([':Element', null])], writes: false },
          { args: [{ selector: 'Text' }], re: [unionOf([':Element', null])], writes: false },
        ],
        query_selector_all: [
          { args: ['Text'], re: [genericOf('List', [['Elements']])], writes: false },
          { args: [{ selector: 'Text' }], re: [genericOf('List', [['Elements']])], writes: false },
        ],
        closest: [
          { args: ['Text'], re: [unionOf([':Element', null])], writes: false },
          { args: [{ selector: 'Text' }], re: [unionOf([':Element', null])], writes: false },
        ],
        matches: [
          { args: ['Text'], re: ['Boolean'], writes: false },
          { args: [{ selector: 'Text' }], re: ['Boolean'], writes: false },
        ],
        get_elements_by_tag_name: [
          { args: ['Text'], re: [genericOf('List', [['Elements']])], writes: false },
          { args: [{ name: 'Text' }], re: [genericOf('List', [['Elements']])], writes: false },
        ],
        get_elements_by_class_name: [
          { args: ['Text'], re: [genericOf('List', [['Elements']])], writes: false },
          { args: [{ names: 'Text' }], re: [genericOf('List', [['Elements']])], writes: false },
        ],
        client_width: [{ re: ['Integer'], writes: false }],
        client_height: [{ re: ['Integer'], writes: false }],
        client_top: [{ re: ['Integer'], writes: false }],
        client_left: [{ re: ['Integer'], writes: false }],
        offset_width: [{ re: ['Integer'], writes: false }],
        offset_height: [{ re: ['Integer'], writes: false }],
        offset_top: [{ re: ['Integer'], writes: false }],
        offset_left: [{ re: ['Integer'], writes: false }],
        offset_parent: [{ re: [unionOf([':Element', null])], writes: false }],
        scroll_width: [{ re: ['Integer'], writes: false }],
        scroll_height: [{ re: ['Integer'], writes: false }],
        scroll_top: [{ re: ['Decimal'], writes: false }],
        scroll_left: [{ re: ['Decimal'], writes: false }],
        bounding_client_rect: [{ re: ['Object'], writes: false }],
        client_rects: [{ re: [genericOf('List', [['Objects']])], writes: false }],
        'focus!': [
          { re: [':*'], writes: true },
          {
            args: [{ prevent_scroll: optionalOf('Boolean') }],
            re: [':*'],
            writes: true,
          },
        ],
        'blur!': [{ re: [':*'], writes: true }],
        'click!': [{ re: [':*'], writes: true }],
        'scroll!': [
          { args: ['Decimal', 'Decimal'], re: [':*'], writes: true },
          {
            args: [
              {
                left: optionalOf('Decimal'),
                top: optionalOf('Decimal'),
                behavior: optionalOf('Text'),
              },
            ],
            re: [':*'],
            writes: true,
          },
        ],
        'scroll_to!': [
          { args: ['Decimal', 'Decimal'], re: [':*'], writes: true },
          {
            args: [
              {
                left: optionalOf('Decimal'),
                top: optionalOf('Decimal'),
                behavior: optionalOf('Text'),
              },
            ],
            re: [':*'],
            writes: true,
          },
        ],
        'scroll_by!': [
          { args: ['Decimal', 'Decimal'], re: [':*'], writes: true },
          {
            args: [
              {
                left: optionalOf('Decimal'),
                top: optionalOf('Decimal'),
                behavior: optionalOf('Text'),
              },
            ],
            re: [':*'],
            writes: true,
          },
        ],
        'scroll_into_view!': [
          { re: [':*'], writes: true },
          { args: ['Boolean'], re: [':*'], writes: true },
          {
            args: [
              {
                behavior: optionalOf('Text'),
                block: optionalOf('Text'),
                inline: optionalOf('Text'),
              },
            ],
            re: [':*'],
            writes: true,
          },
        ],
        'before!': [
          { args: [genericOf('List', [['Anything']])], re: [':*'], writes: true },
          {
            args: [{ items: genericOf('List', [['Anything']]) }],
            re: [':*'],
            writes: true,
          },
        ],
        'after!': [
          { args: [genericOf('List', [['Anything']])], re: [':*'], writes: true },
          {
            args: [{ items: genericOf('List', [['Anything']]) }],
            re: [':*'],
            writes: true,
          },
        ],
        'replace_with!': [
          { args: [genericOf('List', [['Anything']])], re: [':*'], writes: true },
          {
            args: [{ items: genericOf('List', [['Anything']]) }],
            re: [':*'],
            writes: true,
          },
        ],
        'remove!': [{ re: [':*'], writes: true }],
        'insert_adjacent_element!': [
          {
            args: [{ position: 'Text', element: ':Element' }],
            re: [':*'],
            writes: true,
          },
        ],
        'insert_adjacent_text!': [{ args: [{ position: 'Text', text: 'Text' }], re: [':*'], writes: true }],
        'insert_adjacent_html!': [{ args: [{ position: 'Text', html: 'Text' }], re: [':*'], writes: true }],
      },
    },
  },
  ':Aria': {
    public: {
      $new: [
        {
          args: [
            {
              role: optionalOf('Text'),
              label: optionalOf('Text'),
              labelledby: optionalOf('Text'),
              describedby: optionalOf('Text'),
              description: optionalOf('Text'),
              details: optionalOf('Text'),
              hidden: optionalOf('Boolean'),
              disabled: optionalOf('Boolean'),
              readonly: optionalOf('Boolean'),
              required: optionalOf('Boolean'),
              invalid: optionalOf('Text'),
              errormessage: optionalOf('Text'),
              checked: optionalOf('Text'),
              pressed: optionalOf('Text'),
              selected: optionalOf('Boolean'),
              expanded: optionalOf('Boolean'),
              busy: optionalOf('Boolean'),
              live: optionalOf('Text'),
              atomic: optionalOf('Boolean'),
              relevant: optionalOf('Text'),
              current: optionalOf('Text'),
              haspopup: optionalOf('Text'),
              level: optionalOf('Integer'),
              modal: optionalOf('Boolean'),
              multiline: optionalOf('Boolean'),
              multiselectable: optionalOf('Boolean'),
              orientation: optionalOf('Text'),
              placeholder: optionalOf('Text'),
              sort: optionalOf('Text'),
              valuemax: optionalOf('Decimal'),
              valuemin: optionalOf('Decimal'),
              valuenow: optionalOf('Decimal'),
              valuetext: optionalOf('Text'),
              autocomplete: optionalOf('Text'),
              keyshortcuts: optionalOf('Text'),
              roledescription: optionalOf('Text'),
              activedescendant: optionalOf('Text'),
              controls: optionalOf('Text'),
              flowto: optionalOf('Text'),
              owns: optionalOf('Text'),
              colcount: optionalOf('Integer'),
              colindex: optionalOf('Integer'),
              colspan: optionalOf('Integer'),
              rowcount: optionalOf('Integer'),
              rowindex: optionalOf('Integer'),
              rowspan: optionalOf('Integer'),
              posinset: optionalOf('Integer'),
              setsize: optionalOf('Integer'),
            },
          ],
          re: [':Aria'],
          writes: false,
        },
      ],
    },
    instance: {
      public: {
        role: [{ re: [unionOf(['Text', null])], writes: false }],
        label: [{ re: [unionOf(['Text', null])], writes: false }],
        labelledby: [{ re: [unionOf(['Text', null])], writes: false }],
        describedby: [{ re: [unionOf(['Text', null])], writes: false }],
        description: [{ re: [unionOf(['Text', null])], writes: false }],
        details: [{ re: [unionOf(['Text', null])], writes: false }],
        hidden: [{ re: [unionOf(['Boolean', null])], writes: false }],
        disabled: [{ re: [unionOf(['Boolean', null])], writes: false }],
        readonly: [{ re: [unionOf(['Boolean', null])], writes: false }],
        required: [{ re: [unionOf(['Boolean', null])], writes: false }],
        invalid: [{ re: [unionOf(['Text', null])], writes: false }],
        errormessage: [{ re: [unionOf(['Text', null])], writes: false }],
        checked: [{ re: [unionOf(['Text', null])], writes: false }],
        pressed: [{ re: [unionOf(['Text', null])], writes: false }],
        selected: [{ re: [unionOf(['Boolean', null])], writes: false }],
        expanded: [{ re: [unionOf(['Boolean', null])], writes: false }],
        busy: [{ re: [unionOf(['Boolean', null])], writes: false }],
        live: [{ re: [unionOf(['Text', null])], writes: false }],
        atomic: [{ re: [unionOf(['Boolean', null])], writes: false }],
        relevant: [{ re: [unionOf(['Text', null])], writes: false }],
        current: [{ re: [unionOf(['Text', null])], writes: false }],
        haspopup: [{ re: [unionOf(['Text', null])], writes: false }],
        level: [{ re: [unionOf(['Integer', null])], writes: false }],
        modal: [{ re: [unionOf(['Boolean', null])], writes: false }],
        multiline: [{ re: [unionOf(['Boolean', null])], writes: false }],
        multiselectable: [{ re: [unionOf(['Boolean', null])], writes: false }],
        orientation: [{ re: [unionOf(['Text', null])], writes: false }],
        placeholder: [{ re: [unionOf(['Text', null])], writes: false }],
        sort: [{ re: [unionOf(['Text', null])], writes: false }],
        valuemax: [{ re: [unionOf(['Decimal', null])], writes: false }],
        valuemin: [{ re: [unionOf(['Decimal', null])], writes: false }],
        valuenow: [{ re: [unionOf(['Decimal', null])], writes: false }],
        valuetext: [{ re: [unionOf(['Text', null])], writes: false }],
        autocomplete: [{ re: [unionOf(['Text', null])], writes: false }],
        keyshortcuts: [{ re: [unionOf(['Text', null])], writes: false }],
        roledescription: [{ re: [unionOf(['Text', null])], writes: false }],
        activedescendant: [{ re: [unionOf(['Text', null])], writes: false }],
        controls: [{ re: [unionOf(['Text', null])], writes: false }],
        flowto: [{ re: [unionOf(['Text', null])], writes: false }],
        owns: [{ re: [unionOf(['Text', null])], writes: false }],
        colcount: [{ re: [unionOf(['Integer', null])], writes: false }],
        colindex: [{ re: [unionOf(['Integer', null])], writes: false }],
        colspan: [{ re: [unionOf(['Integer', null])], writes: false }],
        rowcount: [{ re: [unionOf(['Integer', null])], writes: false }],
        rowindex: [{ re: [unionOf(['Integer', null])], writes: false }],
        rowspan: [{ re: [unionOf(['Integer', null])], writes: false }],
        posinset: [{ re: [unionOf(['Integer', null])], writes: false }],
        setsize: [{ re: [unionOf(['Integer', null])], writes: false }],
      },
    },
  },
  ':ClassList': {
    public: { $new: [{ re: [':ClassList'], writes: false }] },
    instance: {
      ':value': { public: { $set: [{ args: ['Text'], writes: true }] } },
      public: {
        length: [{ re: ['Integer'], writes: false }],
        value: [{ re: ['Text'], writes: false }],
        item: [
          { args: ['Integer'], re: [unionOf(['Text', null])], writes: false },
          { args: [{ index: 'Integer' }], re: [unionOf(['Text', null])], writes: false },
        ],
        contains: [
          { args: ['Text'], re: ['Boolean'], writes: false },
          { args: [{ token: 'Text' }], re: ['Boolean'], writes: false },
        ],
        'add!': [
          { args: ['Text'], re: [':*'], writes: true },
          { args: [genericOf('List', [['Text']])], re: [':*'], writes: true },
          {
            args: [{ tokens: genericOf('List', [['Text']]) }],
            re: [':*'],
            writes: true,
          },
        ],
        'remove!': [
          { args: ['Text'], re: [':*'], writes: true },
          { args: [genericOf('List', [['Text']])], re: [':*'], writes: true },
          {
            args: [{ tokens: genericOf('List', [['Text']]) }],
            re: [':*'],
            writes: true,
          },
        ],
        'toggle!': [
          { args: ['Text'], re: ['Boolean'], writes: true },
          { args: ['Text', 'Boolean'], re: ['Boolean'], writes: true },
          {
            args: [{ token: 'Text', force: optionalOf('Boolean') }],
            re: ['Boolean'],
            writes: true,
          },
        ],
        'replace!': [
          { args: ['Text', 'Text'], re: ['Boolean'], writes: true },
          { args: [{ old_token: 'Text', new_token: 'Text' }], re: ['Boolean'], writes: true },
        ],
      },
    },
  },
  ':Dataset': {
    public: { $new: [{ re: [':Dataset'], writes: false }] },
    instance: {
      public: {
        size: [{ re: ['Integer'], writes: false }],
        has: [
          { args: ['Text'], re: ['Boolean'], writes: false },
          { args: [{ key: 'Text' }], re: ['Boolean'], writes: false },
        ],
        get: [
          { args: ['Text'], re: [unionOf(['Text', null])], writes: false },
          { args: [{ key: 'Text' }], re: [unionOf(['Text', null])], writes: false },
        ],
        'put!': [
          { args: ['Text', 'Text'], re: [':*'], writes: true },
          { args: [{ key: 'Text', value: 'Text' }], re: [':*'], writes: true },
        ],
        'remove!': [
          { args: ['Text'], re: [':*'], writes: true },
          { args: [{ key: 'Text' }], re: [':*'], writes: true },
        ],
        keys: [{ re: [genericOf('List', [['Text']])], writes: false }],
        values: [{ re: [genericOf('List', [['Text']])], writes: false }],
        entries: [{ re: [genericOf('List', [['Objects']])], writes: false }],
      },
    },
  },
  ':TextElement': {
    extends: [':Element'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Text']])) }],
          re: [':TextElement'],
          writes: false,
        },
      ],
    },
    instance: {
      ':inner_html': { public: { $set: [{ args: ['Text'], writes: true }] } },
      ':text_content': { public: { $set: [{ args: ['Text'], writes: true }] } },
      ':inner_text': { public: { $set: [{ args: ['Text'], writes: true }] } },
      public: {
        inner_html: [{ re: ['Text'], writes: false }],
        text_content: [{ re: ['Text'], writes: false }],
        inner_text: [{ re: ['Text'], writes: false }],
        'append!': [
          { args: ['Text'], re: [':*'], writes: true },
          { args: [genericOf('List', [['Text']])], re: [':*'], writes: true },
          {
            args: [{ items: genericOf('List', [['Text']]) }],
            re: [':*'],
            writes: true,
          },
        ],
        'prepend!': [
          { args: ['Text'], re: [':*'], writes: true },
          { args: [genericOf('List', [['Text']])], re: [':*'], writes: true },
          {
            args: [{ items: genericOf('List', [['Text']]) }],
            re: [':*'],
            writes: true,
          },
        ],
        'replace_children!': [
          { args: ['Text'], re: [':*'], writes: true },
          { args: [genericOf('List', [['Text']])], re: [':*'], writes: true },
          {
            args: [{ items: genericOf('List', [['Text']]) }],
            re: [':*'],
            writes: true,
          },
        ],
        'insert_adjacent_text!': [{ args: [{ position: 'Text', text: 'Text' }], re: [':*'], writes: true }],
        'insert_adjacent_html!': [{ args: [{ position: 'Text', html: 'Text' }], re: [':*'], writes: true }],
      },
    },
  },
  ':ParentElement': {
    extends: [':Element'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':ParentElement'],
          writes: false,
        },
      ],
    },
    instance: {
      ':inner_html': { public: { $set: [{ args: ['Text'], writes: true }] } },
      ':text_content': { public: { $set: [{ args: ['Text'], writes: true }] } },
      ':inner_text': { public: { $set: [{ args: ['Text'], writes: true }] } },
      public: {
        inner_html: [{ re: ['Text'], writes: false }],
        text_content: [{ re: ['Text'], writes: false }],
        inner_text: [{ re: ['Text'], writes: false }],
        'append_child!': [
          { args: [':Element'], re: [':*'], writes: true },
          { args: [{ child: ':Element' }], re: [':*'], writes: true },
        ],
        'insert_before!': [
          { args: [':Element', optionalOf(':Element')], re: [':*'], writes: true },
          {
            args: [{ new_child: ':Element', ref_child: optionalOf(':Element') }],
            re: [':*'],
            writes: true,
          },
        ],
        'remove_child!': [
          { args: [':Element'], re: [':*'], writes: true },
          { args: [{ child: ':Element' }], re: [':*'], writes: true },
        ],
        'replace_child!': [
          { args: [':Element', ':Element'], re: [':*'], writes: true },
          {
            args: [{ new_child: ':Element', old_child: ':Element' }],
            re: [':*'],
            writes: true,
          },
        ],
        'append!': [
          { args: [':Element'], re: [':*'], writes: true },
          { args: ['Text'], re: [':*'], writes: true },
          { args: [genericOf('List', [['Anything']])], re: [':*'], writes: true },
          {
            args: [{ items: genericOf('List', [['Anything']]) }],
            re: [':*'],
            writes: true,
          },
        ],
        'prepend!': [
          { args: [':Element'], re: [':*'], writes: true },
          { args: ['Text'], re: [':*'], writes: true },
          { args: [genericOf('List', [['Anything']])], re: [':*'], writes: true },
          {
            args: [{ items: genericOf('List', [['Anything']]) }],
            re: [':*'],
            writes: true,
          },
        ],
        'replace_children!': [
          { args: [':Element'], re: [':*'], writes: true },
          { args: ['Text'], re: [':*'], writes: true },
          { args: [genericOf('List', [['Anything']])], re: [':*'], writes: true },
          {
            args: [{ items: genericOf('List', [['Anything']]) }],
            re: [':*'],
            writes: true,
          },
        ],
        'insert_adjacent_element!': [
          {
            args: [{ position: 'Text', element: ':Element' }],
            re: [':*'],
            writes: true,
          },
        ],
        'insert_adjacent_text!': [{ args: [{ position: 'Text', text: 'Text' }], re: [':*'], writes: true }],
        'insert_adjacent_html!': [{ args: [{ position: 'Text', html: 'Text' }], re: [':*'], writes: true }],
      },
    },
  },
  ':html': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':html'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':head': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':head'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':style': {
    extends: [':TextElement'],
    public: {
      $new: [
        {
          args: [
            {
              ...ELEMENT_ARGS,
              children: optionalOf(genericOf('List', [['Text']])),
              media: optionalOf('Text'),
            },
          ],
          re: [':style'],
          writes: false,
        },
      ],
    },
    instance: { public: { media: [{ re: [unionOf(['Text', null])], writes: false }] } },
  },
  ':body': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':body'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':header': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':header'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':footer': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':footer'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':main': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':main'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':nav': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':nav'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':section': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':section'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':article': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':article'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':aside': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':aside'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':h1': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':h1'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':h2': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':h2'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':h3': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':h3'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':h4': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':h4'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':h5': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':h5'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':h6': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':h6'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':div': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':div'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':p': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':p'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':span': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':span'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':pre': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':pre'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':hr': {
    extends: [':Element'],
    public: { $new: [{ args: [{ ...ELEMENT_ARGS }], re: [':hr'], writes: false }] },
    instance: {},
  },
  ':br': {
    extends: [':Element'],
    public: { $new: [{ args: [{ ...ELEMENT_ARGS }], re: [':br'], writes: false }] },
    instance: {},
  },
  ':blockquote': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [
            {
              ...ELEMENT_ARGS,
              children: optionalOf(genericOf('List', [['Anything']])),
              cite: optionalOf('Text'),
            },
          ],
          re: [':blockquote'],
          writes: false,
        },
      ],
    },
    instance: { public: { cite: [{ re: [unionOf(['Text', null])], writes: false }] } },
  },
  ':a': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [
            {
              ...ELEMENT_ARGS,
              children: optionalOf(genericOf('List', [['Anything']])),
              href: optionalOf('Text'),
              target: optionalOf('Text'),
              rel: optionalOf('Text'),
              download: optionalOf(unionOf(['Boolean', 'Text'])),
              type: optionalOf('Text'),
              hreflang: optionalOf('Text'),
              ping: optionalOf('Text'),
              referrerpolicy: optionalOf('Text'),
            },
          ],
          re: [':a'],
          writes: false,
        },
      ],
    },
    instance: {
      public: {
        href: [{ re: [unionOf(['Text', null])], writes: false }],
        target: [{ re: [unionOf(['Text', null])], writes: false }],
        rel: [{ re: [unionOf(['Text', null])], writes: false }],
        download: [{ re: [unionOf(['Text', null])], writes: false }],
        type: [{ re: [unionOf(['Text', null])], writes: false }],
        hreflang: [{ re: [unionOf(['Text', null])], writes: false }],
        ping: [{ re: [unionOf(['Text', null])], writes: false }],
        referrerpolicy: [{ re: [unionOf(['Text', null])], writes: false }],
      },
    },
  },
  ':em': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':em'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':strong': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':strong'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':code': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':code'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':mark': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':mark'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':small': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':small'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':ul': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':ul'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':ol': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [
            {
              ...ELEMENT_ARGS,
              children: optionalOf(genericOf('List', [['Anything']])),
              type: optionalOf('Text'),
              start: optionalOf('Integer'),
              reversed: optionalOf('Boolean'),
            },
          ],
          re: [':ol'],
          writes: false,
        },
      ],
    },
    instance: {
      public: {
        type: [{ re: [unionOf(['Text', null])], writes: false }],
        start: [{ re: [unionOf(['Integer', null])], writes: false }],
        reversed: [{ re: [unionOf(['Boolean', null])], writes: false }],
      },
    },
  },
  ':li': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [
            {
              ...ELEMENT_ARGS,
              children: optionalOf(genericOf('List', [['Anything']])),
              value: optionalOf('Integer'),
            },
          ],
          re: [':li'],
          writes: false,
        },
      ],
    },
    instance: { public: { value: [{ re: [unionOf(['Integer', null])], writes: false }] } },
  },
  ':dl': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':dl'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':dt': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':dt'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':dd': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':dd'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':table': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':table'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':thead': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':thead'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':tbody': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':tbody'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':tr': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':tr'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':td': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [
            {
              ...ELEMENT_ARGS,
              children: optionalOf(genericOf('List', [['Anything']])),
              colspan: optionalOf('Integer'),
              rowspan: optionalOf('Integer'),
              headers: optionalOf('Text'),
            },
          ],
          re: [':td'],
          writes: false,
        },
      ],
    },
    instance: {
      public: {
        colspan: [{ re: [unionOf(['Integer', null])], writes: false }],
        rowspan: [{ re: [unionOf(['Integer', null])], writes: false }],
        headers: [{ re: [unionOf(['Text', null])], writes: false }],
      },
    },
  },
  ':th': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [
            {
              ...ELEMENT_ARGS,
              children: optionalOf(genericOf('List', [['Anything']])),
              colspan: optionalOf('Integer'),
              rowspan: optionalOf('Integer'),
              headers: optionalOf('Text'),
              scope: optionalOf('Text'),
              abbr: optionalOf('Text'),
            },
          ],
          re: [':th'],
          writes: false,
        },
      ],
    },
    instance: {
      public: {
        colspan: [{ re: [unionOf(['Integer', null])], writes: false }],
        rowspan: [{ re: [unionOf(['Integer', null])], writes: false }],
        headers: [{ re: [unionOf(['Text', null])], writes: false }],
        scope: [{ re: [unionOf(['Text', null])], writes: false }],
        abbr: [{ re: [unionOf(['Text', null])], writes: false }],
      },
    },
  },
  ':caption': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':caption'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':form': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [
            {
              ...ELEMENT_ARGS,
              children: optionalOf(genericOf('List', [['Anything']])),
              action: optionalOf('Text'),
              method: optionalOf('Text'),
              target: optionalOf('Text'),
              enctype: optionalOf('Text'),
              autocomplete: optionalOf('Text'),
              novalidate: optionalOf('Boolean'),
              name: optionalOf('Text'),
            },
          ],
          re: [':form'],
          writes: false,
        },
      ],
    },
    instance: {
      public: {
        action: [{ re: [unionOf(['Text', null])], writes: false }],
        method: [{ re: [unionOf(['Text', null])], writes: false }],
        target: [{ re: [unionOf(['Text', null])], writes: false }],
        enctype: [{ re: [unionOf(['Text', null])], writes: false }],
        autocomplete: [{ re: [unionOf(['Text', null])], writes: false }],
        novalidate: [{ re: [unionOf(['Boolean', null])], writes: false }],
        name: [{ re: [unionOf(['Text', null])], writes: false }],
      },
    },
  },
  ':input': {
    extends: [':Element'],
    public: {
      $new: [
        {
          args: [
            {
              ...ELEMENT_ARGS,
              type: optionalOf('Text'),
              name: optionalOf('Text'),
              value: optionalOf(unionOf(['Text', 'Integer', 'Decimal'])),
              placeholder: optionalOf('Text'),
              required: optionalOf('Boolean'),
              disabled: optionalOf('Boolean'),
              readonly: optionalOf('Boolean'),
              min: optionalOf(unionOf(['Integer', 'Decimal', 'Text'])),
              max: optionalOf(unionOf(['Integer', 'Decimal', 'Text'])),
              step: optionalOf(unionOf(['Integer', 'Decimal', 'Text'])),
              minlength: optionalOf('Integer'),
              maxlength: optionalOf('Integer'),
              pattern: optionalOf('Text'),
              accept: optionalOf('Text'),
              multiple: optionalOf('Boolean'),
              checked: optionalOf('Boolean'),
              autocomplete: optionalOf('Text'),
              list: optionalOf('Text'),
              src: optionalOf('Text'),
              alt: optionalOf('Text'),
              form: optionalOf('Text'),
              height: optionalOf(unionOf(['Integer', 'Text'])),
              width: optionalOf(unionOf(['Integer', 'Text'])),
              size: optionalOf('Integer'),
            },
          ],
          re: [':input'],
          writes: false,
        },
      ],
    },
    instance: {
      public: {
        type: [{ re: [unionOf(['Text', null])], writes: false }],
        name: [{ re: [unionOf(['Text', null])], writes: false }],
        value: [{ re: [unionOf(['Text', null])], writes: false }],
        placeholder: [{ re: [unionOf(['Text', null])], writes: false }],
        required: [{ re: [unionOf(['Boolean', null])], writes: false }],
        disabled: [{ re: [unionOf(['Boolean', null])], writes: false }],
        readonly: [{ re: [unionOf(['Boolean', null])], writes: false }],
        min: [{ re: [unionOf(['Text', null])], writes: false }],
        max: [{ re: [unionOf(['Text', null])], writes: false }],
        step: [{ re: [unionOf(['Text', null])], writes: false }],
        minlength: [{ re: [unionOf(['Integer', null])], writes: false }],
        maxlength: [{ re: [unionOf(['Integer', null])], writes: false }],
        pattern: [{ re: [unionOf(['Text', null])], writes: false }],
        accept: [{ re: [unionOf(['Text', null])], writes: false }],
        multiple: [{ re: [unionOf(['Boolean', null])], writes: false }],
        checked: [{ re: [unionOf(['Boolean', null])], writes: false }],
        autocomplete: [{ re: [unionOf(['Text', null])], writes: false }],
        list: [{ re: [unionOf(['Text', null])], writes: false }],
        src: [{ re: [unionOf(['Text', null])], writes: false }],
        alt: [{ re: [unionOf(['Text', null])], writes: false }],
        form: [{ re: [unionOf(['Text', null])], writes: false }],
        height: [{ re: [unionOf(['Text', null])], writes: false }],
        width: [{ re: [unionOf(['Text', null])], writes: false }],
        size: [{ re: [unionOf(['Integer', null])], writes: false }],
      },
    },
  },
  ':button': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [
            {
              ...ELEMENT_ARGS,
              children: optionalOf(genericOf('List', [['Anything']])),
              type: optionalOf('Text'),
              name: optionalOf('Text'),
              value: optionalOf(unionOf(['Text', 'Integer'])),
              disabled: optionalOf('Boolean'),
              form: optionalOf('Text'),
              formaction: optionalOf('Text'),
              formmethod: optionalOf('Text'),
              formnovalidate: optionalOf('Boolean'),
              formtarget: optionalOf('Text'),
            },
          ],
          re: [':button'],
          writes: false,
        },
      ],
    },
    instance: {
      public: {
        type: [{ re: [unionOf(['Text', null])], writes: false }],
        name: [{ re: [unionOf(['Text', null])], writes: false }],
        value: [{ re: [unionOf(['Text', null])], writes: false }],
        disabled: [{ re: [unionOf(['Boolean', null])], writes: false }],
        form: [{ re: [unionOf(['Text', null])], writes: false }],
        formaction: [{ re: [unionOf(['Text', null])], writes: false }],
        formmethod: [{ re: [unionOf(['Text', null])], writes: false }],
        formnovalidate: [{ re: [unionOf(['Boolean', null])], writes: false }],
        formtarget: [{ re: [unionOf(['Text', null])], writes: false }],
      },
    },
  },
  ':select': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [
            {
              ...ELEMENT_ARGS,
              children: optionalOf(genericOf('List', [['Anything']])),
              name: optionalOf('Text'),
              multiple: optionalOf('Boolean'),
              required: optionalOf('Boolean'),
              disabled: optionalOf('Boolean'),
              size: optionalOf('Integer'),
              autocomplete: optionalOf('Text'),
              form: optionalOf('Text'),
            },
          ],
          re: [':select'],
          writes: false,
        },
      ],
    },
    instance: {
      public: {
        name: [{ re: [unionOf(['Text', null])], writes: false }],
        multiple: [{ re: [unionOf(['Boolean', null])], writes: false }],
        required: [{ re: [unionOf(['Boolean', null])], writes: false }],
        disabled: [{ re: [unionOf(['Boolean', null])], writes: false }],
        size: [{ re: [unionOf(['Integer', null])], writes: false }],
        autocomplete: [{ re: [unionOf(['Text', null])], writes: false }],
        form: [{ re: [unionOf(['Text', null])], writes: false }],
      },
    },
  },
  ':option': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [
            {
              ...ELEMENT_ARGS,
              children: optionalOf(genericOf('List', [['Anything']])),
              value: optionalOf(unionOf(['Text', 'Integer', 'Decimal'])),
              selected: optionalOf('Boolean'),
              disabled: optionalOf('Boolean'),
              label: optionalOf('Text'),
            },
          ],
          re: [':option'],
          writes: false,
        },
      ],
    },
    instance: {
      public: {
        value: [{ re: [unionOf(['Text', null])], writes: false }],
        selected: [{ re: [unionOf(['Boolean', null])], writes: false }],
        disabled: [{ re: [unionOf(['Boolean', null])], writes: false }],
        label: [{ re: [unionOf(['Text', null])], writes: false }],
      },
    },
  },
  ':textarea': {
    extends: [':TextElement'],
    public: {
      $new: [
        {
          args: [
            {
              ...ELEMENT_ARGS,
              children: optionalOf(genericOf('List', [['Text']])),
              name: optionalOf('Text'),
              rows: optionalOf('Integer'),
              cols: optionalOf('Integer'),
              placeholder: optionalOf('Text'),
              required: optionalOf('Boolean'),
              disabled: optionalOf('Boolean'),
              readonly: optionalOf('Boolean'),
              minlength: optionalOf('Integer'),
              maxlength: optionalOf('Integer'),
              wrap: optionalOf('Text'),
              autocomplete: optionalOf('Text'),
              form: optionalOf('Text'),
            },
          ],
          re: [':textarea'],
          writes: false,
        },
      ],
    },
    instance: {
      public: {
        name: [{ re: [unionOf(['Text', null])], writes: false }],
        rows: [{ re: [unionOf(['Integer', null])], writes: false }],
        cols: [{ re: [unionOf(['Integer', null])], writes: false }],
        placeholder: [{ re: [unionOf(['Text', null])], writes: false }],
        required: [{ re: [unionOf(['Boolean', null])], writes: false }],
        disabled: [{ re: [unionOf(['Boolean', null])], writes: false }],
        readonly: [{ re: [unionOf(['Boolean', null])], writes: false }],
        minlength: [{ re: [unionOf(['Integer', null])], writes: false }],
        maxlength: [{ re: [unionOf(['Integer', null])], writes: false }],
        wrap: [{ re: [unionOf(['Text', null])], writes: false }],
        autocomplete: [{ re: [unionOf(['Text', null])], writes: false }],
        form: [{ re: [unionOf(['Text', null])], writes: false }],
      },
    },
  },
  ':label': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [
            {
              ...ELEMENT_ARGS,
              children: optionalOf(genericOf('List', [['Anything']])),
              for: optionalOf('Text'),
              form: optionalOf('Text'),
            },
          ],
          re: [':label'],
          writes: false,
        },
      ],
    },
    instance: {
      public: {
        for: [{ re: [unionOf(['Text', null])], writes: false }],
        form: [{ re: [unionOf(['Text', null])], writes: false }],
      },
    },
  },
  ':img': {
    extends: [':Element'],
    public: {
      $new: [
        {
          args: [
            {
              ...ELEMENT_ARGS,
              src: optionalOf('Text'),
              srcset: optionalOf('Text'),
              alt: optionalOf('Text'),
              width: optionalOf(unionOf(['Integer', 'Text'])),
              height: optionalOf(unionOf(['Integer', 'Text'])),
              sizes: optionalOf('Text'),
              loading: optionalOf('Text'),
              decoding: optionalOf('Text'),
              fetchpriority: optionalOf('Text'),
              crossorigin: optionalOf('Text'),
              referrerpolicy: optionalOf('Text'),
              usemap: optionalOf('Text'),
              ismap: optionalOf('Boolean'),
            },
          ],
          re: [':img'],
          writes: false,
        },
      ],
    },
    instance: {
      public: {
        src: [{ re: [unionOf(['Text', null])], writes: false }],
        srcset: [{ re: [unionOf(['Text', null])], writes: false }],
        alt: [{ re: [unionOf(['Text', null])], writes: false }],
        width: [{ re: [unionOf(['Text', null])], writes: false }],
        height: [{ re: [unionOf(['Text', null])], writes: false }],
        sizes: [{ re: [unionOf(['Text', null])], writes: false }],
        loading: [{ re: [unionOf(['Text', null])], writes: false }],
        decoding: [{ re: [unionOf(['Text', null])], writes: false }],
        fetchpriority: [{ re: [unionOf(['Text', null])], writes: false }],
        crossorigin: [{ re: [unionOf(['Text', null])], writes: false }],
        referrerpolicy: [{ re: [unionOf(['Text', null])], writes: false }],
        usemap: [{ re: [unionOf(['Text', null])], writes: false }],
        ismap: [{ re: [unionOf(['Boolean', null])], writes: false }],
      },
    },
  },
  ':canvas': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [
            {
              ...ELEMENT_ARGS,
              children: optionalOf(genericOf('List', [['Anything']])),
              width: optionalOf(unionOf(['Integer', 'Text'])),
              height: optionalOf(unionOf(['Integer', 'Text'])),
            },
          ],
          re: [':canvas'],
          writes: false,
        },
      ],
    },
    instance: {
      public: {
        width: [{ re: [unionOf(['Text', null])], writes: false }],
        height: [{ re: [unionOf(['Text', null])], writes: false }],
      },
    },
  },
  ':iframe': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [
            {
              ...ELEMENT_ARGS,
              children: optionalOf(genericOf('List', [['Anything']])),
              src: optionalOf('Text'),
              srcdoc: optionalOf('Text'),
              name: optionalOf('Text'),
              sandbox: optionalOf('Text'),
              allow: optionalOf('Text'),
              allowfullscreen: optionalOf('Boolean'),
              loading: optionalOf('Text'),
              referrerpolicy: optionalOf('Text'),
              width: optionalOf(unionOf(['Integer', 'Text'])),
              height: optionalOf(unionOf(['Integer', 'Text'])),
            },
          ],
          re: [':iframe'],
          writes: false,
        },
      ],
    },
    instance: {
      public: {
        src: [{ re: [unionOf(['Text', null])], writes: false }],
        srcdoc: [{ re: [unionOf(['Text', null])], writes: false }],
        name: [{ re: [unionOf(['Text', null])], writes: false }],
        sandbox: [{ re: [unionOf(['Text', null])], writes: false }],
        allow: [{ re: [unionOf(['Text', null])], writes: false }],
        allowfullscreen: [{ re: [unionOf(['Boolean', null])], writes: false }],
        loading: [{ re: [unionOf(['Text', null])], writes: false }],
        referrerpolicy: [{ re: [unionOf(['Text', null])], writes: false }],
        width: [{ re: [unionOf(['Text', null])], writes: false }],
        height: [{ re: [unionOf(['Text', null])], writes: false }],
      },
    },
  },
  ':figure': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':figure'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':figcaption': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':figcaption'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':details': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [
            {
              ...ELEMENT_ARGS,
              children: optionalOf(genericOf('List', [['Anything']])),
              open: optionalOf('Boolean'),
              name: optionalOf('Text'),
            },
          ],
          re: [':details'],
          writes: false,
        },
      ],
    },
    instance: {
      public: {
        open: [{ re: [unionOf(['Boolean', null])], writes: false }],
        name: [{ re: [unionOf(['Text', null])], writes: false }],
      },
    },
  },
  ':summary': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [{ ...ELEMENT_ARGS, children: optionalOf(genericOf('List', [['Anything']])) }],
          re: [':summary'],
          writes: false,
        },
      ],
    },
    instance: {},
  },
  ':dialog': {
    extends: [':ParentElement'],
    public: {
      $new: [
        {
          args: [
            {
              ...ELEMENT_ARGS,
              children: optionalOf(genericOf('List', [['Anything']])),
              open: optionalOf('Boolean'),
            },
          ],
          re: [':dialog'],
          writes: false,
        },
      ],
    },
    instance: { public: { open: [{ re: [unionOf(['Boolean', null])], writes: false }] } },
  },
});
