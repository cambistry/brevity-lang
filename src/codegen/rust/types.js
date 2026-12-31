import { localNames } from '../local_names.js';
// types.js — Pure helpers and type utilities for Rust codegen
import { inferLiteralType } from '../literal_type.js';
import { INT_TYPE, intFromValue, intToValue, isIntValue } from './int_repr.js';
import { DEC_TYPE, decFromValue, decToValue, isDecValue } from './dec_repr.js';
import { findBinding, rustNameTy, isTupleTy, holdsTuple, bindTy } from '../../shape_holds.js';
import { wireTypes } from '../ty_tags.js';
import { wireLabel } from '../wire_labels.js';
import { isFn, members, isList, listElement } from '../../type_enc.js';
import { typeTag, typeText, classNameOf } from '../enc_names.js';
import { declaredBind } from '../../ast.js';
import { levelOf, outsideOrBase, isRemoteNew, layer } from './call_to.js';

// The Rust generator reads encoded types (src/type_enc.js): `typeDecls` keys a declared type by
// its address. A scalar's encoding is its name, so `rustType('Integer')` reads one.
const TYPE_MEMBER_OF_FN = `fn type_member_of(actual: &str, expected: &str) -> bool {
    if actual == expected { return true; }
    // Anything holds any value but null; Anything? is its union with null.
    if expected == "Anything" { return actual != "null"; }
    // \`*\` expects an actor, any actor: one no \`new\` built (\`*\`), or one tagged
    // with its maker's address (\`:C\`, \`./svc:C\`), which isn't a type's.
    if expected == "*" { return bv_type_name(actual).is_none() && (actual == "*" || actual.contains(':') || actual.contains('.')); }
    // A type value's tag is its address (or the alias spelling of its
    // authority); the parameter spells the type as the source does (Point,
    // Svc::Point). Both come to the type's key.
    let an = bv_type_name(actual);
    if let Some(a) = an {
        if bv_source_key(expected) == Some(a) { return true; }
    }
    if expected.contains('|') {
        return expected.split('|').any(|m| type_member_of(actual, m.trim()));
    }
    false
}`;

// A tag against a param's type. Anything takes any tag but null's, a List's included; Anything?
// is its union with null.
const TAG_MATCHES_FN = `fn tag_matches(tag: &Value, expected: &str) -> bool {
    if expected == "Anything" { return !tag.is_null() && tag.as_str() != Some("null"); }
    // A union spelled out (\`Anything | null\`): any of its members, each as a param's type.
    if expected.contains('|') && !expected.starts_with('[') && !tag.is_string() { return expected.split('|').any(|m| tag_matches(tag, m.trim())); }
    // A \`&Text\` param takes live text's parts: a List, each a Text or a hole.
    if expected == "&Text" && bv_is_list_tag(tag) && bv_list_el(tag).is_none() { return bv_list_tags(tag).iter().all(|x| x == "Text" || x == "&Text"); }
    // A function is tagged with its signature (["%f", sig]): the same one, or any for Function.
    if tag.get(0).and_then(|h| h.as_str()) == Some("%f") {
        return expected == "Function" || bv_from_str(expected).map(|e| &e == tag).unwrap_or(false);
    }
    // A tagged form or a shape, as its JSON text (notes/wire-tagged-forms-2026-11-24.md).
    if expected.starts_with('[') {
        return bv_from_str(expected).map(|e| tag_fits(tag, &e)).unwrap_or(false);
    }
    tag.as_str().map(|a| type_member_of(a, expected)).unwrap_or(false)
}

fn bv_is_tagged(t: &Value) -> bool { t.get(0).and_then(|h| h.as_str()).map(|h| h.starts_with('%')).unwrap_or(false) }

// A tag against an expected tag: a union, any of its members (an actual one, each of its own); a
// generic, by its name and parameters; a shape, by its entries.
fn tag_fits(tag: &Value, expected: &Value) -> bool {
    if let Some(ts) = tag.as_array() {
        if ts.first().and_then(|h| h.as_str()) == Some("%or") { return ts[1..].iter().all(|a| tag_fits(a, expected)); }
    }
    match expected {
        Value::String(e) => tag_matches(tag, e),
        Value::Array(es) => match es.get(0).and_then(|h| h.as_str()) {
            Some("%or") => es[1..].iter().any(|m| tag_fits(tag, m)),
            Some("%t") => match tag.as_array() {
                // A Map's tag, its entries' by position: each key and value fits the Map type's.
                Some(ts) if bv_is_map_tag(tag) && bv_is_map_tag(expected) && bv_map_one(expected) => {
                    let (ek, ev) = (&es[2][0], &es[2][1]);
                    let entries: Vec<Value> = if ts.len() < 3 { Vec::new() } else if bv_map_one(tag) { vec![ts[2].clone()] } else { ts[2].as_array().cloned().unwrap_or_default() };
                    entries.iter().all(|p| tag_fits(&p[0], ek) && tag_fits(&p[1], ev))
                }
                // A List's tag, its elements' by position: each fits the List type's element type.
                Some(_) if bv_is_list_tag(tag) && bv_list_el(tag).is_none() && bv_is_list_tag(expected) => match bv_list_el(expected) {
                    Some(el) => bv_list_tags(tag).iter().all(|a| tag_fits(a, el)),
                    None => false,
                },
                Some(ts) if bv_is_tagged(tag) => ts.len() == 3 && es.len() == 3 && ts[0] == "%t" && tag_fits(&ts[1], &es[1]) && entries_fit(&ts[2], &es[2]),
                _ => false,
            },
            Some(h) if h.starts_with('%') => tag == expected,
            _ => entries_fit(tag, expected),
        },
        _ => tag == expected,
    }
}

// Entry lists, entry by entry: positional ones in order, named ones by name.
fn entries_fit(actual: &Value, expected: &Value) -> bool {
    match (actual.as_array(), expected.as_array()) {
        (Some(a), Some(e)) if a.len() == e.len() => a.iter().zip(e).all(|(x, y)| match (x, y) {
            (Value::Object(xm), Value::Object(ym)) => xm.len() == ym.len() && ym.iter().all(|(k, v)| xm.get(k).map(|xv| tag_fits(xv, v)).unwrap_or(false)),
            _ => tag_fits(x, y),
        }),
        _ => false,
    }
}`;

const MATCH_TYPES_FN = `fn match_types(message: &Value, pairs: &[(&str, &str)]) -> bool {
    // Its arg's tags (bv_arg_ty): a named map, alone or last.
    let types_obj = match bv_arg_ty(message) {
        Some(v) => v,
        None => return pairs.is_empty(),
    };
    for &(name, type_name) in pairs {
        match types_obj.get(name) {
            Some(v) if tag_matches(v, type_name) => {}
            _ => return false,
        }
    }
    true
}`;

const MATCH_TYPES_POSITIONAL_FN = `fn match_types_positional(message: &Value, pos_types: &[&str], named_types: &[(&str, &str)]) -> bool {
    match_types_positional_min(message, pos_types, named_types, pos_types.len())
}

fn match_types_positional_min(message: &Value, pos_types: &[&str], named_types: &[(&str, &str)], min_pos: usize) -> bool {
    match_types_positional_in(message, pos_types, named_types, min_pos, false)
}

// A handler with a rest param: the params before it by their tags, and whatever comes after them,
// named args among it, the rest's.
#[allow(dead_code)]
fn match_types_positional_rest(message: &Value, pos_types: &[&str], named_types: &[(&str, &str)]) -> bool {
    match_types_positional_in(message, pos_types, named_types, pos_types.len(), true)
}

fn match_types_positional_in(message: &Value, pos_types: &[&str], named_types: &[(&str, &str)], min_pos: usize, rest: bool) -> bool {
    // Its arg's tags (bv_arg_ty): a lone tag is its one value's.
    let t0 = match bv_arg_ty(message) {
        Some(v) => v,
        None => return pos_types.is_empty() && named_types.is_empty(),
    };
    // An all-named call's tags are the named map alone: no positionals.
    let named_only: Vec<Value>;
    let types_arr = match t0.as_array() {
        Some(a) => a,
        None if t0.is_object() => { named_only = vec![t0.clone()]; &named_only }
        None => return false,
    };
    let has_named_map = (rest || !named_types.is_empty()) && types_arr.last().map(|v| v.is_object()).unwrap_or(false);
    let named_offset = if has_named_map { 1 } else { 0 };
    let actual_pos_count = types_arr.len().saturating_sub(named_offset);
    if actual_pos_count < min_pos || (!rest && actual_pos_count > pos_types.len()) {
        return false;
    }
    for (i, &t) in pos_types.iter().take(actual_pos_count).enumerate() {
        match types_arr.get(i) {
            Some(v) if tag_matches(v, t) => {}
            _ => return false,
        }
    }
    if has_named_map {
        if let Some(obj) = types_arr.last().unwrap().as_object() {
            for &(name, type_name) in named_types {
                match obj.get(name) {
                    Some(v) if tag_matches(v, type_name) => {}
                    None => {}
                    _ => return false,
                }
            }
        }
    }
    true
}`;

const RUST_OBJECT_PREAMBLE = `#[allow(dead_code)]
// A Tuple: equal to another by its positional values in order and its named ones by key (they're
// held sorted), as Lists and terms are by their values.
#[derive(Clone, PartialEq)]
struct BvObject {
    positional: Vec<Value>,
    named: BvNamed,
}

// A Tuple's named fields: pairs sorted by name, the names unique (notes/object-model-2026-12-02.md).
// A name written in the source is borrowed, not copied.
type BvName = std::borrow::Cow<'static, str>;
#[allow(dead_code)]
#[derive(Clone, Default, PartialEq)]
struct BvNamed(Vec<(BvName, Value)>);
#[allow(dead_code)]
impl BvNamed {
    fn new() -> Self { BvNamed(Vec::new()) }
    fn find(&self, k: &str) -> Result<usize, usize> { self.0.binary_search_by(|(n, _)| n.as_ref().cmp(k)) }
    fn get(&self, k: &str) -> Option<&Value> { self.find(k).ok().map(|i| &self.0[i].1) }
    fn contains_key(&self, k: &str) -> bool { self.find(k).is_ok() }
    fn insert(&mut self, k: impl Into<BvName>, v: Value) {
        let k = k.into();
        match self.find(&k) { Ok(i) => self.0[i].1 = v, Err(i) => self.0.insert(i, (k, v)) }
    }
    fn len(&self) -> usize { self.0.len() }
    fn is_empty(&self) -> bool { self.0.is_empty() }
    fn iter(&self) -> impl Iterator<Item = (&str, &Value)> { self.0.iter().map(|(k, v)| (k.as_ref(), v)) }
    // The wire's form: a JSON object.
    fn to_map(&self) -> Map<String, Value> { self.0.iter().map(|(k, v)| (k.to_string(), v.clone())).collect() }
    // A JSON object's fields; anything else has none.
    fn of(v: Option<&Value>) -> Self { v.and_then(|v| v.as_object()).map(|m| m.iter().map(|(k, v)| (k.clone(), v.clone())).collect()).unwrap_or_default() }
}
impl FromIterator<(String, Value)> for BvNamed {
    fn from_iter<I: IntoIterator<Item = (String, Value)>>(it: I) -> Self {
        let mut out = BvNamed::new();
        for (k, v) in it { out.insert(k, v); }
        out
    }
}
impl IntoIterator for BvNamed {
    type Item = (BvName, Value);
    type IntoIter = std::vec::IntoIter<(BvName, Value)>;
    fn into_iter(self) -> Self::IntoIter { self.0.into_iter() }
}

// A Tuple held as one, or as the Value it came as.
#[allow(dead_code)]
// A reply's one value, from its values as they come (a call whose reply is known to be one).
trait BvReply { fn reply_one(&self) -> Value; }
impl BvReply for Value { fn reply_one(&self) -> Value { self.as_array().and_then(|a| a.first()).cloned().unwrap_or(Value::Null) } }

// Text as a String, from a string as Rust holds it or a Value holding one.
// A Blob: its bytes (notes/rust-typed-slots-hold-natives-2026-12-16.md), never a String; their
// base64 only on the wire (notes/blob-wire-form-2026-12-15.md).
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Default)]
struct BvBlob(Vec<u8>);
impl std::ops::Deref for BvBlob { type Target = [u8]; fn deref(&self) -> &[u8] { &self.0 } }
impl IntoValue for BvBlob { fn into_value(self) -> Value { Value::Blob(self.0) } }
impl IntoValue for &BvBlob { fn into_value(self) -> Value { Value::Blob(self.0.clone()) } }
// A Blob function's operand as its bytes: a Blob's own, a Text's UTF-8.
trait BvBytes { fn bv_bytes(&self) -> BvBlob; }
impl BvBytes for BvBlob { fn bv_bytes(&self) -> BvBlob { self.clone() } }
impl BvBytes for String { fn bv_bytes(&self) -> BvBlob { BvBlob(self.as_bytes().to_vec()) } }
impl BvBytes for &str { fn bv_bytes(&self) -> BvBlob { BvBlob(self.as_bytes().to_vec()) } }
impl BvBytes for Value {
    fn bv_bytes(&self) -> BvBlob {
        match self { Value::Blob(b) => BvBlob(b.clone()), v => BvBlob(v.as_str().unwrap_or("").as_bytes().to_vec()) }
    }
}
trait BvText { fn bv_text(&self) -> String; }
impl BvText for String { fn bv_text(&self) -> String { self.clone() } }
impl BvText for &str { fn bv_text(&self) -> String { self.to_string() } }
impl BvText for Value { fn bv_text(&self) -> String { self.as_str().unwrap_or("").to_string() } }

trait BvObjectLike {
    fn bv_object(&self) -> BvObject;
    // Its tags: each value's own, as it was made.
    #[allow(dead_code)]
    fn bv_ty(&self) -> Value { self.bv_object().ty() }
}
impl BvObjectLike for BvObject { fn bv_object(&self) -> BvObject { self.clone() } }
impl BvObjectLike for Value {
    fn bv_object(&self) -> BvObject { BvObject::pack(self) }
}

#[allow(dead_code)]
impl BvObject {
    fn empty() -> Self {
        BvObject { positional: vec![], named: BvNamed::new() }
    }
    // A reply of null held whole: null alone, no tuple.
    fn bv_is_null(&self) -> bool { self.named.is_empty() && self.positional.len() == 1 && self.positional[0].is_null() }
    // Tuples as one: their positionals in order, their named fields together. A name two of
    // them give: the last wins.
    #[allow(dead_code)]
    fn merge(parts: &[BvObject]) -> Self {
        let mut out = BvObject::empty();
        for s in parts.iter().cloned() {
            out.positional.extend(s.positional);
            for (k, v) in s.named { out.named.insert(k, v); }
        }
        out
    }
    // A tuple without its first \`skip\` positionals and the fields \`names\` names: a named
    // rest (\`:k, ...rest = a\`).
    #[allow(dead_code)]
    fn rest(s: BvObject, skip: usize, names: &[&str]) -> Self {
        let mut out = BvObject::empty();
        out.positional = s.positional.into_iter().skip(skip).collect();
        for (k, x) in s.named { if !names.contains(&k.as_ref()) { out.named.insert(k, x); } }
        out
    }
    // An arg list split by its tags (notes/object-model-2026-12-02.md): the last value is the
    // named part exactly when the tags end in named ones; an all-named call's tags may be that
    // map alone. With no tags, by the function's shape: with no named param, every value is
    // positional.
    #[allow(dead_code)]
    fn args(payload: &Value, ty: Option<&Value>, named: bool) -> Self {
        let arr = match payload.as_array() { Some(a) => a, None => return BvObject::pack(payload) };
        // One Tuple, held as one (bv_op_arg): the one value, whatever its shape's tags.
        if arr.len() == 1 && arr[0].is_tuple() { return BvObject { positional: arr.clone(), named: BvNamed::new() }; }
        match ty {
            Some(Value::Object(_)) => BvObject { positional: vec![], named: BvNamed::of(arr.first()) },
            Some(Value::Array(ts)) => {
                let ends_named = ts.last().map(|t| t.is_object()).unwrap_or(false);
                if ends_named && arr.len() == ts.len() {
                    BvObject { positional: arr[..arr.len() - 1].to_vec(), named: BvNamed::of(arr.last()) }
                } else {
                    BvObject { positional: arr.clone(), named: BvNamed::new() }
                }
            }
            _ => BvObject::shaped(payload, named),
        }
    }
    // A reply split by its tags (an own call's: \`last_self_ty\`); with none, its values positional.
    #[allow(dead_code)]
    fn tagged(payload: &Value, ty: Option<Value>) -> Self {
        match ty { Some(t) => BvObject::args(payload, Some(&t), false), None => BvObject::pack(payload) }
    }
    // Values of a known shape: the last is the named ones exactly when \`named\`, and it's a map
    // that isn't a term's value (\`__type\`), as bv_call_in tags them.
    #[allow(dead_code)]
    fn shaped(payload: &Value, named: bool) -> Self {
        match payload.as_array() {
            Some(arr) if named && !arr.is_empty() && arr[arr.len() - 1].as_object().is_some_and(|o| !o.contains_key("__type")) =>
                BvObject { positional: arr[..arr.len() - 1].to_vec(), named: BvNamed::of(arr.last()) },
            _ => BvObject::pack(payload),
        }
    }
    fn pack(payload: &Value) -> Self {
        if payload.is_null() {
            return BvObject::empty();
        }
        // A Tuple held as a Value, its layout beside it (bv_tuple_value): split by it.
        if let Value::Tuple(e, t) = payload {
            return BvObject::args(e, Some(t), false);
        }
        if let Some(arr) = payload.as_array() {
            if arr.is_empty() {
                return BvObject::empty();
            }
            // Untagged values are positional: nothing is read from them (notes/object-model-2026-12-02.md).
            return BvObject { positional: arr.clone(), named: BvNamed::new() };
        }
        if let Some(obj) = payload.as_object() {
            return BvObject { positional: vec![], named: BvNamed::of(Some(payload)) };
        }
        // Untagged by design: a self-return (\`#<:>\`), its one value.
        if matches!(payload, Value::Actor(h, _) if h == "#<:>") {
            return BvObject { positional: vec![payload.clone()], named: BvNamed::new() };
        }
        BvObject::empty()
    }
    // Its tags, as a list: each positional value's, then its named ones' (when it has any),
    // so its values are split by them, never by looking (BvObject::args).
    #[allow(dead_code)]
    fn ty(&self) -> Value {
        let mut tags: Vec<Value> = self.positional.iter().map(|v| bv_ty_of(v, &[])).collect();
        if !self.named.is_empty() { tags.push(Value::Object(self.named.iter().map(|(k, v)| (k.to_string(), bv_ty_of(v, &[]))).collect())); }
        Value::Array(tags)
    }
    fn splat(&self) -> Value {
        let has_pos = !self.positional.is_empty();
        let has_named = !self.named.is_empty();
        if has_pos && has_named {
            let mut arr = self.positional.clone();
            arr.push(Value::Object(self.named.to_map()));
            Value::Array(arr)
        } else if has_pos {
            Value::Array(self.positional.clone())
        } else if has_named {
            Value::Object(self.named.to_map())
        } else {
            // An empty Tuple's wire form is \`[]\`; \`{}\` and \`[{}]\` are read as the same.
            Value::Array(vec![])
        }
    }
    // A function value may be a writer that returned self, which has no value.
    fn one_or_null(&self) -> Value {
        if self.positional.is_empty() && self.named.is_empty() { Value::Null } else { self.one() }
    }
    fn one_or_null_as(&self, name: &str) -> Value {
        if self.positional.is_empty() && self.named.is_empty() { Value::Null } else { self.one_as(name) }
    }
    // A one-value bind is a destructure of one value: short of it, or past it, it fails naming the
    // bind as written.
    fn one_as(&self, name: &str) -> Value {
        if self.positional.len() != 1 {
            panic!("{}", format!("bv_as:'{}': the destructure got {} values for 1", bv_bound_name(name), self.positional.len()));
        }
        self.positional[0].clone()
    }
    fn one(&self) -> Value {
        if self.positional.len() != 1 {
            panic!("requires exactly 1 positional return value, got {}", self.positional.len());
        }
        self.positional[0].clone()
    }
    fn splat_ty(ty_first: &Value) -> Value {
        if let Some(arr) = ty_first.as_array() {
            if arr.is_empty() {
                return Value::Array(vec![]);
            }
            let last = &arr[arr.len() - 1];
            if last.is_object() {
                if arr.len() == 1 {
                    return last.clone();
                }
            }
            return Value::Array(arr.clone());
        }
        if let Some(_obj) = ty_first.as_object() {
            return ty_first.clone();
        }
        Value::Null
    }
}

// A Tuple passed as an argument or nested in a reply travels in its wire form.
impl IntoValue for BvObject {
    fn into_value(self) -> Value { self.splat() }
}
impl IntoValue for &BvObject {
    fn into_value(self) -> Value { self.splat() }
}

// Whether an arg value with no tag on the message can be a param of type \`t\`. A
// scalar member is judged by the value's kind; a declared type by the type a
// typed value carries (\`__type\`). Any other type is not judged here. An absent
// (optional) arg fits.
#[allow(dead_code)]
fn bv_value_fits(v: Option<&Value>, t: &str) -> bool {
    let v = match v { Some(v) => v, None => return true };
    t.split('|').any(|m| match m.trim() {
        "Integer" => matches!(v, Value::Int(_)),
        "Text" => v.is_string(),
        "Boolean" => v.is_boolean(),
        "Float" | "Decimal" => v.is_number(),
        "null" => v.is_null(),
        "List" => v.is_array() || v.is_null(),
        other => match bv_source_key(other) {
            None => true,
            Some(want) => v.get("__type").and_then(|t| t.as_str()).is_some_and(|t| t == want || bv_type_name(t) == Some(want)),
        },
    })
}

// An overload clause's guard for an in-process call: every arg value fits its param.
#[allow(dead_code)]
fn bv_values_fit(s: &BvObject, pos_types: &[&str], named_types: &[(&str, &str)]) -> bool {
    pos_types.iter().enumerate().all(|(i, t)| bv_value_fits(s.positional.get(i), t))
        && named_types.iter().all(|(k, t)| bv_value_fits(s.named.get(*k), t))
}`;

// Wire addresses as tokens (src/codegen/wire_tokens.js; see
// notes/wire-colon-separator-2026-11-14.md). Colon-separated, a token quoted
// with '…' only when it must be ('' is one '); a leading `:` is self, making the
// address relative to its sender. In a token list, self is None.
//
// bv_op_key: the arm key of a received op. An intrinsic (`$set`) names its
// target by the last token of `to`, and the key is the pair: "$set val". The
// token is the wire name (`val`, `~val`, `#val`). Any other op is its own key.
const RUST_WIRE_HELPERS = `// Text is plain in a program. On the wire a literal #< is \\#< and a literal \\ is \\\\
// (notes/wire-text-and-addresses-2026-11-27.md): a value tagged Text is escaped going
// out and unescaped coming in, walked alongside its tag.
#[allow(dead_code)]
fn bv_text_esc(s: &str) -> String { s.replace('\\\\', "\\\\\\\\").replace("#<", "\\\\#<") }
#[allow(dead_code)]
fn bv_text_unesc(s: &str) -> String {
    let mut out = String::new();
    let mut rest = s;
    while !rest.is_empty() {
        if let Some(r) = rest.strip_prefix("\\\\\\\\") { out.push('\\\\'); rest = r; }
        else if let Some(r) = rest.strip_prefix("\\\\#<") { out.push_str("#<"); rest = r; }
        else { let c = rest.chars().next().unwrap(); out.push(c); rest = &rest[c.len_utf8()..]; }
    }
    // Text off the wire is NFC, as all Text in a program is (notes/text-normalization-2026-12-02.md).
    out.nfc().collect()
}
// Whether a tag says Text (a union holding Text included); a String leaf by it escaped for the
// wire, or unescaped off it.
#[allow(dead_code)]
fn bv_is_text_tag(t: &Value) -> bool {
    t == "Text" || t.as_array().is_some_and(|ts| ts.first().is_some_and(|h| h == "%or") && ts.iter().any(|m| m == "Text"))
}
#[allow(dead_code)]
fn bv_esc_leaf(s: &str, t: &Value) -> Option<Value> { if bv_is_text_tag(t) { Some(Value::String(bv_text_esc(s))) } else { None } }
#[allow(dead_code)]
fn bv_unesc_leaf(s: &str, t: &Value) -> Option<Value> { if bv_is_text_tag(t) { Some(Value::String(bv_text_unesc(s))) } else { None } }
// An actor's tag: \`*\`, or its maker's address (\`./svc:C\`), which names no type. One spelled under
// its sender (\`:C\`, \`:Note\`) names the sender's class or type: read where the sender is known
// (bv_tags_at).
#[allow(dead_code)]
fn bv_actor_tag(n: &str) -> bool { bv_type_name(n).is_none() && (n == "*" || (!n.starts_with(':') && (n.contains(':') || n.contains('.')))) }
// A value coming in (notes/typed-tree-values-held-2026-12-15.md): a Text read off the wire; a Blob,
// an actor's address and a function value held as what they are.
#[allow(dead_code)]
fn bv_in_leaf(s: &str, t: &Value) -> Option<Value> {
    if bv_is_text_tag(t) { return Some(Value::String(bv_text_unesc(s))); }
    match t {
        Value::String(n) if n == "Blob" => Some(Value::Blob(bv_base64_decode(s))),
        Value::String(n) if bv_actor_tag(n) => Some(Value::Actor(s.to_string(), Box::new(t.clone()))),
        Value::Array(ts) if ts.first().is_some_and(|h| h == "%f") => Some(Value::Fn(s.to_string(), Box::new(t.clone()))),
        _ => None,
    }
}
// A Blob's wire form: standard padded base64 (RFC 4648 §4), strictly, the unused bits of its last
// digit zero.
#[allow(dead_code)]
fn bv_b64_ok(s: &str) -> bool {
    let b = s.as_bytes();
    let pad = b.iter().rev().take_while(|&&c| c == b'=').count();
    let body = &b[..b.len() - pad];
    if b.len() % 4 != 0 || pad > 2 || !body.iter().all(|&c| c.is_ascii_alphanumeric() || c == b'+' || c == b'/') { return false; }
    match (pad, body.last()) {
        (1, Some(c)) => b"AEIMQUYcgkosw048".contains(c),
        (2, Some(c)) => b"AQgw".contains(c),
        _ => true,
    }
}
// Whether a message off the wire holds, under a Blob tag, a string that isn't base64: it is
// malformed.
#[allow(dead_code)]
fn bv_bad_blob(m: &Value) -> bool {
    let bad = std::cell::Cell::new(false);
    bv_msg_map(m.clone(), &|s, t| { if matches!(t, Value::String(n) if n == "Blob") && !bv_b64_ok(s) { bad.set(true); } None });
    bad.get()
}
#[allow(dead_code)]
fn bv_tag_map(v: &Value, tag: &Value, f: &dyn Fn(&str, &Value) -> Option<Value>) -> Value {
    if let Value::String(s) = v { if let Some(x) = f(s, tag) { return x; } }
    match (v, tag) {
        (Value::Null, _) => Value::Null,
        // A Map: each key and value by its entry's tag, held or in its wire form.
        (_, _) if bv_is_map_tag(tag) => {
            let Some(ps) = bv_map_pairs(tag, v) else { return v.clone() };
            let tags = bv_map_tags(tag, ps.len());
            if tags.len() != ps.len() { return v.clone(); }
            let mut out: Vec<Value> = ps.iter().zip(&tags).map(|(p, pt)| Value::Array(vec![bv_tag_map(&p[0], &pt[0], f), bv_tag_map(&p[1], &pt[1], f)])).collect();
            match v {
                Value::Map(_) => bv_map_new(out.into_iter().map(|p| (p[0].clone(), p[1].clone())).collect()),
                Value::Array(a) if a.len() == out.len() && a.iter().all(|p| p.is_array()) => Value::Array(out),
                _ => out.remove(0),
            }
        }
        // A List's tag: its elements' by position (a List of one is that element, or one item as
        // the program holds it), or a List type's, each element an el.
        (_, _) if bv_is_list_tag(tag) => match bv_list_el(tag) {
            Some(el) => match v { Value::Array(a) => Value::Array(a.iter().map(|x| bv_tag_map(x, el, f)).collect()), _ => v.clone() },
            None => {
                let ts = bv_list_tags(tag);
                match (v, ts.len()) {
                    (_, 0) => v.clone(),
                    (Value::Array(a), 1) if a.len() == 1 => Value::Array(vec![bv_tag_map(&a[0], &ts[0], f)]),
                    (_, 1) => bv_tag_map(v, &ts[0], f),
                    (Value::Array(a), n) if a.len() == n => Value::Array(a.iter().zip(&ts).map(|(x, t)| bv_tag_map(x, t, f)).collect()),
                    _ => v.clone(),
                }
            }
        },
        // An optional value: a value there is the value.
        (_, Value::Array(ts)) if ts.len() == 2 && ts[0] == "%opt" => bv_tag_map(v, &ts[1], f),
        (_, Value::Array(ts)) if ts.first().and_then(|h| h.as_str()).map(|h| h.starts_with('%')).unwrap_or(false) => v.clone(),
        // A typed value in its wire form, its positionals and named object: each field by its type.
        // One of a type of one positional field, with no named part, is that field's value, and one
        // of named values alone their object.
        (_, Value::String(t)) if v.get("__type").is_none() => {
            let Some(key) = bv_type_name(t) else { return v.clone() };
            let (Some(fs), Some(Value::Array(tys))) = (bv_type_fields(key), bv_type_tys(key)) else { return v.clone() };
            let pos = bv_pos(fs);
            if v.is_object() {
                if fs.len() == pos { return v.clone(); }
                let tm: Map<String, Value> = fs.iter().zip(tys.iter()).skip(pos).map(|(k, t)| (k.to_string(), t.clone())).collect();
                return bv_tag_map(v, &Value::Object(tm), f);
            }
            if pos == 1 && !bv_type_tuple(v, fs.len(), bv_list_field(key)) { return tys.first().map_or_else(|| v.clone(), |t| bv_tag_map(v, t, f)); }
            let Value::Array(a) = v else { return v.clone() };
            let (vals, named) = bv_wire_split(a, pos, fs.len());
            let mut out: Vec<Value> = vals.iter().enumerate().map(|(i, x)| match tys.get(i) { Some(t) => bv_tag_map(x, t, f), None => x.clone() }).collect();
            if let Some(m) = named {
                let tm: Map<String, Value> = fs.iter().zip(tys.iter()).skip(pos).map(|(k, t)| (k.to_string(), t.clone())).collect();
                out.push(bv_tag_map(&Value::Object(m.clone()), &Value::Object(tm), f));
            }
            Value::Array(out)
        }
        (Value::Array(a), Value::Array(ts)) => Value::Array(a.iter().enumerate().map(|(i, x)| match ts.get(i) { Some(t) => bv_tag_map(x, t, f), None => x.clone() }).collect()),
        (Value::Object(m), Value::Object(tm)) => Value::Object(m.iter().map(|(k, x)| (k.clone(), match tm.get(k) { Some(t) => bv_tag_map(x, t, f), None => x.clone() })).collect()),
        _ => v.clone(),
    }
}
// An op's arg tuple is always a list, so each \`op\` element's JSON type says what it is; a call of
// no args is its bare name. A \`ty\` reduces \`[T]\` to \`T\` at every level, an op's included: one
// arg's tag is that value's alone. A reply collapses: one value is that value, named values only
// their object (notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md). Inside a program as on
// the wire. A tag says what an array is, so a List of one is never taken for a tuple.
//
// A value's own tag, never a tuple's: a type, or a % form. A plain list of tags is a tuple's.
#[allow(dead_code)]
fn bv_lone_tag(t: &Value) -> bool {
    match t {
        Value::String(_) | Value::Null => true,
        Value::Array(a) => a.first().and_then(|x| x.as_str()).is_some_and(|s| s.starts_with('%')),
        _ => false,
    }
}
// A List's tag is ["%t", "List", T], T its elements' tags by position, a tuple: one element's tag
// alone, none for an empty List (notes/wire-list-tags-2026-12-10.md). A List's type, as the
// compiler writes a declared one, is ["%t", "List", [el]]: each element an el.
#[allow(dead_code)]
fn bv_is_list_tag(t: &Value) -> bool { t.as_array().is_some_and(|a| a.len() >= 2 && a[0] == "%t" && a[1] == "List") }
// A List type's element type; None for a List's tag.
#[allow(dead_code)]
fn bv_list_el(t: &Value) -> Option<&Value> {
    let a = t.as_array()?;
    if a.len() != 3 || bv_lone_tag(&a[2]) { return None; }
    a[2].as_array().filter(|e| e.len() == 1).and_then(|e| e.first())
}
// A List's tag's elements' tags.
#[allow(dead_code)]
fn bv_list_tags(t: &Value) -> Vec<Value> {
    match t.as_array().and_then(|a| a.get(2)) {
        None => Vec::new(),
        Some(x) if bv_lone_tag(x) => vec![x.clone()],
        Some(Value::Array(ts)) => ts.clone(),
        Some(x) => vec![x.clone()],
    }
}
// A List's tag from its elements' tags.
#[allow(dead_code)]
fn bv_list_tag(mut tags: Vec<Value>) -> Value {
    match tags.len() { 0 => json!(["%t", "List"]), 1 => json!(["%t", "List", tags.remove(0)]), _ => json!(["%t", "List", tags]) }
}
// A Map's tag (notes/map-and-collection-literals-2026-12-26.md): ["%t", "Map", E], E its entries'
// tags, a [kt, vt] pair each, in its entries' order; none for an empty Map. A Map of one entry is
// that entry, [k, v], its tag the entry's alone, as a List of one is its element. A Map's type, as
// the compiler writes a declared one, is the same form, ["%t", "Map", [K, V]]: each entry a (K, V).
#[allow(dead_code)]
fn bv_is_map_tag(t: &Value) -> bool { t.as_array().is_some_and(|a| a.len() >= 2 && a[0] == "%t" && a[1] == "Map") }
// Whether a Map's tag is one entry's, or its type: its key's tag a name or a tagged form.
#[allow(dead_code)]
fn bv_map_one(t: &Value) -> bool { t.get(2).and_then(|p| p.as_array()).is_some_and(|p| p.len() == 2 && bv_lone_tag(&p[0])) }
// A Map's [k, v] pairs: a held Map's entries, or in its wire form, by its tag, one entry alone (a
// key is never a list) or its pairs. None for a value of no Map's form.
#[allow(dead_code)]
fn bv_map_pairs(t: &Value, v: &Value) -> Option<Vec<Value>> {
    match v {
        Value::Map(m) => Some(m.iter().map(|(k, x)| Value::Array(vec![k.value(), x.clone()])).collect()),
        Value::Array(a) if bv_map_one(t) && a.len() == 2 && !a[0].is_array() => Some(vec![v.clone()]),
        Value::Array(a) if a.iter().all(|p| p.as_array().is_some_and(|p| p.len() == 2)) => Some(a.clone()),
        _ => None,
    }
}
// The tags of a Map's n entries, a [kt, vt] pair each, by its tag or its type.
#[allow(dead_code)]
fn bv_map_tags(t: &Value, n: usize) -> Vec<Value> {
    match t.get(2) {
        None => Vec::new(),
        Some(p) if bv_map_one(t) => vec![p.clone(); n],
        Some(Value::Array(ps)) => ps.clone(),
        Some(_) => Vec::new(),
    }
}
// A Map's tag from its entries' tags: one entry's alone.
#[allow(dead_code)]
fn bv_map_tag(mut tags: Vec<Value>) -> Value {
    match tags.len() { 0 => json!(["%t", "Map"]), 1 => json!(["%t", "Map", tags.remove(0)]), _ => json!(["%t", "Map", tags]) }
}
// A Map's entries as the program holds them, from its [k, v] pairs, a later key's over an earlier.
#[allow(dead_code)]
fn bv_map_new(pairs: Vec<(Value, Value)>) -> Value {
    let mut m = Map::new();
    for (k, x) in pairs { m.insert(BvKey::of(&k), x); }
    Value::Map(m)
}
// A value's own tag in a union slot: a function's address (\`#<:~f>\`), where Text isn't a member,
// is the union's one function; any other value by what it is.
#[allow(dead_code)]
fn bv_union_own(x: &Value, members: &[Value]) -> Value {
    let fns: Vec<&Value> = members[1..].iter().filter(|m| m.as_array().and_then(|a| a.first()).is_some_and(|h| h == "%f")).collect();
    let text = members[1..].iter().any(|m| m == "Text");
    match x {
        Value::String(s) if s.starts_with("#<") && fns.len() == 1 && !text => fns[0].clone(),
        _ => bv_ty_of(x, &[]),
    }
}
// A value and its tag as a message holds them, from the value as the program holds it and its
// slot's type: a List's tag its elements' by position, each its own (the List type's element
// type, or where that is \`Anything\` or a union, the element's own), and a List of one that
// element; a tuple's values and a named part's each so. Values in a message's form already (a
// List not matching its tag's count) are as they are.
#[allow(dead_code)]
fn bv_tagged(v: &Value, t: &Value) -> (Value, Value) {
    // A Map: its entries, sorted, each key and value tagged by its own; one entry its pair alone.
    if bv_is_map_tag(t) {
        let Some(ps) = bv_map_pairs(t, v) else { return (v.clone(), t.clone()) };
        let tags = bv_map_tags(t, ps.len());
        if tags.len() != ps.len() { return (v.clone(), t.clone()); }
        let own = |x: &Value, xt: &Value| match xt {
            Value::String(s) if s == "Anything" => bv_ty_of(x, &[]),
            Value::Array(e) if e.first().is_some_and(|h| h == "%or" || h == "%and" || h == "%opt") => bv_union_own(x, e),
            _ => xt.clone(),
        };
        let (mut vs, ts): (Vec<Value>, Vec<Value>) = ps.iter().zip(&tags).map(|(p, pt)| {
            let (k, kt) = bv_tagged(&p[0], &own(&p[0], &pt[0]));
            let (x, xt) = bv_tagged(&p[1], &own(&p[1], &pt[1]));
            (Value::Array(vec![k, x]), Value::Array(vec![kt, xt]))
        }).unzip();
        let v = if vs.len() == 1 { vs.remove(0) } else { Value::Array(vs) };
        return (v, bv_map_tag(ts));
    }
    if bv_is_list_tag(t) {
        let Value::Array(items) = v else { return (v.clone(), t.clone()) };
        let tags: Vec<Value> = match bv_list_el(t) {
            Some(el) => items.iter().map(|x| match el {
                Value::String(s) if s == "Anything" => bv_ty_of(x, &[]),
                Value::Array(e) if e.first().is_some_and(|h| h == "%or" || h == "%and" || h == "%opt") => bv_union_own(x, e),
                _ => el.clone(),
            }).collect(),
            None => {
                let ts = bv_list_tags(t);
                if ts.len() != items.len() { return (v.clone(), t.clone()); }
                ts
            }
        };
        let (mut vs, ts): (Vec<Value>, Vec<Value>) = items.iter().zip(&tags).map(|(x, xt)| bv_tagged(x, xt)).unzip();
        let v = if vs.len() == 1 { vs.remove(0) } else { Value::Array(vs) };
        return (v, bv_list_tag(ts));
    }
    match (v, t) {
        (Value::Array(vs), Value::Array(ts)) if !bv_lone_tag(t) && vs.len() == ts.len() => {
            let (vs, ts): (Vec<Value>, Vec<Value>) = vs.iter().zip(ts).map(|(x, xt)| bv_tagged(x, xt)).unzip();
            (Value::Array(vs), Value::Array(ts))
        }
        (Value::Object(vm), Value::Object(tm)) if !vm.contains_key("__type") => {
            let mut vs = vm.clone();
            let mut ts = Map::new();
            for (k, xt) in tm { if let Some(x) = vm.get(k) { let (x, xt) = bv_tagged(x, xt); vs.insert(k.clone(), x); ts.insert(k.clone(), xt); } }
            (Value::Object(vs), Value::Object(ts))
        }
        _ => (v.clone(), t.clone()),
    }
}
// A value as the program holds it, from a message's by its tag (bv_tagged): a List its items,
// a List of one its element in a list.
#[allow(dead_code)]
fn bv_untagged(v: &Value, t: &Value) -> Value {
    // A Map: its pairs, each key and value by its entry's tag, as its entries.
    if bv_is_map_tag(t) {
        if let Value::Map(_) = v { return v.clone(); }
        let Some(ps) = bv_map_pairs(t, v) else { return v.clone() };
        let tags = bv_map_tags(t, ps.len());
        if tags.len() != ps.len() { return v.clone(); }
        return bv_map_new(ps.iter().zip(&tags).map(|(p, pt)| (bv_untagged(&p[0], &pt[0]), bv_untagged(&p[1], &pt[1]))).collect());
    }
    if bv_is_list_tag(t) {
        if let Some(el) = bv_list_el(t) {
            return match v { Value::Array(a) => Value::Array(a.iter().map(|x| bv_untagged(x, el)).collect()), _ => json!([bv_untagged(v, el)]) };
        }
        let ts = bv_list_tags(t);
        return match (v, ts.len()) {
            (_, 0) => v.clone(),
            (_, 1) => json!([bv_untagged(v, &ts[0])]),
            (Value::Array(a), n) if a.len() == n => Value::Array(a.iter().zip(&ts).map(|(x, xt)| bv_untagged(x, xt)).collect()),
            _ => v.clone(),
        };
    }
    match (v, t) {
        (Value::Array(vs), Value::Array(ts)) if !bv_lone_tag(t) && vs.len() == ts.len() => Value::Array(vs.iter().zip(ts).map(|(x, xt)| bv_untagged(x, xt)).collect()),
        (Value::Object(vm), Value::Object(tm)) => Value::Object(vm.iter().map(|(k, x)| (k.clone(), match tm.get(k) { Some(xt) => bv_untagged(x, xt), None => x.clone() })).collect()),
        _ => v.clone(),
    }
}
// An op's arg's tags: its \`ty\`, a tuple of its arg elements' tags, so for an op of one arg (every
// op) its tags alone. A message with no op (a local call's) is one arg's.
#[allow(dead_code)]
fn bv_op_ty(m: &Value) -> Option<&Value> {
    let t = m.get("ty")?;
    match m.get("op") { Some(Value::Array(op)) if op.len() > 2 => t.get(0), _ => Some(t) }
}
// A reply that collapses, in brackets, which is malformed: one value, or named values only, in a
// list, or a tag of one slot in brackets. Refused wherever it's met.
#[allow(dead_code)]
fn bv_bracketed_one(v: &Value, tag: Option<&Value>) -> bool {
    tag.is_some_and(|t| t.as_array().is_some_and(|a| a.len() == 1))
        || (!tag.is_some_and(bv_lone_tag) && v.as_array().is_some_and(|a| a.len() == 1 && (!a[0].is_object() || a[0].get("__type").is_some() || a[0].is_tuple())))
        || tag.is_some_and(bv_inner_unreduced)
}
// Whether a tag holds an unreduced \`[T]\` below its top (notes/wire-op-args-bracketed-re-collapsed-
// 2026-12-11.md: \`[T]\` reduces to \`T\` at every level): a List's element, a union's member, a
// tuple's entry or a named slot's, a list of one type. A Tuple held as one value is tagged by its
// entries, a named one's one entry (\`[{ head, tail }]\`): that list isn't a type's. A function's
// tag lists its params, of any number: its \`%f\` form isn't read.
#[allow(dead_code)]
fn bv_inner_unreduced(t: &Value) -> bool {
    match t {
        Value::Array(a) if a.first().and_then(|x| x.as_str()) == Some("%f") => false,
        Value::Array(a) => (if bv_lone_tag(t) { &a[1..] } else { &a[..] }).iter().any(bv_unreduced),
        Value::Object(o) => o.values().any(bv_unreduced),
        _ => false,
    }
}
#[allow(dead_code)]
fn bv_unreduced(t: &Value) -> bool {
    t.as_array().is_some_and(|a| a.len() == 1 && !bv_lone_tag(t) && bv_lone_tag(&a[0])) || bv_inner_unreduced(t)
}
// Whether an arg tuple's tag (one entry of an op's \`ty\`) is malformed for it: one value's in
// brackets, or a list's not one tag per value. A Tuple held as one (bv_op_arg) keeps its shape in
// its list.
#[allow(dead_code)]
fn bv_bad_arg_ty(a: &[Value], t: &Value) -> bool {
    if a.len() == 1 { return t.is_array() && !bv_lone_tag(t) && !(a[0].is_tuple() && t.as_array().is_some_and(|x| x.len() == 1)); }
    !t.is_array() || bv_lone_tag(t) || t.as_array().is_some_and(|x| x.len() != a.len())
}
// Whether a request's op is malformed: an arg tuple not a list, or an empty one (a call of none is
// its name), or its tag malformed (bv_bad_arg_ty).
#[allow(dead_code)]
fn bv_bad_args(m: &Value) -> bool {
    let Some(Value::Array(op)) = m.get("op") else { return false };
    if op.len() < 2 { return false; }
    let ty = m.get("ty");
    if op.len() > 2 && ty.is_some_and(|t| !t.is_array()) { return true; }
    let tys: Option<Vec<Value>> = ty.map(|t| if op.len() == 2 { vec![t.clone()] } else { t.as_array().cloned().unwrap_or_default() });
    for (k, a) in op[..op.len() - 1].iter().enumerate() {
        let Value::Array(a) = a else { return true };
        if a.is_empty() { return true; }
        if let Some(t) = tys.as_ref().and_then(|ts| ts.get(k)) { if bv_bad_arg_ty(a, t) || bv_inner_unreduced(t) { return true; } }
    }
    false
}
// An arg tuple's tags, one per value, from its tag (one entry of an op's \`ty\`): one value's is
// its tag alone, but for a Tuple held as one, whose shape stays in its list. Named values alone,
// their object, are as they are.
#[allow(dead_code)]
fn bv_arg_tags(a: Option<&Value>, t: &Value) -> Value {
    match a {
        Some(Value::Array(x)) if x.len() == 1 && !(x[0].is_tuple() && t.is_array() && !bv_lone_tag(t)) => json!([t]),
        Some(_) => t.clone(),
        None if bv_lone_tag(t) => json!([t]),
        None => t.clone(),
    }
}
// A request's arg tags, as its params are bound from them, one per value (bv_arg_tags).
#[allow(dead_code)]
fn bv_arg_ty(message: &Value) -> Option<Value> {
    let t = bv_op_ty(message)?;
    let a = message.get("op").and_then(|o| o.as_array()).filter(|o| o.len() > 1).and_then(|o| o.first());
    Some(bv_arg_tags(a, t))
}
// A request's arg as its params are bound from it, its values in order, each read by its tag (a
// list, its tag one value's alone when it holds one). Named values alone (bv_inbound) are their
// object. With no tag (a local call's own values), the list as it is.
#[allow(dead_code)]
fn bv_arg_values(arg: &Value, tag: Option<&Value>) -> Value {
    match arg {
        Value::Array(a) if a.len() == 1 && a[0].is_tuple() => arg.clone(),
        // Named values alone, their tags' object: the object, as in process.
        Value::Array(a) if a.len() == 1 && a[0].is_object() && a[0].get("__type").is_none() && tag.is_some_and(|t| t.is_object()) => bv_untagged(&a[0], tag.unwrap()),
        Value::Array(a) if a.len() == 1 => match tag { Some(t) => json!([bv_untagged(&a[0], t)]), None => arg.clone() },
        Value::Array(_) => match tag { Some(t) => bv_untagged(arg, t), None => arg.clone() },
        Value::Object(_) => match tag { Some(t) => bv_untagged(arg, t), None => arg.clone() },
        Value::Null => arg.clone(),
        _ => json!([arg]),
    }
}
// A request's arg made from a call's values and their tags, each value in its message form
// (bv_tagged): a list, its tag one value's alone when it holds one, named values alone their tags'
// object. A Tuple held as one value stays one (bv_tuple_value's form), its shape its tag, in its
// list. Untagged (a local call's own values), the list as it is.
#[allow(dead_code)]
fn bv_op_arg(values: Value, tags: Option<Value>) -> (Value, Option<Value>) {
    let (values, tags) = match tags { Some(t) => { let (v, t) = bv_tagged(&values, &t); (v, Some(t)) } None => (values, None) };
    match (values, tags) {
        (Value::Array(mut a), Some(Value::Array(mut ts))) if a.len() == 1 && ts.len() == 1 && !bv_lone_tag(&Value::Array(ts.clone())) => {
            let t = ts.remove(0);
            if !bv_lone_tag(&t) && !t.is_object() {
                if !a[0].is_tuple() { let e = a[0].take(); a[0] = Value::Tuple(Box::new(e), Box::new(t.clone())); }
                return (Value::Array(a), Some(json!([t])));
            }
            (Value::Array(a), Some(t))
        }
        (v, t) => (v, t),
    }
}
// A request's arg as it goes out, from a call's values and their tags (bv_op_arg): a Tuple, the
// call's only arg, goes as the args, its shape their tags; with none, the call is its name (None).
#[allow(dead_code)]
fn bv_op_wire(values: Value, tags: Option<Value>) -> (Option<Value>, Option<Value>) {
    let (a, t) = bv_op_arg(values, tags);
    let (a, t) = match a.as_array().filter(|x| x.len() == 1).and_then(|x| match &x[0] { Value::Tuple(e, _) => Some((**e).clone()), _ => None }) {
        Some(x) => {
            let t = match t { Some(Value::Array(mut ts)) if ts.len() == 1 => ts.remove(0), other => other.unwrap_or(Value::Null) };
            let t = match t { Value::Array(mut ts) if ts.len() == 1 => ts.remove(0), other => other };
            (bv_untuple(x), Some(t))
        }
        None => (a, t),
    };
    if a.as_array().is_some_and(|x| x.is_empty()) { return (None, None); }
    (Some(a), t)
}
// A message being built, its op's args a list of the call's values and its \`ty\` their tags,
// put in its form (bv_op_wire).
#[allow(dead_code)]
fn bv_call_msg(m: &mut Map<String, Value>) {
    let (Some(Value::Array(op)), Some(t)) = (m.get("op").cloned(), m.get("ty").cloned()) else { return };
    if op.len() != 2 { return; }
    match bv_op_wire(op[0].clone(), Some(t)) {
        (Some(a), t) => {
            m.insert("op".to_string(), json!([a, op[1]]));
            match t { Some(t) => { m.insert("ty".to_string(), t); } None => { m.remove("ty"); } }
        }
        (None, _) => { m.insert("op".to_string(), op[1].clone()); m.remove("ty"); }
    }
}
// A call within the program (to ourselves, a class's actor, an instance), as its message holds
// it, from the call's values as made: its arg, each value tagged with its own type, beside its
// tags (\`Value::Arg\`, bv_op_arg); a trailing plain object is the named ones. No values (null,
// \`{}\`, \`[]\`), a bare value, or a call already so, is as it is.
#[allow(dead_code)]
fn bv_call_in(values: Value) -> Value {
    let Value::Array(a) = &values else { return values };
    if a.is_empty() { return values; }
    let n = a.len();
    let named = |v: &Value| v.as_object().is_some_and(|o| !o.contains_key("__type"));
    let tags: Vec<Value> = a.iter().enumerate().map(|(i, v)| match v {
        Value::Object(o) if i + 1 == n && named(v) => Value::Object(o.iter().map(|(k, x)| (k.clone(), bv_ty_of(x, &[]))).collect()),
        _ => bv_ty_of(v, &[]),
    }).collect();
    bv_call_tagged(values, Value::Array(tags))
}
// A call within the program, its values and their tags from the args' types (an own call's).
#[allow(dead_code)]
fn bv_call_tagged(values: Value, tags: Value) -> Value {
    let (arg, t) = bv_op_arg(values, Some(tags));
    Value::Arg(Box::new(arg), Box::new(t.unwrap_or(Value::Null)))
}
// A call within the program read where it's dispatched: its values by its tags, as an op's
// (bv_inbound, bv_arg_values). One with no values (null, \`{}\`) or a bare value is as it is; a
// list of values without their tags is refused.
#[allow(dead_code)]
fn bv_call_values(p: &Value) -> Value {
    let Value::Arg(a, t) = p else {
        if p.as_array().is_some_and(|a| !a.is_empty()) { panic!("a call's values without their tags"); }
        return p.clone();
    };
    let m = bv_inbound(&json!({"op": [(**a).clone(), ""], "ty": (**t).clone()}));
    let arg = m.get("op").and_then(|o| o.get(0)).cloned().unwrap_or(Value::Null);
    bv_arg_values(&arg, bv_op_ty(&m))
}
// A subscription's value, to its subscriber within the program, as its reply holds it
// (bv_reply_held), from its values as made and their tags (with none given, each value's own; a
// trailing plain object the named ones): its value tagged, collapsed as a reply is
// (\`Value::Re\`). No values (null), or a value already so, is as it is.
#[allow(dead_code)]
fn bv_reply_in(values: Value, ty: Option<Value>) -> Value {
    if values.is_null() || matches!(values, Value::Re(..)) { return values; }
    let ty = ty.or_else(|| {
        let Value::Array(a) = &values else { return None };
        let n = a.len();
        Some(Value::Array(a.iter().enumerate().map(|(i, v)| match v {
            Value::Object(o) if i + 1 == n && !o.contains_key("__type") => Value::Object(o.iter().map(|(k, x)| (k.clone(), bv_ty_of(x, &[]))).collect()),
            _ => bv_ty_of(v, &[]),
        }).collect()))
    });
    let (re, t) = bv_reply_held(values, ty);
    Value::Re(Box::new(re), t.map(Box::new))
}
// A subscription's value read where its subscriber takes it: its values by its tags
// (bv_reply_values). Null is no value; values without their tags are refused.
#[allow(dead_code)]
fn bv_sub_values(re: &Value) -> Value {
    match re {
        Value::Re(r, t) => bv_reply_values(r, t.as_deref()).0,
        Value::Null => Value::Null,
        _ => panic!("a subscription's value without its tags"),
    }
}
// A call's own arg and tags (an op's, a test's) as a call within the program holds them.
#[allow(dead_code)]
fn bv_call_of(arg: &Value, ty: Option<&Value>) -> Value {
    match ty { Some(t) => Value::Arg(Box::new(arg.clone()), Box::new(t.clone())), None => bv_call_in(bv_arg_values(arg, None)) }
}
// A reply made from a function's values and their tags, each value in its message form
// (bv_tagged): one value is that value, its tag alone, and named values only their object, their
// tags' object; any other number of values a list. A Tuple held as one value stays one
// (bv_op_arg's form), but one of one entry is that entry, as a reply of it is. A self-return with
// no tag is the file's, which no \`new\` built: \`*\`. On the wire, a typed value held as the
// program holds it (an own call's, bv_unwire_reply) goes in its wire form.
#[allow(dead_code)]
fn bv_reply(re: Value, ty: Option<Value>) -> (Value, Option<Value>) {
    let re = match &re { Value::Array(_) => bv_wire_field(&re), Value::Object(m) if m.contains_key("__type") => bv_wire_field(&re), _ => re };
    bv_reply_held(re, ty)
}
// A reply's values as its message holds them (bv_reply), its typed values as they are: one
// delivered within the program.
#[allow(dead_code)]
fn bv_reply_held(re: Value, ty: Option<Value>) -> (Value, Option<Value>) {
    if let Value::Tuple(_, rt) = &re {
        let t = ty.unwrap_or_else(|| (**rt).clone());
        return bv_reply_held(json!([re]), Some(json!([t])));
    }
    if let Some(t) = ty.as_ref().filter(|t| bv_lone_tag(t)) { let (re, t) = bv_tagged(&re, t); return (re, Some(t)); }
    if re.is_object() {
        let ty = match ty { Some(Value::Array(mut t)) if t.len() == 1 && t[0].is_object() => Some(t.remove(0)), other => other };
        return match ty { Some(t) => { let (re, t) = bv_tagged(&re, &t); (re, Some(t)) } None => (re, None) };
    }
    if !re.is_array() {
        let ty = match ty {
            None if re.as_str() == Some("#<:>") => Some(json!("*")),
            Some(Value::Array(mut t)) if t.len() == 1 => Some(t.remove(0)),
            other => other,
        };
        return (re, ty);
    }
    let (values, tags) = match ty { Some(t) => { let (v, t) = bv_tagged(&re, &t); (v, Some(t)) } None => (re, None) };
    match (values, tags) {
        (Value::Array(mut a), None) if a.len() == 1 && !a[0].is_array() && !a[0].is_object() => (a.remove(0), None),
        (Value::Array(mut a), Some(Value::Array(mut ts))) if a.len() == 1 && ts.len() == 1 && !bv_lone_tag(&Value::Array(ts.clone())) => {
            let (mut v, t) = (a.remove(0), ts.remove(0));
            if !bv_lone_tag(&t) && !t.is_object() {
                if let Some(Value::Array(mut es)) = t.as_array().filter(|x| x.len() == 1).map(|_| bv_untuple(v.clone())) {
                    if es.len() == 1 { return (es.remove(0), t.as_array().and_then(|x| x.first()).cloned()); }
                }
                // A Tuple of named values only as the reply's one value is the reply: their map,
                // tagged by their tags' map.
                if let Some(nt) = t.as_array().filter(|x| x.len() == 1 && x[0].is_object()).map(|x| x[0].clone()) {
                    let u = bv_untuple(v.clone());
                    if u.is_object() && u.get("__type").is_none() { return (u, Some(nt)); }
                }
                if !v.is_tuple() { v = Value::Tuple(Box::new(v), Box::new(t.clone())); }
            }
            (v, Some(t))
        }
        (v, t) => (v, t),
    }
}
// A reply's values as a caller binds them, in order, each read by its tag, and their tags: one
// value is the only one.
#[allow(dead_code)]
fn bv_reply_values(re: &Value, ty: Option<&Value>) -> (Value, Option<Value>) {
    // One Tuple, held as one (bv_op_arg).
    if re.is_tuple() { return (json!([re]), ty.map(|t| json!([t]))); }
    match ty {
        Some(t) if bv_lone_tag(t) => (json!([bv_untagged(re, t)]), Some(json!([t]))),
        // Named values only: their object, their tags' object.
        Some(t) if t.is_object() && re.is_object() => (json!([bv_untagged(re, t)]), Some(json!([t]))),
        None if !re.is_array() => (json!([re]), None),
        Some(t) => (bv_untagged(re, t), Some(t.clone())),
        None => (re.clone(), None),
    }
}
// A call as it crosses the wire (notes/wire-op-call-object-2026-12-15.md): the bare name, or a
// one-key object, its key the name, its value the arg tuple collapsed as a reply is. Inside, a
// message holds \`[args, name]\`. In: the message with its call (and its test's) as held, or what's
// malformed, its key and code. The args are read by \`ty\`, a lone tag one value; one value in
// brackets is never a value's form (a List of one travels as its element).
#[allow(dead_code)]
fn bv_op_in(m: Value) -> Result<Value, (String, &'static str)> {
    let Value::Object(mut o) = m else { return Ok(m) };
    let lone = o.get("ty").is_some_and(bv_lone_tag);
    match o.get("op").cloned() {
        Some(Value::Array(a)) => return Err((a.last().and_then(|n| n.as_str()).unwrap_or("op").to_string(), "bad_op")),
        Some(Value::Object(c)) => {
            if c.len() != 1 { return Err(("op".to_string(), "op_keys")); }
            let (name, x) = c.into_iter().next().unwrap();
            let held = match x {
                Value::Array(xs) if xs.len() == 1 => return Err((name, "op_one_bracketed")),
                Value::Array(xs) if !lone => {
                    if xs.is_empty() { return Err((name, "op_no_args")); }
                    json!([xs, name])
                }
                x => json!([[x], name]),
            };
            o.insert("op".to_string(), held);
        }
        _ => {}
    }
    if let Some(t) = o.get("test").filter(|t| t.get("op").is_some()).cloned() { o.insert("test".to_string(), bv_op_in(t)?); }
    Ok(Value::Object(o))
}
// Out: a held call as the wire takes it; any other \`op\` as it is.
#[allow(dead_code)]
fn bv_op_out(m: Value) -> Value {
    let Value::Object(mut o) = m else { return m };
    if let Some(Value::Array(a)) = o.get("op").cloned() {
        if let (2, Some(Value::Array(args)), Some(Value::String(name))) = (a.len(), a.first().cloned(), a.get(1).cloned()) {
            if args.is_empty() {
                o.insert("op".to_string(), Value::String(name));
                o.remove("ty");
            } else {
                let mut c = Map::new();
                c.insert(name, if args.len() == 1 { args[0].clone() } else { Value::Array(args) });
                o.insert("op".to_string(), Value::Object(c));
            }
        }
    }
    Value::Object(o)
}
// A message's values, mapped leaf by leaf by their tags: its reply's, its op's args'.
#[allow(dead_code)]
fn bv_msg_map(m: Value, leaf: &dyn Fn(&str, &Value) -> Option<Value>) -> Value {
    let mut m = m;
    let ty = bv_op_ty(&m).cloned();
    let re_ty = m.get("ty").cloned();
    if let Some(obj) = m.as_object_mut() {
        if let (Some(re), Some(t)) = (obj.get("re").cloned(), re_ty) { obj.insert("re".to_string(), bv_tag_map(&re, &t, leaf)); }
        if let (Some(Value::Array(op)), Some(ta)) = (obj.get("op").cloned(), ty) {
            if op.len() > 1 {
                let mut op2 = op.clone();
                op2[0] = bv_tag_map(&op[0], &bv_arg_tags(Some(&op[0]), &ta), leaf);
                obj.insert("op".to_string(), Value::Array(op2));
            }
        }
    }
    m
}
// The one conversion in: a line read, its values held as what their tags say.
#[allow(dead_code)]
fn bv_in_msg(m: Value) -> Value { bv_msg_map(m, &bv_in_leaf) }
// The one conversion out: a message leaving the process, its Text escaped, a request's as a
// reply's.
#[allow(dead_code)]
fn bv_out_msg(m: Value) -> Value { bv_msg_map(m, &bv_esc_leaf) }
#[allow(dead_code)]
fn bv_addr_split(address: &str) -> Vec<Option<String>> {
    let mut out = Vec::new();
    let chars: Vec<char> = address.chars().collect();
    let mut i = 0;
    // A leading ":" is self.
    if !chars.is_empty() && chars[0] == ':' { out.push(None); i = 1; }
    while i < chars.len() {
        if chars[i] == '\\'' {
            let mut tok = String::new();
            i += 1;
            while i < chars.len() {
                if chars[i] == '\\'' {
                    if i + 1 < chars.len() && chars[i + 1] == '\\'' { tok.push('\\''); i += 2; continue; }
                    i += 1;
                    break;
                }
                tok.push(chars[i]);
                i += 1;
            }
            out.push(Some(tok));
        } else {
            let start = i;
            while i < chars.len() && chars[i] != ':' { i += 1; }
            let tok: String = chars[start..i].iter().collect();
            if !tok.is_empty() { out.push(Some(tok)); }
        }
        i += 1;
    }
    out
}

#[allow(dead_code)]
fn bv_addr_quote(token: &str) -> String {
    if token.is_empty() || token.contains(':') || token.starts_with('\\'') {
        format!("'{}'", token.replace('\\'', "''"))
    } else {
        token.to_string()
    }
}

#[allow(dead_code)]
fn bv_addr_is_relative(address: &str) -> bool { address.starts_with(':') }

// A relative address as its sender's parent sees it, from child "name":
// ":x" → ":name:x", ":" → ":name". Any other address is unchanged.
#[allow(dead_code)]
fn bv_addr_under(address: &str, name: &str) -> String {
    if !bv_addr_is_relative(address) { address.to_string() }
    else if address == ":" { format!(":{}", name) }
    else { format!(":{}{}", name, address) }
}

// Every relative #<…> in a value, as the sender's parent sees it.
#[allow(dead_code)]
fn bv_under_payload(v: &Value, name: &str) -> Value {
    match v {
        // Escapes stay as they are: \\> and \\\\ inside the brackets, \\#< and
        // \\\\ outside (notes/address-delimiter-change-plan-2026-04-23.md).
        Value::String(s) if s.contains("#<") => {
            let mut out = String::new();
            let mut chars = s.chars().peekable();
            while let Some(c) = chars.next() {
                if c == '\\\\' { out.push(c); if let Some(n) = chars.next() { out.push(n); } continue; }
                if c == '#' && chars.peek() == Some(&'<') {
                    chars.next();
                    let mut inner = String::new();
                    let mut closed = false;
                    while let Some(d) = chars.next() {
                        if d == '\\\\' { inner.push(d); if let Some(n) = chars.next() { inner.push(n); } continue; }
                        if d == '>' { closed = true; break; }
                        inner.push(d);
                    }
                    out.push_str("#<");
                    // One the child wrote at its root path (\`#<:Box:1:~x>\`, a function of its own) is
                    // under it already.
                    let rooted = inner.starts_with(&format!(":{}:", name));
                    if closed { out.push_str(&if rooted { inner.clone() } else { bv_addr_under(&inner, name) }); out.push('>'); } else { out.push_str(&inner); }
                    continue;
                }
                out.push(c);
            }
            Value::String(out)
        }
        Value::Actor(..) | Value::Fn(..) => v.map_addr(&|s| bv_under_payload(&Value::String(s.to_string()), name).as_str().unwrap_or(s).to_string()),
        Value::Tuple(e, t) => Value::Tuple(Box::new(bv_under_payload(e, name)), t.clone()),
        Value::Array(a) => Value::Array(a.iter().map(|x| bv_under_payload(x, name)).collect()),
        Value::Object(m) => Value::Object(m.iter().map(|(k, x)| (k.clone(), bv_under_payload(x, name))).collect()),
        Value::Arg(a, t) => Value::Arg(Box::new(bv_under_payload(a, name)), t.clone()),
        Value::Re(r, t) => Value::Re(Box::new(bv_under_payload(r, name)), t.clone()),
        _ => v.clone(),
    }
}

// A held value's relative #<…> as the sender's parent sees it, its Text by its tag left as it is:
// escaped around the rewrite, which passes over an escaped \\#<.
#[allow(dead_code)]
fn bv_under_held(v: &Value, tag: Option<&Value>, name: &str) -> Value {
    match tag {
        Some(t) => bv_tag_map(&bv_under_payload(&bv_tag_map(v, t, &bv_esc_leaf), name), t, &bv_unesc_leaf),
        None => bv_under_payload(v, name),
    }
}

// The tokens of a received "to" that name something inside us: what reaches
// us is relative to us (":Box:1" or "Box:1", bracketed or not).
#[allow(dead_code)]
fn bv_local_tokens(to: &str) -> Vec<String> {
    let inner = if to.starts_with("#<") && to.ends_with('>') { &to[2..to.len() - 1] } else { to };
    bv_addr_split(inner).into_iter().flatten().collect()
}


// The address a value holds, for a to: without the brackets that mark it as
// an address in a payload (a self-return's reply).
// An actor's address held as a Value: a String, or one held with what it is (bv_dyn).
#[allow(dead_code)]
fn bv_addr_str(v: &Value) -> &str {
    match v { Value::Actor(a, _) => a, v => v.as_str().unwrap_or("") }
}
#[allow(dead_code)]
fn bv_addr_to(v: &str) -> String {
    v.strip_prefix("#<").and_then(|t| t.strip_suffix('>')).unwrap_or(v).to_string()
}

// A received message is malformed when its \`to\` or \`fr\` holds an address
// value's \`#<…>\`, or any of its \`ty\` tags does: those fields are bare. A segment \`..\` is the
// file system's, never an address's (notes/addresses-are-rooted-at-the-file-2026-12-19.md).
#[allow(dead_code)]
fn bv_bad_address(msg: &Value) -> bool {
    fn bracketed(v: Option<&Value>) -> bool { v.and_then(|v| v.as_str()).is_some_and(|t| t.starts_with("#<")) }
    fn any_tag(v: &Value) -> bool {
        match v {
            Value::String(t) => t.starts_with("#<"),
            Value::Array(a) => a.iter().any(any_tag),
            Value::Object(m) => m.values().any(any_tag),
            _ => false,
        }
    }
    fn upward(v: Option<&Value>) -> bool { v.and_then(|v| v.as_str()).is_some_and(|t| t.split(':').any(|s| s == "..")) }
    bracketed(msg.get("to")) || bracketed(msg.get("fr")) || upward(msg.get("to")) || upward(msg.get("fr")) || msg.get("ty").is_some_and(any_tag)
}

// A message as it goes out: its \`to\` is bare, never an address value's
// \`#<…>\` (a reference field, a callback, an instance held in a cell).
#[allow(dead_code)]
fn bv_bare_to(msg: Value) -> Value {
    match msg {
        Value::Object(mut m) => {
            let bare = m.get("to").and_then(|v| v.as_str()).filter(|t| t.starts_with("#<")).map(bv_addr_to);
            if let Some(b) = bare { m.insert("to".to_string(), Value::String(b)); }
            Value::Object(m)
        }
        other => other,
    }
}

// A named-only arg list off the wire, \`[{k: v}]\`, its tags \`{k: t}\`, in the form a handler
// reads in process: the fields alone, \`{k: v}\`. A typed value's object is one value, its tag a
// type's.
#[allow(dead_code)]
fn bv_named_only(v: &Value, tag: Option<&Value>) -> Option<Value> {
    match v.as_array() {
        Some(a) if a.len() == 1 && a[0].is_object() && a[0].get("__type").is_none() && tag.map_or(true, |t| t.is_object()) => Some(a[0].clone()),
        _ => None,
    }
}

#[allow(dead_code)]
fn bv_inbound(message: &Value) -> Value {
    let mut m = message.clone();
    let tag = bv_op_ty(message).cloned();
    if let Some(Value::Array(op)) = m.get_mut("op") {
        if op.len() > 1 { if let Some(f) = bv_named_only(&op[0], tag.as_ref()) { op[0] = f; } }
    }
    m
}

#[allow(dead_code)]
fn bv_op_key(op: &str, to: Option<&str>) -> String {
    if !op.starts_with('$') { return op.to_string(); }
    match to.and_then(|t| bv_local_tokens(t).last().cloned()) {
        Some(target) => format!("{} {}", op, target),
        None => op.to_string(),
    }
}

// The wire op of an arm key: "$set val" is "$set".
#[allow(dead_code)]
fn bv_wire_op(key: &str) -> &str { key.split(' ').next().unwrap_or(key) }

// A request to an entry's address (\`:[k]\`, \`:~[k]\`, \`:#[k]\`): \`$get\` runs the
// actor's [...] handler and \`$set\` its set [...], the key (the token's text) first,
// typed Text. \`_entry\` keeps the intrinsic, for an ex. None for any other request.
#[allow(dead_code)]
fn bv_entry_msg(m: &Value) -> Option<Value> {
    let op = m.get("op")?;
    let (name, args) = match op {
        Value::String(s) => (s.as_str(), Vec::new()),
        // Its args as they're bound: one value is the only one.
        Value::Array(a) => (a.last()?.as_str()?, if a.len() > 1 { bv_arg_values(&a[0], bv_op_ty(m)).as_array().cloned().unwrap_or_default() } else { Vec::new() }),
        _ => return None,
    };
    if name != "$get" && name != "$set" && name != "$sub" && name != "$sub." && name != "$unsub" { return None; }
    let last = bv_local_tokens(m.get("to")?.as_str()?).last().cloned()?;
    let (sigil, t) = if let Some(r) = last.strip_prefix('~') { ("~", r) } else if let Some(r) = last.strip_prefix('#') { ("#", r) } else { ("", last.as_str()) };
    let key = t.strip_prefix('[')?.strip_suffix(']')?;
    let entry = format!("{}{}", sigil, if name == "$set" { "set_at__!" } else { "at__" });
    let mut out = m.as_object()?.clone();
    // \`$sub\` (or \`$sub.\`): a subscription to the [...] handler for this key; set [...] tells it.
    if name == "$sub" || name == "$sub." {
        out.insert("op".to_string(), json!([[key], name]));
        out.insert("ty".to_string(), json!("Text"));
        out.insert("to".to_string(), json!(format!(":{}", entry)));
        out.insert("_entry_to".to_string(), m.get("to")?.clone());
        out.insert("_entry".to_string(), json!(name));
        return Some(Value::Object(out));
    }
    // \`$unsub\`: the end of that subscription, the one at this key.
    if name == "$unsub" {
        out.insert("to".to_string(), json!(format!(":{}", entry)));
        out.insert("_key".to_string(), json!([key]));
        out.insert("_entry_to".to_string(), m.get("to")?.clone());
        out.insert("_entry".to_string(), json!(name));
        return Some(Value::Object(out));
    }
    let mut all = vec![json!(key)];
    all.extend(args);
    let tys = bv_arg_ty(m).and_then(|t| t.as_array().cloned()).unwrap_or_default();
    let mut ty = vec![json!("Text")];
    ty.extend(tys);
    // The key alone is one value, its tag alone.
    let (arg, t0) = bv_op_arg(Value::Array(all), Some(Value::Array(ty)));
    out.insert("op".to_string(), json!([arg, entry]));
    if let Some(t0) = t0 { out.insert("ty".to_string(), t0); }
    out.insert("_entry".to_string(), json!(name));
    Some(Value::Object(out))
}`;

// The tag for a value whose slot is declared as a union or `Anything`: the member
// the value is, else the value's own kind (a list: each element's). `m` is
// (kind, tag) pairs; "*" is a member taken when no other matches.
const BV_TY_OF_FN = `// A tag carried as text: a tagged form's is its JSON text (notes/wire-tagged-forms-2026-11-24.md).
#[allow(dead_code)]
fn bv_tag_value(t: &str) -> Value { if t.starts_with('[') { bv_from_str(t).unwrap_or(Value::Null) } else { json!(t) } }
// A reply's tags, from its values as made, by its known shape: \`named\`, whether its last value
// is the named ones. A reply carries its tags (notes/untyped-messages-are-suspect-2026-11-27.md).
#[allow(dead_code)]
fn bv_values_ty(re: &Value, named: bool) -> Option<Value> {
    let o = BvObject::shaped(re, named);
    if o.positional.is_empty() && o.named.is_empty() { return None; }
    let mut tags: Vec<Value> = o.positional.iter().map(|v| bv_ty_of(v, &[])).collect();
    if !o.named.is_empty() { tags.push(Value::Object(o.named.iter().map(|(k, v)| (k.to_string(), bv_ty_of(v, &[]))).collect())); }
    Some(Value::Array(tags))
}
// One arg's tag in an arg list's tags (\`at\`: its index, or its name): a trailing map is the
// named ones'.
#[allow(dead_code)]
fn bv_arg_tag(ty: Option<&Value>, at: &Value) -> Option<Value> {
    let t = ty?;
    if let Some(k) = at.as_str() {
        return match t {
            Value::Object(m) => m.get(k).cloned(),
            Value::Array(a) => a.last().and_then(|l| l.get(k)).cloned(),
            _ => None,
        };
    }
    let a = t.as_array()?;
    let i = at.as_u64()? as usize;
    a.get(i).filter(|x| !(x.is_object() && i + 1 == a.len())).cloned()
}
// A Tuple held as a Value (in an \`Anything\` or union slot): its entries, and beside them its
// values' tags laid out as it is, so it's tagged and unpacked as the Tuple it is. It never leaves
// the actor: where a message goes out, it is its entries (bv_untuple).
#[allow(dead_code)]
fn bv_tuple_value(o: &BvObject) -> Value { Value::Tuple(Box::new(o.splat()), Box::new(o.ty())) }
#[allow(dead_code)]
fn bv_untuple(v: Value) -> Value {
    match v {
        Value::Tuple(e, _) => bv_untuple(*e),
        Value::Object(m) => Value::Object(m.into_iter().map(|(k, x)| (k, bv_untuple(x))).collect()),
        Value::Array(a) => Value::Array(a.into_iter().map(bv_untuple).collect()),
        x => x,
    }
}
// A Tuple's tags, its shape, from its wire form: each value's own, the named ones' last.
#[allow(dead_code)]
fn bv_object_ty(v: &Value) -> Value {
    let named = v.as_array().and_then(|a| a.last()).is_some_and(|l| l.is_object() && l.get("__type").is_none());
    bv_values_ty(v, named).unwrap_or_else(|| json!([]))
}
// A value bound to a slot of Anything or a union, where its type says nothing of what it is
// (notes/typed-tree-target-values-2026-12-15.md): a String that is an actor's address, a Blob or a
// function value, held as what it is (\`Value::Blob\`, \`Actor\`, \`Fn\`), never taken for a Text. Its tag is the
// message's (an arg from the wire) or its type's (an arg of ours).
#[allow(dead_code)]
fn bv_dyn(v: Value, t: Option<&Value>) -> Value {
    match (v, t) {
        (Value::String(s), Some(Value::String(t))) if t == "Blob" => Value::Blob(s.into_bytes()),
        (Value::String(s), Some(Value::String(t))) if bv_actor_tag(t) => Value::Actor(s, Box::new(Value::String(t.clone()))),
        (Value::String(s), Some(Value::Array(t))) if t.first().and_then(|x| x.as_str()) == Some("%f") => Value::Fn(s, Box::new(Value::Array(t.clone()))),
        (v, _) => v,
    }
}
#[allow(dead_code)]
fn bv_ty_of(v: &Value, m: &[(&str, &str)]) -> Value {
    // A value held with what it is (bv_dyn): its tag.
    if let Some(t) = v.own_tag() { return t; }
    // A Tuple held as a Value: its values' tags, laid out as it is (bv_tuple_value).
    if let Value::Tuple(_, t) = v { return (**t).clone(); }
    let k = bv_as_kind(v);
    let pick = |kind: &str| m.iter().find(|e| e.0 == kind);
    let hit = pick(k.as_str())
        .or_else(|| if k == "Integer" { pick("Float").or_else(|| pick("Decimal")) } else { None })
        // A Decimal held as a Value is a number, as a Float is: in a slot of no Float, the Decimal.
        .or_else(|| if k == "Float" { pick("Decimal") } else { None })
        .or_else(|| if k == "null" { pick("List") } else { None })
        // A type's value already in its wire form is a list, or its named values' object: when the
        // union's one member besides
        // null is a type, that's what the value is (\`T | null\`, as \`List.find\` gives). An
        // \`Anything\` slot holds every type and no null: a List there is a List.
        .or_else(|| {
            let types: Vec<&(&str, &str)> = m.iter().filter(|e| e.0 != "null").collect();
            let wire_of_type = types.len() == 1 && types[0].0.starts_with(':') && pick("null").is_some();
            if (k == "List" || (k.is_empty() && v.is_object())) && wire_of_type { Some(types[0]) } else { None }
        })
        .or_else(|| pick("*"));
    if let Some(e) = hit { return bv_tag_value(e.1); }
    match v {
        // A List carries the List form, never its elements' tags alone: a plain list of tags is a
        // tuple's (notes/wire-one-slot-tuple-2026-12-09.md). Its elements' tags are by position,
        // each its own (notes/wire-list-tags-2026-12-10.md).
        Value::Array(a) => {
            let el: Vec<(&str, &str)> = m.iter().filter(|e| e.0 != "List").cloned().collect();
            bv_list_tag(a.iter().map(|x| bv_ty_of(x, &el)).collect())
        }
        // A Map's entries, each key and value tagged by its own.
        Value::Map(e) => {
            let each: Vec<(&str, &str)> = m.iter().filter(|x| x.0 != "Map").cloned().collect();
            bv_map_tag(e.iter().map(|(key, x)| Value::Array(vec![bv_ty_of(&key.value(), &each), bv_ty_of(x, &each)])).collect())
        }
        Value::Object(o) if o.contains_key("__type") => json!(k),
        // A tuple's named slots, each its own.
        Value::Object(o) => Value::Object(o.iter().map(|(x, v)| (x.clone(), bv_ty_of(v, &[]))).collect()),
        _ => json!(k),
    }
}
// The tags of a Tuple's reply, splatted: each value's own, as it was made. A Tuple
// annotation hides its fields' types from the compiler; the values keep theirs.
#[allow(dead_code)]
fn bv_splat_values_ty(re: &Value) -> Option<Value> {
    let named = |o: &Map<String, Value>| Value::Object(o.iter().map(|(k, v)| (k.clone(), bv_ty_of(v, &[]))).collect());
    match re {
        Value::Object(o) if !o.contains_key("__type") => Some(named(o)),
        Value::Array(a) if a.is_empty() => None,
        Value::Array(a) => {
            let last = a.last().unwrap();
            match last {
                Value::Object(o) if !o.contains_key("__type") => {
                    let mut t: Vec<Value> = a[..a.len() - 1].iter().map(|v| bv_ty_of(v, &[])).collect();
                    t.push(named(o));
                    Some(Value::Array(t))
                }
                _ => Some(Value::Array(a.iter().map(|v| bv_ty_of(v, &[])).collect())),
            }
        }
        _ => None,
    }
}
// A Tuple cell: its values, and beside them (under the key and " ty") their tags, so it is
// read back as the Tuple it was, never by looking at its values.
#[allow(dead_code)]
fn bv_cell_put_object(state: &mut std::collections::HashMap<String, Value>, key: &str, o: BvObject) {
    state.insert(format!("{} ty", key), o.ty());
    state.insert(key.to_string(), o.splat());
}
#[allow(dead_code)]
fn bv_cell_object(state: &std::collections::HashMap<String, Value>, key: &str) -> BvObject {
    let v = state.get(key).cloned().unwrap_or(Value::Null);
    BvObject::args(&v, state.get(&format!("{} ty", key)), false)
}
// A Tuple arg: split by its tag in the message (\`ty\`'s first entry, the args' tags).
#[allow(dead_code)]
fn bv_arg_object(message: &Value, at: usize, v: &Value) -> BvObject {
    BvObject::args(v, bv_arg_ty(message).as_ref().and_then(|t| t.get(at)), false)
}`;

const RUST_KEYWORDS = new Set(['fn', 'let', 'mut', 'ref', 'type', 'use', 'mod', 'pub', 'self', 'super', 'crate', 'as', 'break', 'const', 'continue', 'else', 'enum', 'extern', 'false', 'for', 'if', 'impl', 'in', 'loop', 'match', 'move', 'return', 'static', 'struct', 'trait', 'true', 'unsafe', 'where', 'while', 'async', 'await', 'dyn', 'abstract', 'become', 'box', 'do', 'final', 'macro', 'override', 'priv', 'typeof', 'unsized', 'virtual', 'yield', 'try']);

// Shared mutable state container
export const G = { ctx: null, bindName: null };
// A reply's one value, naming what it's bound to (\`G.bindName\`: a bind's name, a reply
// field's), as a short or long reply fails.
export const rustOne = () => (G.bindName != null ? `.one_as(${JSON.stringify(G.bindName)})` : '.one()');
// A reply's one value as code, named or not (rustOne): anywhere in \`code\`, and at its end.
export const RUST_ONE = /\.(?:one(\(\)|_as\("(?:[^"\\]|\\.)*"\))|reply_one\(\))/;
export const RUST_ONE_END = new RegExp(`${RUST_ONE.source}$`);
// A call's one value, taken last or last in a block; inside another call it's that call's value.
const RUST_ONE_LAST = new RegExp(`${RUST_ONE.source}(\\s*\\})?$`);
// The same, where a writer that returned self gives null.
export const rustOneOrNull = () => (G.bindName != null ? `.one_or_null_as(${JSON.stringify(G.bindName)})` : '.one_or_null()');

// A call into an instance of class `lc` by the value holding its ref, as the start
// of a \`self.…(op, payload, id, from)\` call. A class with subclasses may be holding
// one of theirs, so the ref picks the class (child_dispatch_ref); else it's direct.
export function instDispatchAt(lc, refExpr) {
  const actors = G.ctx?.actorNodes;
  const under = (a, seen = new Set()) => {
    if (!a || seen.has(a)) return false;
    seen.add(a);
    return (a.supertypes || []).some(st => st.supertype.toLowerCase() === lc || under(actors.get(st.supertype), seen));
  };
  const extended = actors && [...actors.values()].some(a => under(a));
  return extended ? `child_dispatch_ref(${JSON.stringify(lc)}, &${refExpr}, ` : `child_${lc}_dispatch_at(bv_inst_id(&${refExpr}), `;
}

// A call worked out ahead into a temporary is marked on its node with that
// temporary. The mark belongs to the handler whose code declares the temporary:
// the same node is generated again elsewhere (as its own function's body), so a
// handler's marks are cleared when its code is done.
// \`nativeTy\`: the code is a local of that type, in its own Rust form (an inlined local call's).
export function markPrecomputed(node, code, isValue = false, nativeTy = undefined) {
  node._precomputed = code;
  if (isValue) node._precomputedValue = true;
  if (nativeTy !== undefined) node._precomputedTy = nativeTy;
  G.precomputeMarks?.push(node);
}

export function withPrecomputeScope(gen) {
  const saved = G.precomputeMarks;
  const marks = G.precomputeMarks = [];
  try {
    return gen();
  } finally {
    for (const n of marks) { delete n._precomputed; delete n._precomputedValue; delete n._precomputedTy; }
    G.precomputeMarks = saved;
  }
}
export function setCtx(newCtx) { G.ctx = newCtx; }

// Wire tag for a type-valued slot: `path:Name` for an imported/cross-module
// type, `:Name` for a local one. `ty` is translated, so it needs no `#<…>`. Non-type tags
// (primitives, null) pass through. Shared by reply, param, and argument slots.
// See notes/type-authority-address-tags-2026-10-26.
export function rustTypeTag(t) {
  return typeTag(G.ctx, t);
}

// The runtime tag of \`valueExpr\` (a Value), among \`members\` (src/codegen/ty_tags.js tyMembers).
export function rustTyOfMembers(members, valueExpr) {
  const each = members.map(([k, tag]) => `(${JSON.stringify(k)}, ${JSON.stringify(typeof tag === 'string' ? tag : JSON.stringify(tag))})`).join(', ');
  return `(bv_ty_of(&${valueExpr}, &[${each}]))`;
}

// A slot's tag as the front end decided it (src/slot_tags.js \`slotTag\`), its value read by
// \`read\` (null where there is nothing to read): null where it is read off a value that isn't.
export function rustTag(tag, read) {
  switch (tag.kind) {
    case 'static': case 'self': return JSON.stringify(tag.tag);
    case 'value': return read ? rustTyOfMembers(tag.members, read) : null;
    // A function value keeps no tag of its own here: its declared one's members, read off it.
    case 'fn': return read ? rustTyOfMembers(tag.members, read) : null;
    default: throw new Error(`internal: a slot's tag of kind '${tag.kind}'`);
  }
}

// Wrap a Value expression with `bv_to_wire` when its type is a type decl;
// null otherwise so the caller keeps the plain value.
export function rustTypeWireWrap(valueExpr, t) {
  // A List of a type: each element in its wire form.
  if (isList(t)) {
    const inner = rustTypeWireWrap('_we', listElement(t));
    return inner ? `{ let _wl: Value = ${valueExpr}; Value::Array(_wl.as_array().map(|a| a.iter().map(|_wr| { let _we: Value = _wr.clone(); ${inner} }).collect()).unwrap_or_default()) }` : null;
  }
  const types = wireTypes(t, G.ctx.typeDecls);
  if (types.length === 0) return null;
  const wire = (v, name) => {
    const decl = G.ctx.typeDecls.get(name);
    const fieldList = (decl.fields || []).map(f => JSON.stringify(f.name)).join(', ');
    return `bv_to_wire(&${v}, &[${fieldList}])`;
  };
  if (G.ctx.typeDecls.has(t)) return wire(valueExpr, t);
  // A union: the value's own `__type` says which type's fields to send.
  const arms = [...new Map(types.map(n => [G.ctx.typeDecls.get(n).key, n])).entries()].map(([k, n]) => `Some(${JSON.stringify(k)}) => ${wire('_w', n)},`).join(' ');
  // Borrowed: a name sent is read again (its tag).
  return `{ let _w: &Value = &(${valueExpr}); match _w.get("__type").and_then(|t| t.as_str()) { ${arms} _ => _w.clone() } }`;
}

// A construction sent to another program (\`File("./a")\`, src/call_to.js): not a call of one
// of its members.
export const isDepConstruction = (value) => isRemoteNew(value);

// A name holding an actor's address, a call on it going to its value: a dependency's construction
// it binds (localInstanceVars), or a local whose type says nothing of what it holds (none, or
// \`Anything\`), or names a class of another file.
export function holdsAddress(node) {
  if (node?.type !== 'Identifier' && node?.type !== 'RefRead') return false;
  if (G.ctx.localInstanceVars?.has(node.name)) return true;
  const b = node.binding;
  // A lambda's param holds what it's given, an instance's ref or an address: reached as its value.
  // A dependency is reached as itself, by its own address.
  if (!b || b.kind !== 'value' || b.lambdaParam || G.ctx.stateVarNames.has(node.name) || G.ctx.dependencyNames?.has(node.name)) return false;
  const t = rustNameTy(node);
  // One typed as a dependency's instance (\`f = mk()\`, mk replying a \`File\`) holds its address.
  return t === undefined || t === 'Anything' || !!G.ctx.dependencyTypes?.has(t) || (!!G.ctx.remoteClassNames?.has(typeText(t, G.ctx.depAliases)) && !G.ctx.actorInfo?.has(classNameOf(t)));
}

// The actor's cells, typed as declared.
export const cellNames = () => new Set((G.ctx.stateVarDecls || []).filter(d => d.ty !== undefined).map(d => d.name));

// The names a body's scope holds: those it's given (\`base\`: the actor's cells, a lambda's
// captures), its params, a rest param among them, and the names it binds, a local function too.
function scopeNames(params, body, base = []) {
  return new Set([...base, ...localNames(params, body, { fns: true, rest: true })]);
}


function rustIdent(name) {
  // A silent name's trailing `.` (`fire.`) → `__s`, keeping `fire` and `fire.`
  // distinct (`.` is not valid in Rust identifiers).
  if (name.endsWith('.')) name = `${name.slice(0, -1)}__s`;
  // A writing name's trailing `!` → `__w`, likewise.
  if (name.endsWith('!')) name = `${name.slice(0, -1)}__w`;
  // Private function names (#name) → pv_name (# is not valid in Rust identifiers)
  if (name.startsWith('#')) return `pv_${name.slice(1)}`;
  // `set.val` (a protected cell's setter) has a `.` inside, too.
  name = name.replace(/\./g, '_d_').replace(/~/g, '_t_');
  if (RUST_KEYWORDS.has(name)) return `r#${name}`;
  // `bv_` names the runtime's own (`bv_call_fn`, `bv_as`): a name of the program's is kept out of
  // it, so `bv_call`'s method isn't the runtime's `bv_call_fn`. A `u_` name is escaped too, so no two
  // names meet (`u_bv_call` and `bv_call`).
  if (name.startsWith('bv_') || name.startsWith('u_')) return `u_${name}`;
  return name;
}

// SSA helpers — uniform 1-indexed `${name}__${n}` emission, mirroring the JS
// and Erlang backends. G.ctx.ssaScope is a Map<sourceName, currentSsaName>;
// G.ctx.ssaCounts is a Map<sourceName, count>. Both are populated during a
// body walk and reset by the caller.
function mintRustSsa(name) {
  if (!G.ctx.ssaScope) G.ctx.ssaScope = new Map();
  if (!G.ctx.ssaCounts) G.ctx.ssaCounts = new Map();
  const n = (G.ctx.ssaCounts.get(name) || 0) + 1;
  G.ctx.ssaCounts.set(name, n);
  const ssaName = `${rustIdent(name)}__${n}`;
  G.ctx.ssaScope.set(name, ssaName);
  return ssaName;
}

// Resolve a source-level identifier to its current SSA-suffixed name.
// Falls back to plain rustIdent when the name is not in scope (function
// parameters, captured free vars).
function rustSsaResolve(name) {
  if (G.ctx.ssaScope?.has(name)) return G.ctx.ssaScope.get(name);
  return rustIdent(name);
}

// Match an intLiteral() output and return the raw digit string, or null.
// intLiteral renders as: BigInt::from_str("N").unwrap()
function matchIntLiteral(expr) {
  const m = expr.match(/^BigInt::from_str\("(-?\d+)"\)\.unwrap\(\)$/);
  return m ? m[1] : null;
}

// `brevityType` is encoded.
function rustType(brevityType) {
  // Every name and value is typed (notes/every-name-is-typed-2026-12-08.md): none reaches here unknown.
  if (brevityType === undefined) throw new Error('internal: a value reached rust codegen with no type');
  if (brevityType === 'Integer') return INT_TYPE;
  if (brevityType === 'Text') return 'String';
  if (brevityType === 'Blob') return 'BvBlob';
  if (brevityType === 'Decimal') return DEC_TYPE;
  if (brevityType === 'Float') return 'f64';
  if (brevityType === 'Boolean') return 'bool';
  return 'Value';
}

function convertFromValue(expr, brevityType) {
  // A value read into its type fails on a wrong value rather than taking the type's default,
  // unless it's checked already (\`as\`, which turns this off).
  if (G.strictConvert !== false && ['Integer', 'Text', 'Blob', 'Decimal', 'Float', 'Boolean'].includes(brevityType)) {
    const checked = `bv_as(&${expr}, &json!("${brevityType}"), "${brevityType}")`;
    const strict = G.strictConvert;
    G.strictConvert = false;
    try { return convertFromValue(checked, brevityType); } finally { G.strictConvert = strict; }
  }
  if (brevityType === 'Integer') return intFromValue(expr);
  if (brevityType === 'Text') return `${expr}.as_str().unwrap_or("").to_string()`;
  if (brevityType === 'Blob') return `${expr}.bv_bytes()`;
  if (brevityType === 'Decimal') return decFromValue(expr);
  if (brevityType === 'Float') return `${expr}.as_f64().unwrap_or(0.0)`;
  if (brevityType === 'Boolean') return `${expr}.as_bool().unwrap_or(false)`;
  return expr;
}

// A field read off a typed value, a field read, an element or a cell: a Value, whatever the
// field's type.
const FIELD_READ = /^\((.+)\)\.get\("[^"]*"\)\.cloned\(\)\.unwrap_or\(Value::Null\)$/;
// A Tuple written out, \`(a, k: b)\`: held as built, a BvObject, wherever it's bound.
export const writtenTuple = (v) => v?.type === 'ObjectLiteral' || v?.type === 'ObjectConstructor';
// A tuple held as it's built (a BvObject): one written out, or one taken from another (a rest, a merge).
export const builtTuple = (v) => writtenTuple(v) || v?.type === 'TupleRest' || v?.type === 'ObjectMerge';
// A field or a slot of a Tuple held as built (a BvObject), a local's or a cell's (rustObjectOf): its
// named part's or a positional, a Value.
const TUPLE_FIELD_READ = /^(?:\(\w+\)\.bv_object\(\)|bv_cell_object\(&self\.state, "[^"]*"\))\.(named\.get\("[^"]*"\)|positional\.get\(\d+\))\.cloned\(\)\.unwrap_or\(Value::Null\)$/;
export const isFieldRead = (expr) => {
  if (TUPLE_FIELD_READ.test(expr)) return true;
  const m = FIELD_READ.exec(expr);
  return !!m && (/^\w+$/.test(m[1]) || isFieldRead(m[1]) || isElementRead(m[1]) || /^self\.(state|refs)\.get\("[^"]*"\)\.cloned\(\)\.unwrap_or\(Value::Null\)$/.test(m[1]));
};

// A List's element read (\`List.at\`, \`first\`, \`last\`): a Value, Value::Null past the end.
const isElementRead = (expr) => /^bv_list_(first|last|at)\(/.test(expr);

// A call through a function value: its reply's Value (src/codegen/rust/expressions.js, callFnCode).
const isFnValueCall = (expr) => /^\{ (?:.* )?let _cfr = .*\.one_or_null(\(\)|_as\("(?:[^"\\]|\\.)*"\)) \}$/.test(expr);

// A \`reduce\`: its fold's Value (src/codegen/rust/expressions.js, ReduceExpr), by a function
// named (\`_acc\`) or written there (\`.fold(\`).
const isReduceFold = (expr) => /^\{ let (mut _acc: Value|_cv) = /.test(expr) || (expr.includes('.fold(') && expr.endsWith('.unwrap_or(Value::Null)'));

// A call whose reply's one value was converted to its type where it was made (a send's, a call
// through a function value's): no Value.
export const CONVERTED = new WeakSet();
// The dot calls whose code replies an instance's packed reply (its reply's list), as generated:
// a function whose value is one unwraps it to its one value (src/codegen/rust/handlers.js).
export const instancePackedReplies = new WeakSet();
// A call's or a member read's reply taken to its one value where its code is made (a send operand
// of no known type, a member of an instance a cell holds).
export const ONE_TAKEN = new WeakSet();
// Arithmetic on a value of anything, dispatched as it runs (\`bv_dyn_arith\`): a Value.
export const DYNAMIC_ARITH = new WeakSet();
// Whether an expression's Rust code gives a Value (a cell's or a field's read, an element's, a
// fold's, a fallback's, a call's reply's one value), by its node.
export function givesValue(e) {
  if (!e || typeof e !== 'object') return false;
  switch (e.type) {
    case 'ParenExpr': return givesValue(e.expr);
    case 'StateVar': case 'RefRead': return true;
    // A cell of an enclosing actor is read as its type (outerRead).
    case 'Identifier': return !outsideOrBase(e) && !!G.ctx.stateVarNames?.has(e.name);
    case 'BinaryExpr': return (e.op === '??' && !CONVERTED.has(e)) || DYNAMIC_ARITH.has(e);
    case 'IndexExpr': case 'ReduceExpr': case 'DotAccessExpr': return true;
    case 'ListMethodExpr': return ['at', 'first', 'last'].includes(e.method);
    // A construction is its instance; a call on one, its whole reply (taken to its one value where
    // it's read).
    case 'FunctionCallExpr': return !e._precomputed && !CONVERTED.has(e)
      && !(e.callee?.type === 'Identifier' && (e.callee.name === 'class' || G.ctx.actorInfo?.has(e.callee.name))) && !isDepConstruction(e);
    case 'DotCallExpr': return !e._precomputed && !CONVERTED.has(e) && (!instancePackedReplies.has(e) || ONE_TAKEN.has(e));
    default: return false;
  }
}

// \`json!\` of a value's code; a block (\`{ let _r = …; … }\`) is put in parens, or the macro reads it
// as an object literal.
const jsonOf = (expr) => `json!(${expr.startsWith('{') ? `(${expr})` : expr})`;

// A call on an instance, sent and waited on (\`{ let _inst = …; …_dispatch_at(…) }\`): its reply, a Value.
const isInstanceSend = (expr) => /^\{ let _inst = [\s\S]*_dispatch_at\([^;]*\) \}$/.test(expr);

// What Rust holds, of a Rust type the codegen doesn't name (a Value, or a native it didn't track),
// as a Value: bv_val takes either. A local is read, not moved: it may be read again after.
function anyAsValue(expr) {
  return /^[A-Za-z_]\w*$/.test(expr) ? `bv_val(${expr}.clone())` : `bv_val(${expr})`;
}

// A value as a Value, by what Rust holds it as: \`held\`, the type whose native it is where the
// codegen knows one (rustNameTy, a literal's), else whatever it is (UNTRACKED: anyAsValue).
const UNTRACKED = Symbol('untracked');
function holdAsValue(expr, held) {
  return toJsonValue(expr, held === undefined ? UNTRACKED : held);
}

function toJsonValue(expr, brevityType) {
  if (isFieldRead(expr) || isFnValueCall(expr) || isReduceFold(expr) || isInstanceSend(expr)) return expr;
  // A Tuple is held as a BvObject or a Value; either is a Value here.
  if (isTupleTy(brevityType)) return `bv_val(&(${expr}))`;
  // Element-returning list helpers always produce a Value (Value::Null on
  // out-of-range, Value::* otherwise). Inference reports the element's type
  // (Integer/Decimal/Text/...), but the runtime call already yields Value —
  // pass through without further wrapping for any primitive type branch.
  if (isElementRead(expr)) return expr;
  // Arithmetic on untyped values is dispatched at runtime, and gives a Value.
  if (expr.startsWith('bv_dyn_arith(')) return expr;
  if (brevityType === 'Integer') {
    // If expression is already a Value (state read, ref read, fn call result), don't wrap
    if (expr === 'Value::Null' || expr.startsWith('self.state.get(') || expr.startsWith('self.refs.get(') || expr.startsWith('self.outer_read(') || expr.startsWith('self.bv_ctx_or(')
        || expr.startsWith('bv_val(') || expr.startsWith('json!(') || expr.startsWith('Value::')
        || expr.startsWith('bv_bigint_to_value(')
        // SSA-resolved state/ref reads: e.g. _s.positional.get(...).cloned()...
        || (expr.startsWith('_') && expr.includes('.cloned().unwrap_or('))
        // bv_call_fn results (not arithmetic on them, `(&a + &b)`, which is a number)
        || (RUST_ONE_LAST.test(expr) && !expr.startsWith('(&'))) return expr;
    return intToValue(expr);
  }
  if (brevityType === 'Decimal') {
    if (expr === 'Value::Null' || expr.startsWith('self.state.get(') || expr.startsWith('self.refs.get(') || expr.startsWith('self.outer_read(') || expr.startsWith('self.bv_ctx_or(')
        || expr.startsWith('bv_val(') || expr.startsWith('json!(') || expr.startsWith('Value::')
        || expr.startsWith('bv_decimal_to_value(')
        || (expr.startsWith('_') && expr.includes('.cloned().unwrap_or('))
        || RUST_ONE_LAST.test(expr)) return expr;
    const numMatch = matchIntLiteral(expr);
    if (numMatch) return `Value::Dec(BvDecimal::new(BigInt::from_str("${numMatch}").unwrap(), 0))`;
    return decToValue(expr);
  }
  if (brevityType === 'Float' || brevityType === 'Boolean') {
    // Handle integer literal used as Float/Boolean default (e.g., price *Float = 0)
    const numMatch = matchIntLiteral(expr);
    if (numMatch) return brevityType === 'Float' ? `bv_float_value(${numMatch}.0)` : `json!(${numMatch})`;
    // Handle BvDecimal literal used as Float (e.g., ratio *Float = 3.14)
    if (brevityType === 'Float' && (expr.startsWith('BvDecimal::new(') || expr.startsWith('bv_dec_op(') || expr.startsWith('bv_to_decimal('))) {
      return `bv_float_value(${expr}.to_f64())`;
    }
    // A Float's Number is written with its exponent: its kind is in its lexeme.
    return brevityType === 'Float' ? `bv_float_value(${expr})` : jsonOf(expr);
  }
  if (brevityType === 'Text' || brevityType === 'Blob') {
    return jsonOf(expr);
  }
  if (brevityType === undefined) throw new Error('internal: a value reached rust codegen with no type');
  if (brevityType === 'Anything' || brevityType === UNTRACKED) return anyAsValue(expr);
  // A local of any other type (an actor's address, a function's) is read, not moved, too.
  return /^[A-Za-z_]\w*$/.test(expr) ? `${expr}.clone()` : expr;
}

function resolveVarExpr(name) {
  if (name.startsWith('$')) {
    return `self.state.get("${name.slice(1)}").cloned().unwrap_or(Value::Null)`;
  }
  return name;
}

function isFunctionArg(arg) {
  return arg.type === 'Function' || arg.expr?.type === 'Function' || isFn(arg.ty);
}

function isFunctionOnlyConstructor(node) {
  return (node.type === 'ObjectConstructor' || node.type === 'ObjectLiteral') && node.args.length > 0 && node.args.every(isFunctionArg);
}

function createRustContext() {
  return {
    actorInfo: new Map(),
    actorFnNames: new Set(),
    publicFnNames: new Set(),
    constructorOverloads: new Map(),
    stateVarNames: new Set(),
    stateVarDecls: [],
    dependencyNames: new Set(),
    serviceNames: new Set(),
    remoteInstanceVars: new Set(),
    // Per-handler-body locals bound to dep constructor calls (set inside
    // genRustLocals; reset on each handler body so it doesn't leak).
    localInstanceVars: new Set(),
    // Set when at least one handler emits a function-body dep construction;
    // controls whether await_new_response is emitted in the actor impl.
    needsAwaitNew: false,
    childCounter: 0,
    lambdaHandlers: [],
    lambdaVarNames: new Set(),
    fnTempCounter: 0,
    childStatePrefix: '',
    // Active catch labels — outermost first. Each entry:
    //   { brevityName: '#label', rsLabel: 'lbl_label_<n>' }
    // LabelInvoke codegen emits `break '<rsLabel>;` for the matching entry.
    catchLabelStack: [],
    catchLabelCounter: 0,
  };
}

// A read of a cell of an actor a class is declared in (src/outer_reads.js), as a typed
// value (a ref read stays a Value).
function outerRead(expr) {
  // `$get` to the owner's name, by its wire token (bv_get_key in program.js).
  // A cell a class block inherits is read at its base (src/singleton_classes.js).
  const w = JSON.stringify(wireLabel(expr.name));
  // The parent it's from: a class with layers reads it at that one's.
  const at = layer(expr);
  const owner = at !== undefined ? `Some(${JSON.stringify(at)})` : 'None';
  const read = at !== undefined && expr.ctxCell && G.ctx.inBlock ? `(if self.bv_ctx_has(${w}) { self.bv_ctx_get(${w}) } else { self.bv_base_read_of(${w}, ${owner}) })`
    : at !== undefined ? `self.bv_base_read_of(${JSON.stringify(wireLabel(expr.name))}, ${owner})`
    : `self.outer_read(${levelOf(expr)}, ${JSON.stringify(wireLabel(expr.name))})`;
  // A ref read is a Value here, as a class's own cell is.
  if (expr.type === 'RefRead') return read;
  return `(${convertFromValue(read, expr.ty ?? G.ctx.outerTypes?.get(expr.name))})`;
}

// A cell's write of \`val\` (its Rust expression), of type \`t\`: a Tuple keeps its tags beside
// it (bv_cell_put_object).
function cellInsert(name, val, t) {
  // The value first: it may read the state, or call through \`self\`.
  if (isTupleTy(t)) return `{ let _o = (${val}).bv_object(); bv_cell_put_object(&mut self.state, "${stateKey(name)}", _o); }`;
  return `{ let _v = ${forceJsonWrap(toJsonValue(val, t))}; self.state.insert("${stateKey(name)}".to_string(), _v); }`;
}

function stateKey(name) {
  // Three disjoint user namespaces: bare → b_, @ → a_, # → h_.
  // Codegen-internal names use the __ prefix and bypass this function.
  let prefix, bare;
  if (typeof name === 'string' && name.startsWith('@')) {
    prefix = 'a_'; bare = name.slice(1);
  } else if (typeof name === 'string' && name.startsWith('#')) {
    prefix = 'h_'; bare = name.slice(1);
  } else {
    prefix = 'b_'; bare = name;
  }
  if (!G.ctx.childStatePrefix) return `${prefix}${bare}`;
  // Constructor params are shared with parent — don't apply child prefix
  if (G.ctx.childConstructorParams && G.ctx.childConstructorParams.has(name)) return `${prefix}${bare}`;
  return `${G.ctx.childStatePrefix}_${prefix}${bare}`;
}

// Helper: resolve storage target for set/insert — state vars use self.state, local refs use self.refs

function rsStore(name) {
  return G.ctx.stateVarNames.has(name) ? 'self.state' : 'self.refs';
}

function findRsAsClauseMatch(targetType, actorName) {
  if (!G.ctx.actorInfo.has(actorName)) return null;
  const info = G.ctx.actorInfo.get(actorName);
  if (!info.asClauses || info.asClauses.length === 0) return null;
  if (classNameOf(targetType) === actorName) return null;
  // `targetType` and each clause's are encoded.
  for (const clause of info.asClauses) {
    if (!clause.negated && clause.ty === targetType) return clause;
    if (clause.negated && clause.ty !== targetType) return clause;
  }
  return null;
}

function substituteCaptures(expr, captures) {
  if (!captures || captures.size === 0) return expr;
  if (expr.type === 'Identifier' && captures.has(expr.name)) {
    return { ...expr, name: captures.get(expr.name) };
  }
  if (expr.type === 'BinaryExpr') {
    return { ...expr, left: substituteCaptures(expr.left, captures), right: substituteCaptures(expr.right, captures) };
  }
  return expr;
}

function analyzeFunctions(body, mutableVars) {
  const fnDefs = new Map();
  const skipSet = new Set();
  const capturePoints = new Map();
  const objectFunctions = new Map();

  for (let i = 0; i < body.length; i++) {
    const s = body[i];

    // f = () { x }  OR  f : Function = |x| { ... }
    // Skip overload <</Function() — they don't create new function definitions
    if (s.type === 'Assign' && s.value.type === 'Function') {
      if (s.value.overloadMode === 'append' || s.value.emptyOverload) continue;
      // Skip if this function name has subsequent overload operators (<<) in the body
      const hasOverload = body.slice(i + 1).some(ss =>
        ss.type === 'Assign' &&
        ss.name === s.name &&
        ss.value?.type === 'Function' &&
        ss.value.overloadMode === 'append',
      );
      if (hasOverload) continue;
      fnDefs.set(s.name, { node: s.value, defIdx: i });
      skipSet.add(i);
    }

    // s = (fn: (x Integer) -> …) — a tuple of functions only, in parens or bare
    // (A bind with no type of a tuple binds it whole: notes/tuple-is-a-form-2026-12-07.md.)
    if ((holdsTuple(s) || (s.type === 'Assign' && !declaredBind(s))) && (s.value?.type === 'ObjectConstructor' || s.value?.type === 'ObjectLiteral')) {
      if (isFunctionOnlyConstructor(s.value)) {
        skipSet.add(i);
        const sc = new Map();
        for (const arg of s.value.args) {
          if (arg.type === 'Function' && arg.expr?.type === 'Identifier' && fnDefs.has(arg.expr.name)) {
            sc.set(arg.key, arg.expr.name);
          } else if (arg.expr?.type === 'Function') {
            // Inline Function in object — register directly
            const inlineName = `_sc_${s.name}_${arg.key}`;
            fnDefs.set(inlineName, { node: arg.expr, defIdx: i });
            sc.set(arg.key, inlineName);
          }
        }
        objectFunctions.set(s.name, sc);
      }
    }

    // DestructureAssign
    if (s.type === 'DestructureAssign') {
      // :fn = s (s is function-only Tuple)
      if (s.source.type === 'Identifier' && objectFunctions.has(s.source.name)) {
        skipSet.add(i);
        const sc = objectFunctions.get(s.source.name);
        for (const item of s.pattern) {
          if (item.named && item.name && sc.has(item.name)) {
            fnDefs.set(item.name, fnDefs.get(sc.get(item.name)));
          }
        }
      }
      // :fn = Tuple(fn: () { x } : Function) — inline function constructor
      if ((s.source.type === 'ObjectConstructor' || s.source.type === 'ObjectLiteral') && isFunctionOnlyConstructor(s.source)) {
        skipSet.add(i);
        for (const arg of s.source.args) {
          if (arg.expr?.type === 'Function') {
            for (const item of s.pattern) {
              const itemKey = item.named ? item.name : item.key;
              if (itemKey === arg.key) {
                fnDefs.set(item.name, { node: arg.expr, defIdx: i });
              }
            }
          }
        }
      }
    }
  }

  // Detect recursive fnDefs (body contains a call to itself)
  function containsSelfCall(node, fnName) {
    if (!node || typeof node !== 'object') return false;
    if (node.type === 'FunctionCallExpr' && node.callee?.name === fnName) return true;
    for (const key of Object.keys(node)) {
      if (key === 'type') continue;
      if (containsSelfCall(node[key], fnName)) return true;
    }
    return false;
  }
  for (const [name, info] of fnDefs) {
    // A lambda's value is its body, or its one expression (\`(k) : T -> … k(…)\`).
    info.recursive = containsSelfCall(info.node.body ?? info.node.expr, name);
  }

  // Compute capture points for mutable free variables
  for (const [name, info] of fnDefs) {
    // What it captures, as the front end settled it (src/captures.js).
    const freeVars = info.node.captures.map(c => c.name);
    const captures = new Map();
    for (const v of freeVars) {
      if (mutableVars.has(v)) {
        const capName = `_cap_${name}_${v}`;
        captures.set(v, capName);
        if (!capturePoints.has(info.defIdx)) capturePoints.set(info.defIdx, []);
        const t = rustNameTy({ binding: findBinding(info.node, v) });
        capturePoints.get(info.defIdx).push({ varName: v, capName, rustType: rustType(t) });
      }
    }
    info.captures = captures;
  }

  return { fnDefs, skipSet, capturePoints };
}

function findMutableVars(body) {
  const assigned = new Map();
  for (const s of body) {
    if (s.type === 'Assign') {
      assigned.set(s.name, (assigned.get(s.name) || 0) + 1);
    }
  }
  const mutable = new Set();
  for (const [name, count] of assigned) {
    if (count > 1) mutable.add(name);
  }
  return mutable;
}

function needsJsonWrap(expr) {
  return expr.type === 'FloatLiteral' || expr.type === 'DecimalLiteral' ||
         expr.type === 'StringLiteral' || expr.type === 'BoolLiteral' ||
         expr.type === 'BinaryExpr' || expr.type === 'Identifier';
}

function convertBranchExpr(raw, expr, targetType, brevityType) {
  // A branch that names a local takes a copy: the local is still read after the \`if\`.
  if (expr.type === 'Identifier' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(raw) && targetType !== 'Value') return `${raw}.clone()`;
  // A tuple, made a Value with its layout beside it (bv_tuple_value), so it's split again as it was.
  if (targetType === 'Value' && isTupleTy(brevityType)) return `bv_tuple_value(&(${raw}).bv_object())`;
  // A literal widened to a Float (a Decimal one into \`Integer | Float\`) is made a Value as a Float is.
  if (targetType === 'Value' && brevityType === 'Float' && /Literal$/.test(expr.type)) return toJsonValue(raw, 'Float');
  if (targetType === 'Value' && expr.type === 'IntLiteral') return intToValue(raw);
  if (targetType === 'Value' && expr.type === 'DecimalLiteral') return toJsonValue(raw, 'Decimal');
  // A local of a known type, made a Value as its type is.
  if (targetType === 'Value' && expr.type === 'Identifier' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(raw) && typeof brevityType === 'string' && brevityType !== 'Anything') return toJsonValue(raw, brevityType);
  if (targetType === 'Value' && needsJsonWrap(expr)) return `json!(${raw})`;
  if (targetType === 'Value') return raw.startsWith('Value::') || raw.startsWith('json!(') || raw.startsWith('bv_val(') ? raw : `bv_val(${raw})`;
  if (targetType === 'String' && expr.type === 'StringLiteral') return `${raw}.to_string()`;
  // StateVar/RefRead return Value, as \`a ?? b\` does, and so does a branch read as one (a
  // cell's): convert to target type.
  if ((raw.startsWith('bv_val(') || givesValue(expr) || (expr.type === 'FunctionCallExpr' && expr.callee?.type === 'Identifier' && G.ctx.actorFnNames.has(expr.callee.name))) && targetType && targetType !== 'Value') {
    const brevityType = (targetType === 'i64' || targetType === INT_TYPE) ? 'Integer' : targetType === 'f64' ? 'Float' : targetType === 'String' ? 'Text' : targetType === 'bool' ? 'Boolean' : null;
    if (brevityType) return convertFromValue(raw, brevityType);
  }
  return raw;
}

function isBoolExpr(expr) {
  if (expr.type === 'BoolLiteral') return true;
  if (expr.type === 'BinaryExpr') {
    const cmpOps = ['===', '!==', '==', '!=', '>', '<', '>=', '<='];
    return cmpOps.includes(expr.op);
  }
  return false;
}

function forceJsonWrap(expr, brevityType) {
  // Always wrap native Rust values into serde_json::Value for Tuple fields
  if (expr === 'Value::Null' || expr.startsWith('json!(') || isIntValue(expr) || isDecValue(expr) || expr.startsWith('Value::') || expr.startsWith('bv_val(')) return expr;
  if (brevityType === 'Integer') return intToValue(expr);
  if (brevityType === 'Decimal') return decToValue(expr);
  // Detect BigInt expressions by their shape
  if (expr.startsWith('BigInt::from(') || expr.startsWith('(&') || expr.startsWith('bv_pow(') || expr.startsWith('bv_to_bigint(')) return intToValue(expr);
  // Detect BvDecimal expressions
  if (expr.startsWith('BvDecimal::') || expr.startsWith('bv_dec_op(') || expr.startsWith('bv_dec_pow(') || expr.startsWith('bv_to_decimal(')) return decToValue(expr);
  // Use bv_val() for any expression that might be BigInt at runtime
  return `bv_val(${expr})`;
}

function needsObject(actor) {
  const _isPublic = f => f.name && (f.name.startsWith('@') || f.name === 'set' || f.name === 'update' || f.name.startsWith('set@') || f.name.startsWith('subscribe@') || f.name.startsWith('new@') || f.name === 'new');
  const privateFns = actor.functions.filter(f => !_isPublic(f));
  const publicFns = actor.functions.filter(_isPublic);
  if (privateFns.length > 0) return true;
  for (const h of publicFns) {
    if (h.params.some(p => p.positional && !p.rest)) return true;
    if (h.params.some(p => p.rest)) return true;
    for (const s of h.body) {
      if (s.type === 'DestructureAssign') return true;
      if (s.type === 'Assign' && ['IndexExpr', 'Function', 'ObjectConstructor', 'ObjectLiteral', 'FunctionCallExpr'].includes(s.value.type)) return true;
      if (holdsTuple(s)) return true;
    }
  }
  return false;
}

function fnReturnsFunction(fn) {
  const reply = fn.body.find(s => s.type === 'Reply');
  if (!reply) return false;
  return reply.fields.some(f => f.ty === 'Function' || isFn(f.ty));
}

// A function value given to the actor may be another actor's: a call through it waits for
// that actor's reply (bv_call_fn).
const isFnTy = (t) => t === 'Function' || (Array.isArray(t) && t[0] === '%f');
const takesFnValues = (actor) => (actor.functions || []).some(f => (f.params || []).some(p => isFnTy(p.ty)))
  || (actor.stateVarDecls || []).some(d => isFnTy(d.ty));

function needsDotCallAwait(actor) {
  if (takesFnValues(actor)) return true;
  // A constructor block's local bound from a send waits for its reply.
  if ((actor.initBody || []).some(s => s.type === 'Assign' && s.value?.type === 'DotCallExpr')) return true;
  // Only need stdin-based await for non-child DotCallExpr
  return actor.functions.filter(f => f.name && (f.name.startsWith('@') || f.name === 'set' || f.name === 'update')).some(h => h.body.some(s => {
    if (s.type !== 'DestructureAssign' || s.source.type !== 'DotCallExpr') return false;
    const obj = s.source.object;
    if (obj.type === 'FunctionCallExpr' && obj.callee?.type === 'Identifier' && G.ctx.actorInfo.has(obj.callee.name)) return false;
    return true;
  }));
}

// Every class construction is its own actor with its own state: a class
// gets a per-instance state pool (HashMaps keyed by an instance id). The file
// actor is never constructed by a parent; it needs a self-pool only when it
// refers to Self (classRefersToSelf).
function classNeedsSpawnedInstances(actor) {
  return !!actor;
}

// A class refers to Self when an @-cell or param is typed with `Self` or it
// makes a recursive Self() call.
function classRefersToSelf(actor) {
  if (!actor) return false;
  // `class` in a type is an actor of the class it's in: its own instance.
  const own = (t) => (typeof t === 'string' ? classNameOf(t) === actor.name && t.includes(':')
    : Array.isArray(t) ? t.some(own) : t !== null && typeof t === 'object' && Object.values(t).some(own));
  for (const p of (actor.initParams || [])) {
    if (own(p.ty)) return true;
  }
  const decls = [
    ...(actor.constructorBody || []),
    ...(actor.stateVarDecls || []),
    ...(actor.initBody || []),
  ];
  for (const d of decls) {
    if ((d.type === 'RefDecl' || d.type === 'Assign') && bindTy(d) !== undefined) {
      if (members(bindTy(d)).some(m => typeof m === 'string' && own(m))) return true;
    }
  }
  function bodyHasSelfCall(body) {
    if (!Array.isArray(body)) return false;
    for (const node of body) {
      if (!node || typeof node !== 'object') continue;
      if (node.type === 'FunctionCallExpr' && node.callee?.type === 'Identifier' && node.callee.name === 'class') return true;
      for (const key of Object.keys(node)) {
        const v = node[key];
        if (Array.isArray(v) && bodyHasSelfCall(v)) return true;
        if (v && typeof v === 'object' && !Array.isArray(v) && bodyHasSelfCall([v])) return true;
      }
    }
    return false;
  }
  for (const fn of actor.functions || []) {
    if (bodyHasSelfCall(fn.body)) return true;
  }
  return false;
}

export {
  TYPE_MEMBER_OF_FN, TAG_MATCHES_FN, MATCH_TYPES_FN, MATCH_TYPES_POSITIONAL_FN, RUST_OBJECT_PREAMBLE, RUST_WIRE_HELPERS, BV_TY_OF_FN,
  RUST_KEYWORDS, outerRead, scopeNames, inferLiteralType, rustIdent, mintRustSsa, rustSsaResolve, rustType, convertFromValue, toJsonValue, holdAsValue, resolveVarExpr, isFunctionArg, isFunctionOnlyConstructor, createRustContext, rsStore, stateKey, cellInsert, findRsAsClauseMatch, substituteCaptures, analyzeFunctions, findMutableVars, needsJsonWrap, convertBranchExpr, isBoolExpr, forceJsonWrap, needsObject, fnReturnsFunction, needsDotCallAwait, classNeedsSpawnedInstances, classRefersToSelf,
};
