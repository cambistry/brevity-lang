// types.js — Pure helpers and type utilities for Rust codegen
import { INT_TYPE, intFromValue, intToValue, isIntValue } from './int_repr.js';
import { DEC_TYPE, decFromValue, decToValue, isDecValue } from './dec_repr.js';
import { inferType, instanceValueType } from '../../type_infer.js';
import { isDynamicTy, tyMembers, wireTypes } from '../ty_tags.js';
import { wireLabel } from '../wire_labels.js';
import { isFn, members, isList, listElement, isInstance } from '../../type_enc.js';
import { typeTag, typeText, envTypeOf, classNameOf } from '../enc_names.js';

// The Rust generator reads encoded types (src/type_enc.js): a type env maps a name
// to its encoded type, and `typeDecls` keys a declared type by its address. A
// scalar's encoding is its name, so `rustType('Integer')` reads one as before.
const TYPE_MEMBER_OF_FN = `fn type_member_of(actual: &str, expected: &str) -> bool {
    if actual == expected { return true; }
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
        return expected.split('|').any(|m| {
            let m = m.trim();
            m == actual || an.map(|a| bv_source_key(m) == Some(a)).unwrap_or(false)
        });
    }
    false
}`;

// A tag against a param's type. Anything takes any tag, including a List's.
const TAG_MATCHES_FN = `fn tag_matches(tag: &Value, expected: &str) -> bool {
    if expected == "Anything" { return true; }
    // A function is tagged with its signature (["%f", sig]): the same one, or any for Function.
    if tag.get(0).and_then(|h| h.as_str()) == Some("%f") {
        return expected == "Function" || serde_json::from_str::<Value>(expected).map(|e| &e == tag).unwrap_or(false);
    }
    // A tagged form or a shape, as its JSON text (notes/opre-tagged-forms-2026-11-24.md).
    if expected.starts_with('[') {
        return serde_json::from_str::<Value>(expected).map(|e| tag_fits(tag, &e)).unwrap_or(false);
    }
    // A Tuple is tagged with its shape: its entries' tags, or its named ones' alone.
    if expected == "Tuple" && (tag.is_object() || (tag.is_array() && !bv_is_tagged(tag))) { return true; }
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
                Some(ts) if bv_is_tagged(tag) => ts.len() == 3 && ts[0] == "%t" && tag_fits(&ts[1], &es[1]) && entries_fit(&ts[2], &es[2]),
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
    let ty = match message.get("ty") {
        Some(v) => v,
        None => return pairs.is_empty(),
    };
    let arr = match ty.as_array() {
        Some(a) => a,
        None => return pairs.is_empty(),
    };
    if arr.is_empty() {
        return pairs.is_empty();
    }
    let types_obj = &arr[0];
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
    let ty = match message.get("ty") {
        Some(v) => v,
        None => return pos_types.is_empty() && named_types.is_empty(),
    };
    let arr = match ty.as_array() {
        Some(a) => a,
        None => return pos_types.is_empty() && named_types.is_empty(),
    };
    if arr.is_empty() {
        return pos_types.is_empty() && named_types.is_empty();
    }
    // An all-named call's tags are the named map alone: no positionals.
    let named_only: Vec<Value>;
    let types_arr = match arr[0].as_array() {
        Some(a) => a,
        None if arr[0].is_object() => { named_only = vec![arr[0].clone()]; &named_only }
        None => return false,
    };
    let has_named_map = !named_types.is_empty() && types_arr.last().map(|v| v.is_object()).unwrap_or(false);
    let named_offset = if has_named_map { 1 } else { 0 };
    let actual_pos_count = types_arr.len().saturating_sub(named_offset);
    if actual_pos_count < min_pos || actual_pos_count > pos_types.len() {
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
#[derive(Clone)]
struct BvObject {
    positional: Vec<Value>,
    named: BvNamed,
}

// A Tuple's named fields: pairs sorted by name, the names unique (notes/object-model-2026-12-02.md).
// A name written in the source is borrowed, not copied.
type BvName = std::borrow::Cow<'static, str>;
#[allow(dead_code)]
#[derive(Clone, Default)]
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
    // Values of a known shape: the last is the named ones exactly when \`named\`.
    #[allow(dead_code)]
    fn shaped(payload: &Value, named: bool) -> Self {
        match payload.as_array() {
            Some(arr) if named && !arr.is_empty() && arr[arr.len() - 1].is_object() =>
                BvObject { positional: arr[..arr.len() - 1].to_vec(), named: BvNamed::of(arr.last()) },
            _ => BvObject::pack(payload),
        }
    }
    fn pack(payload: &Value) -> Self {
        if payload.is_null() {
            return BvObject::empty();
        }
        // A Tuple held as a Value, its layout beside it (bv_tuple_value): split by it.
        if let (Some(e), Some(t)) = (payload.get("%tuple"), payload.get("%ty")) {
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
        "Integer" => v.is_i64() || v.is_u64(),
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

// Opre addresses as tokens (src/codegen/opre_tokens.js; see
// notes/opre-colon-separator-2026-11-14.md). Colon-separated, a token quoted
// with '…' only when it must be ('' is one '); a leading `:` is self, making the
// address relative to its sender. In a token list, self is None.
//
// bv_op_key: the arm key of a received op. An intrinsic (`$set`) names its
// target by the last token of `to`, and the key is the pair: "$set val". The
// token is the wire name (`val`, `~val`, `#val`). Any other op is its own key.
const RUST_WIRE_HELPERS = `// Text is plain in a program. On the wire a literal #< is \\#< and a literal \\ is \\\\
// (notes/opre-text-and-addresses-2026-11-27.md): a value tagged Text is escaped going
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
#[allow(dead_code)]
fn bv_text_map(v: &Value, tag: &Value, f: &dyn Fn(&str) -> String) -> Value {
    match (v, tag) {
        (Value::String(s), Value::String(t)) if t == "Text" => Value::String(f(s)),
        // A List's tag: ["%t", "List", [el]].
        (Value::Array(a), Value::Array(ts)) if ts.len() == 3 && ts[0] == "%t" && ts[1] == "List" => {
            let el = ts[2].get(0).cloned().unwrap_or(Value::Null);
            Value::Array(a.iter().map(|x| bv_text_map(x, &el, f)).collect())
        }
        // An optional Text, or a union holding Text: a string there is the Text.
        (Value::Null, _) => Value::Null,
        (_, Value::Array(ts)) if ts.len() == 2 && ts[0] == "%opt" => bv_text_map(v, &ts[1], f),
        (Value::String(s), Value::Array(ts)) if ts.first() == Some(&json!("%or")) && ts.iter().any(|t| t == "Text") => Value::String(f(s)),
        (_, Value::Array(ts)) if ts.first().and_then(|h| h.as_str()).map(|h| h.starts_with('%')).unwrap_or(false) => v.clone(),
        // A typed value in its wire form, its positionals and named object: each field by its type.
        // One of a type of one positional field, with no named part, is that field's value.
        (_, Value::String(t)) if !v.is_object() => {
            let Some(key) = bv_type_name(t) else { return v.clone() };
            let (Some(fs), Some(Value::Array(tys))) = (bv_type_fields(key), bv_type_tys(key)) else { return v.clone() };
            let pos = bv_pos(fs);
            if pos == 1 && !bv_type_tuple(v, fs.len()) { return tys.first().map_or_else(|| v.clone(), |t| bv_text_map(v, t, f)); }
            let Value::Array(a) = v else { return v.clone() };
            let (vals, named) = bv_wire_split(a, pos, fs.len());
            let mut out: Vec<Value> = vals.iter().enumerate().map(|(i, x)| match tys.get(i) { Some(t) => bv_text_map(x, t, f), None => x.clone() }).collect();
            if let Some(m) = named {
                let tm: Map<String, Value> = fs.iter().zip(tys.iter()).skip(pos).map(|(k, t)| (k.to_string(), t.clone())).collect();
                out.push(bv_text_map(&Value::Object(m.clone()), &Value::Object(tm), f));
            }
            Value::Array(out)
        }
        (Value::Array(a), Value::Array(ts)) => Value::Array(a.iter().enumerate().map(|(i, x)| match ts.get(i) { Some(t) => bv_text_map(x, t, f), None => x.clone() }).collect()),
        (Value::Object(m), Value::Object(tm)) => Value::Object(m.iter().map(|(k, x)| (k.clone(), match tm.get(k) { Some(t) => bv_text_map(x, t, f), None => x.clone() })).collect()),
        _ => v.clone(),
    }
}
#[allow(dead_code)]
fn bv_text_out(v: &Value, tag: &Option<Value>) -> Value { match tag { Some(t) => bv_text_map(v, t, &bv_text_esc), None => v.clone() } }
// A tuple of one positional value and no named part is that value on the wire: an op's lone
// arg and a reply's one value, each with its tag alone in ty
// (notes/opre-one-slot-tuple-2026-12-09.md). Inside, tuples are lists: a message is collapsed as
// it leaves (bv_opre_out) and bracketed again as it arrives (bv_opre_in).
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
// A one-slot tuple: one positional value and no named part. One empty List stays bracketed, as []
// is the tuple of nothing.
#[allow(dead_code)]
fn bv_one_slot(v: &Value) -> bool { v.as_array().is_some_and(|a| a.len() == 1 && !a[0].is_object() && !a[0].as_array().is_some_and(|x| x.is_empty())) }
#[allow(dead_code)]
fn bv_opre_out(mut m: Value) -> Value {
    if let Some(obj) = m.as_object_mut() {
        // Each arg tuple before its op's name; ty holds one entry per arg tuple.
        if let Some(Value::Array(mut op)) = obj.get("op").cloned() {
            if op.len() > 1 && op[..op.len() - 1].iter().any(bv_one_slot) {
                let mut ty = obj.get("ty").cloned();
                let mut j = 0;
                for i in 0..op.len() - 1 {
                    if !op[i].is_array() { continue; }
                    if bv_one_slot(&op[i]) {
                        op[i] = op[i][0].clone();
                        if let Some(Value::Array(t)) = ty.as_mut() {
                            if let Some(Value::Array(tj)) = t.get(j).cloned() { if tj.len() == 1 { t[j] = tj[0].clone(); } }
                        }
                    }
                    j += 1;
                }
                obj.insert("op".to_string(), Value::Array(op));
                if let Some(t) = ty { obj.insert("ty".to_string(), t); }
            }
        }
        if let Some(re) = obj.get("re").cloned() {
            if bv_one_slot(&re) {
                obj.insert("re".to_string(), re[0].clone());
                if let Some(Value::Array(t)) = obj.get("ty").cloned() { if t.len() == 1 { obj.insert("ty".to_string(), t[0].clone()); } }
            }
        }
        // A test's message is one too.
        if let Some(t) = obj.get("test").cloned() { if t.is_object() { obj.insert("test".to_string(), bv_opre_out(t)); } }
    }
    m
}
// The message bracketed as the program holds it, or None when it is malformed: a bracketed
// one-slot tuple, which is invalid Opre. An arg with no tag is bracketed by its value alone, a
// list taken for a tuple (and an untagged arg is the actor's to refuse); $as's type travels bare.
#[allow(dead_code)]
fn bv_opre_in(mut m: Value) -> Option<Value> {
    if let Some(obj) = m.as_object_mut() {
        if let Some(Value::Array(mut op)) = obj.get("op").cloned() {
            if op.len() > 1 && op.last().and_then(|v| v.as_str()) != Some("$as") {
                let mut ty = obj.get("ty").cloned();
                for i in 0..op.len() - 1 {
                    let t = ty.as_ref().and_then(|t| t.as_array()).and_then(|a| a.get(i)).cloned();
                    match t {
                        Some(t) if bv_lone_tag(&t) => {
                            op[i] = json!([op[i].clone()]);
                            if let Some(Value::Array(a)) = ty.as_mut() { a[i] = json!([t]); }
                        }
                        _ if bv_one_slot(&op[i]) => return None,
                        None if !op[i].is_array() && !op[i].is_object() => { op[i] = json!([op[i].clone()]); }
                        _ => {}
                    }
                }
                obj.insert("op".to_string(), Value::Array(op));
                if let Some(t) = ty { obj.insert("ty".to_string(), t); }
            }
        }
        if let Some(re) = obj.get("re").cloned() {
            let ty = obj.get("ty").cloned();
            if !re.is_array() || ty.as_ref().is_some_and(bv_lone_tag) {
                obj.insert("re".to_string(), json!([re]));
                if let Some(t) = ty { obj.insert("ty".to_string(), json!([t])); }
            } else if bv_one_slot(&re) {
                return None;
            }
        }
        if let Some(t) = obj.get("test").cloned() {
            if t.is_object() { obj.insert("test".to_string(), bv_opre_in(t)?); }
        }
    }
    Some(m)
}
// A message refused as it arrives, as the actor refuses one: a request's args an object (bad_op),
// a reply's re no list.
#[allow(dead_code)]
fn bv_opre_refused(mut m: Value) -> Value {
    if let Some(obj) = m.as_object_mut() {
        match obj.get("op").cloned() {
            Some(Value::Array(op)) if op.len() > 1 => {
                let mut op = op;
                op[0] = json!({});
                obj.insert("op".to_string(), Value::Array(op));
            }
            Some(_) => {}
            None => { obj.insert("re".to_string(), Value::Null); }
        }
        if let Some(t) = obj.get("test").cloned() { obj.insert("test".to_string(), bv_opre_refused(t)); }
    }
    m
}
// A message off the wire: bracketed, then its reply's re, and its request's args, by their ty.
#[allow(dead_code)]
fn bv_text_in_msg(m: Value) -> Value {
    let mut m = match bv_opre_in(m.clone()) { Some(m) => m, None => return bv_opre_refused(m) };
    let ty = m.get("ty").cloned();
    if let (Some(ty), Some(obj)) = (ty, m.as_object_mut()) {
        if let Some(re) = obj.get("re").cloned() { obj.insert("re".to_string(), bv_text_map(&re, &ty, &bv_text_unesc)); }
        if let Some(Value::Array(op)) = obj.get("op").cloned() {
            if op.len() > 1 {
                if let Some(ta) = ty.get(0) {
                    let mut op2 = op.clone();
                    op2[0] = bv_text_map(&op[0], ta, &bv_text_unesc);
                    obj.insert("op".to_string(), Value::Array(op2));
                }
            }
        }
    }
    m
}
#[allow(dead_code)]
fn bv_opre_split(address: &str) -> Vec<Option<String>> {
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
fn bv_opre_quote(token: &str) -> String {
    if token.is_empty() || token.contains(':') || token.starts_with('\\'') {
        format!("'{}'", token.replace('\\'', "''"))
    } else {
        token.to_string()
    }
}

#[allow(dead_code)]
fn bv_opre_is_relative(address: &str) -> bool { address.starts_with(':') }

// A relative address as its sender's parent sees it, from child "name":
// ":x" → ":name:x", ":" → ":name". Any other address is unchanged.
#[allow(dead_code)]
fn bv_opre_under(address: &str, name: &str) -> String {
    if !bv_opre_is_relative(address) { address.to_string() }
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
                    if closed { out.push_str(&bv_opre_under(&inner, name)); out.push('>'); } else { out.push_str(&inner); }
                    continue;
                }
                out.push(c);
            }
            Value::String(out)
        }
        Value::Array(a) => Value::Array(a.iter().map(|x| bv_under_payload(x, name)).collect()),
        Value::Object(m) => Value::Object(m.iter().map(|(k, x)| (k.clone(), bv_under_payload(x, name))).collect()),
        _ => v.clone(),
    }
}

// The tokens of a received "to" that name something inside us: what reaches
// us is relative to us (":Box:1" or "Box:1", bracketed or not).
#[allow(dead_code)]
fn bv_local_tokens(to: &str) -> Vec<String> {
    let inner = if to.starts_with("#<") && to.ends_with('>') { &to[2..to.len() - 1] } else { to };
    bv_opre_split(inner).into_iter().flatten().collect()
}


// The address a value holds, for a to: without the brackets that mark it as
// an address in a payload (a self-return's reply).
#[allow(dead_code)]
fn bv_addr_to(v: &str) -> String {
    v.strip_prefix("#<").and_then(|t| t.strip_suffix('>')).unwrap_or(v).to_string()
}

// A received message is malformed when its \`to\` or \`from\` holds an address
// value's \`#<…>\`, or any of its \`ty\` tags does: those fields are bare.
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
    bracketed(msg.get("to")) || bracketed(msg.get("from")) || msg.get("ty").is_some_and(any_tag)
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

// A named-only arg list off the wire, \`[{k: v}]\`, and its tags \`[[{k: t}]]\`, in
// the form a handler reads in process: the fields alone, \`{k: v}\` and \`[{k: t}]\`.
#[allow(dead_code)]
fn bv_named_only(v: &Value) -> Option<Value> {
    match v.as_array() {
        Some(a) if a.len() == 1 && a[0].is_object() => Some(a[0].clone()),
        _ => None,
    }
}

#[allow(dead_code)]
fn bv_inbound(message: &Value) -> Value {
    let mut m = message.clone();
    if let Some(Value::Array(op)) = m.get_mut("op") {
        if op.len() > 1 { if let Some(f) = bv_named_only(&op[0]) { op[0] = f; } }
    }
    if let Some(Value::Array(ty)) = m.get_mut("ty") {
        if !ty.is_empty() { if let Some(f) = bv_named_only(&ty[0]) { ty[0] = f; } }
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
        Value::Array(a) => (a.last()?.as_str()?, if a.len() > 1 { a[0].as_array().cloned().unwrap_or_default() } else { Vec::new() }),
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
        out.insert("ty".to_string(), json!([["Text"]]));
        out.insert("to".to_string(), json!(format!(":{}", entry)));
        out.insert("_entry_to".to_string(), m.get("to")?.clone());
        out.insert("_entry".to_string(), json!(name));
        return Some(Value::Object(out));
    }
    // \`$unsub\`: the end of that subscription, the one at this key.
    if name == "$unsub" {
        out.insert("to".to_string(), json!(format!(":{}", entry)));
        out.insert("_key".to_string(), json!(key));
        out.insert("_entry_to".to_string(), m.get("to")?.clone());
        out.insert("_entry".to_string(), json!(name));
        return Some(Value::Object(out));
    }
    let mut all = vec![json!(key)];
    all.extend(args);
    out.insert("op".to_string(), json!([Value::Array(all), entry]));
    let tys = match m.get("ty") { Some(Value::Array(t)) => t.first().and_then(|x| x.as_array()).cloned().unwrap_or_default(), _ => Vec::new() };
    let mut ty = vec![json!("Text")];
    ty.extend(tys);
    out.insert("ty".to_string(), json!([Value::Array(ty)]));
    out.insert("_entry".to_string(), json!(name));
    Some(Value::Object(out))
}`;

// The tag for a value whose slot is declared as a union or `Anything`: the member
// the value is, else the value's own kind (a list: each element's). `m` is
// (kind, tag) pairs; "*" is a member taken when no other matches.
const BV_TY_OF_FN = `// A tag carried as text: a tagged form's is its JSON text (notes/opre-tagged-forms-2026-11-24.md).
#[allow(dead_code)]
fn bv_tag_value(t: &str) -> Value { if t.starts_with('[') { serde_json::from_str(t).unwrap_or(Value::Null) } else { json!(t) } }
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
fn bv_tuple_value(o: &BvObject) -> Value { json!({"%tuple": o.splat(), "%ty": o.ty()}) }
#[allow(dead_code)]
fn bv_untuple(v: Value) -> Value {
    match v {
        Value::Object(m) if m.contains_key("%tuple") && m.contains_key("%ty") => bv_untuple(m.get("%tuple").cloned().unwrap_or(Value::Null)),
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
#[allow(dead_code)]
fn bv_ty_of(v: &Value, m: &[(&str, &str)]) -> Value {
    // A Tuple held as a Value: its values' tags, laid out as it is (bv_tuple_value).
    if let (Some(_), Some(t)) = (v.get("%tuple"), v.get("%ty")) { return t.clone(); }
    let k = bv_as_kind(v);
    let pick = |kind: &str| m.iter().find(|e| e.0 == kind);
    let hit = pick(k.as_str())
        .or_else(|| if k == "Integer" { pick("Float").or_else(|| pick("Decimal")) } else { None })
        .or_else(|| if k == "null" { pick("List") } else { None })
        // A type's value already in its wire form is a list: when the union's one member besides
        // null is a type, that's what the value is (\`T | null\`, as \`List.find\` gives). An
        // \`Anything\` slot holds every type and no null: a List there is a List.
        .or_else(|| {
            let types: Vec<&(&str, &str)> = m.iter().filter(|e| e.0 != "null").collect();
            if k == "List" && types.len() == 1 && types[0].0.starts_with(':') && pick("null").is_some() { Some(types[0]) } else { None }
        })
        .or_else(|| pick("*"));
    if let Some(e) = hit { return bv_tag_value(e.1); }
    match v {
        // A List carries the List form, never its elements' tags alone: a plain list of tags is a
        // tuple's (notes/opre-one-slot-tuple-2026-12-09.md). Its element tag is the one its
        // elements share, a union of the ones present, or \`Anything\` for none.
        Value::Array(a) => {
            let el: Vec<(&str, &str)> = m.iter().filter(|e| e.0 != "List").cloned().collect();
            let mut tags: Vec<Value> = Vec::new();
            for x in a { let t = bv_ty_of(x, &el); if !tags.contains(&t) { tags.push(t); } }
            let el_tag = match tags.len() { 0 => json!("Anything"), 1 => tags.remove(0), _ => { tags.insert(0, json!("%or")); Value::Array(tags) } };
            json!(["%t", "List", [el_tag]])
        }
        Value::Object(o) if o.contains_key("__type") => json!(k),
        _ => json!(k),
    }
}
// The tags of a Tuple's reply, splatted: each value's own, as it was made. A Tuple
// annotation hides its fields' types from the compiler; the values keep theirs.
#[allow(dead_code)]
fn bv_splat_values_ty(re: &Value) -> Option<Value> {
    let named = |o: &serde_json::Map<String, Value>| Value::Object(o.iter().map(|(k, v)| (k.clone(), bv_ty_of(v, &[]))).collect());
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
    BvObject::args(v, message.get("ty").and_then(|t| t.get(0)).and_then(|t| t.get(at)), false)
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
export function markPrecomputed(node, code, isValue = false) {
  node._precomputed = code;
  if (isValue) node._precomputedValue = true;
  G.precomputeMarks?.push(node);
}

export function withPrecomputeScope(gen) {
  const saved = G.precomputeMarks;
  const marks = G.precomputeMarks = [];
  try {
    return gen();
  } finally {
    for (const n of marks) { delete n._precomputed; delete n._precomputedValue; }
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

// The runtime tag of `valueExpr` (a Value), whose declared type `t` is a union or
// `Anything`. Parenthesized so it sits in a `json!` as one expression.
export function rustTyOf(t, valueExpr) {
  const members = tyMembers(t, rustTypeTag, G.ctx.typeDecls)
    .map(([k, tag]) => `(${JSON.stringify(k)}, ${JSON.stringify(typeof tag === 'string' ? tag : JSON.stringify(tag))})`).join(', ');
  return `(bv_ty_of(&${valueExpr}, &[${members}]))`;
}

// A slot's tag for a `json!`: the declared type's when it is one, else the value's
// at runtime (`valueExpr`, or no tag when there is nothing safe to read).
// A call arg's tag: a Tuple's is its shape (bv_object_ty), read from its value.
export function rustArgTag(t, valueExpr) {
  return rustSlotTag(t, valueExpr);
}

export function rustSlotTag(t, valueExpr) {
  // A Tuple is tagged with its shape, its entries' tags, never a name (notes/tuple-2026-12-06.md).
  if (t === 'Tuple' && valueExpr) return `bv_object_ty(&${valueExpr})`;
  if (!isDynamicTy(t)) { const tag = rustTypeTag(t); return tag ? JSON.stringify(tag) : 'null'; }
  return valueExpr ? rustTyOf(t, valueExpr) : 'null';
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
  return `{ let _w: Value = ${valueExpr}; match _w.get("__type").and_then(|t| t.as_str()) { ${arms} _ => _w.clone() } }`;
}

// A scope's names and their encoded types. A param with no type is in scope, untyped; a rest
// param is the args whole, a Tuple.
function buildTypeEnv(params, body) {
  const env = new Map();
  const known = (t) => t !== undefined;
  for (const p of params) {
    if (p.name) env.set(p.name, p.rest ? 'Tuple' : envTypeOf(p));
  }
  for (const s of body) {
    if (s.type === 'TypedAssign') env.set(s.name, s.typeNameEnc);
    // A local bound to an actor: one it makes, or a call or an \`if\` gives (\`c = mk()\`).
    if (s.type === 'Assign' && typeof s.name === 'string' && instanceValueType(s.value, isInstance, env)) env.set(s.name, instanceValueType(s.value, isInstance, env));
    if (s.type === 'DestructureAssign') {
      // Typed-value source: propagate each field's declared type from the
      // type registry to the destructured local.
      const src = s.source;
      let srcType;
      if (src?.type === 'TypeConstruction') srcType = src.typeNameEnc;
      else if (src?.type === 'Identifier' && env.has(src.name)) srcType = env.get(src.name);
      // A cell of the actor: its declared type.
      else if ((src?.type === 'Identifier' || src?.type === 'RefRead') && G.ctx?.stateVarNames?.has(src.name)) srcType = G.ctx.stateVarDecls?.find(d => d.name === src.name)?.typeNameEnc;
      const srcDecl = G.ctx?.typeDecls && known(srcType) ? G.ctx.typeDecls.get(srcType) ?? null : null;
      for (const item of s.pattern) {
        if (item.discard) continue;
        let t = item.typeEnc;
        if (!known(t) && srcDecl) {
          const fields = srcDecl.fields || [];
          let field;
          if (item.named) field = fields.find(f => f.name === item.name);
          else if (item.key !== undefined) field = fields.find(f => f.name === item.key);
          else if (item.positional) field = fields[item.idx];
          // Skip propagation for optional fields — keep the local as
          // Value so `??` / `(expr)?` see absence.
          if (known(field?.paramTypeEnc) && !(field.optional && field.defaultValue === undefined)) t = field.paramTypeEnc;
        }
        // Infer type from ObjectConstructor source if pattern lacks type
        if (!known(t) && s.source.type === 'ObjectConstructor') {
          if (item.positional) {
            const srcArg = s.source.args.filter(a => a.positional)[item.idx];
            if (srcArg) t = srcArg.typeEnc;
          } else if (item.named) {
            const srcArg = s.source.args.find(a => a.key === item.name);
            if (srcArg) t = srcArg.typeEnc;
          }
        }
        if (item.name) env.set(item.name, t);
      }
    }
    if (s.type === 'Assign') {
      if (s.value?.type === 'Function') {
        env.set(s.name, 'Function');
      } else {
        const inferred = inferLiteralType(s.value) ?? inferType(s.value, env);
        if (known(inferred)) env.set(s.name, inferred);
      }
    }
    if (s.type === 'RefDecl' && s.name) {
      const rt = s.typeNameEnc ?? inferLiteralType(s.value);
      if (known(rt)) env.set(s.name, rt);
    }
    if (s.type === 'BareTypeDecl' && s.name && known(s.typeNameEnc)) env.set(s.name, s.typeNameEnc);
    if (s.type === 'ListDestructure') {
      // An item with no type of its own takes the list's: its element, or (\`...t\`) the list.
      const list = s.source?.type === 'Identifier' || s.source?.type === 'RefRead' ? env.get(s.source.name) : undefined;
      for (const item of s.pattern) {
        if (item.discard || !item.name) continue;
        if (known(item.typeEnc)) env.set(item.name, item.typeEnc);
        else if (isList(list)) env.set(item.name, item.rest ? list : listElement(list));
      }
    }
  }
  return env;
}

// A literal's encoded type; undefined for anything else.
function inferLiteralType(expr) {
  switch (expr?.type) {
    case 'IntLiteral': return 'Integer';
    case 'StringLiteral': return 'Text';
    case 'DecimalLiteral': return 'Decimal';
    case 'FloatLiteral': return 'Float';
    case 'BoolLiteral': return 'Boolean';
    case 'NullLiteral': return null;
    case 'TypeConstruction': return expr.typeNameEnc;
    case 'PresenceCheck': return 'Boolean';
    default: return undefined;
  }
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
  if (brevityType === 'Blob') return 'String';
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
  if (brevityType === 'Blob') return `${expr}.as_str().unwrap_or("").to_string()`;
  if (brevityType === 'Decimal') return decFromValue(expr);
  if (brevityType === 'Float') return `${expr}.as_f64().unwrap_or(0.0)`;
  if (brevityType === 'Boolean') return `${expr}.as_bool().unwrap_or(false)`;
  return expr;
}

// A field read off a typed value, a field read or a cell: a Value, whatever the field's type.
const FIELD_READ = /^\((.+)\)\.get\("[^"]*"\)\.cloned\(\)\.unwrap_or\(Value::Null\)$/;
export const isFieldRead = (expr) => {
  const m = FIELD_READ.exec(expr);
  return !!m && (/^\w+$/.test(m[1]) || isFieldRead(m[1]) || /^self\.(state|refs)\.get\("[^"]*"\)\.cloned\(\)\.unwrap_or\(Value::Null\)$/.test(m[1]));
};

// A call through a function value: its reply's Value (src/codegen/rust/expressions.js, callFnCode).
const isFnValueCall = (expr) => /^\{ (?:.* )?let _cfr = .*\.one_or_null(\(\)|_as\("(?:[^"\\]|\\.)*"\)) \}$/.test(expr);

// A \`reduce\`: its fold's Value (src/codegen/rust/expressions.js, ReduceExpr), by a function
// named (\`_acc\`) or written there (\`.fold(\`).
const isReduceFold = (expr) => /^\{ let (mut _acc: Value|_cv) = /.test(expr) || (expr.includes('.fold(') && expr.endsWith('.unwrap_or(Value::Null)'));

// \`json!\` of a value's code; a block (\`{ let _r = …; … }\`) is put in parens, or the macro reads it
// as an object literal.
const jsonOf = (expr) => `json!(${expr.startsWith('{') ? `(${expr})` : expr})`;

function toJsonValue(expr, brevityType) {
  if (isFieldRead(expr) || isFnValueCall(expr) || isReduceFold(expr)) return expr;
  // A Tuple is held as a BvObject or a Value; either is a Value here.
  if (brevityType === 'Tuple') return `bv_val(&(${expr}))`;
  // Element-returning list helpers always produce a Value (Value::Null on
  // out-of-range, Value::* otherwise). Inference reports the element's type
  // (Integer/Decimal/Text/...), but the runtime call already yields Value —
  // pass through without further wrapping for any primitive type branch.
  if (expr.startsWith('bv_list_first(') || expr.startsWith('bv_list_last(') || expr.startsWith('bv_list_at(')) {
    return expr;
  }
  // Arithmetic on untyped values is dispatched at runtime, and gives a Value.
  if (expr.startsWith('bv_dyn_arith(')) return expr;
  if (brevityType === 'Integer') {
    // If expression is already a Value (state read, ref read, fn call result), don't wrap
    if (expr === 'Value::Null' || expr.startsWith('self.state.get(') || expr.startsWith('self.refs.get(') || expr.startsWith('self.outer_read(') || expr.startsWith('self.bv_ctx_or(')
        || expr.startsWith('bv_val(') || expr.startsWith('json!(') || expr.startsWith('Value::')
        || expr.startsWith('bv_bigint_to_value(')
        // SSA-resolved state/ref reads: e.g. _s.positional.get(...).cloned()...
        || (expr.startsWith('_') && expr.includes('.cloned().unwrap_or('))
        // call_fn results (not arithmetic on them, `(&a + &b)`, which is a number)
        || (RUST_ONE.test(expr) && !expr.startsWith('(&'))) return expr;
    return intToValue(expr);
  }
  if (brevityType === 'Decimal') {
    if (expr === 'Value::Null' || expr.startsWith('self.state.get(') || expr.startsWith('self.refs.get(') || expr.startsWith('self.outer_read(') || expr.startsWith('self.bv_ctx_or(')
        || expr.startsWith('bv_val(') || expr.startsWith('json!(') || expr.startsWith('Value::')
        || expr.startsWith('bv_decimal_to_value(')
        || (expr.startsWith('_') && expr.includes('.cloned().unwrap_or('))
        || RUST_ONE.test(expr)) return expr;
    const numMatch = matchIntLiteral(expr);
    if (numMatch) return `json!(${numMatch}.0)`;
    return decToValue(expr);
  }
  if (brevityType === 'Float' || brevityType === 'Boolean') {
    // Handle integer literal used as Float/Boolean default (e.g., price *Float = 0)
    const numMatch = matchIntLiteral(expr);
    if (numMatch) return `json!(${numMatch}${brevityType !== 'Boolean' ? '.0' : ''})`;
    // Handle BvDecimal literal used as Float (e.g., ratio *Float = 3.14)
    if (brevityType === 'Float' && (expr.startsWith('BvDecimal::new(') || expr.startsWith('bv_dec_op(') || expr.startsWith('bv_to_decimal('))) {
      return decToValue(expr);
    }
    return jsonOf(expr);
  }
  if (brevityType === 'Text' || brevityType === 'Blob') {
    return jsonOf(expr);
  }
  if (brevityType === 'Anything' || brevityType === undefined) {
    // A local is read, not moved: it may be read again after.
    return /^[A-Za-z_]\w*$/.test(expr) ? `bv_val(${expr}.clone())` : `bv_val(${expr})`;
  }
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
  return arg.type === 'Function' || arg.expr?.type === 'Function' || isFn(arg.typeEnc);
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
    remoteInstanceVars: new Set(),
    // Per-handler-body locals bound to dep constructor calls (set inside
    // genRustLocals; reset on each handler body so it doesn't leak).
    localInstanceVars: new Set(),
    // Set when at least one handler emits a function-body dep construction;
    // controls whether await_new_response is emitted in the actor impl.
    needsAwaitNew: false,
    childCounter: 0,
    lambdaCounter: 0,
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
  const owner = expr.outerClass ? `Some(${JSON.stringify(expr.outerClass)})` : 'None';
  const read = expr.outerBase && expr.ctxCell && G.ctx.inBlock ? `(if self.bv_ctx_has(${w}) { self.bv_ctx_get(${w}) } else { self.bv_base_read_of(${w}, ${owner}) })`
    : expr.outerBase ? `self.bv_base_read_of(${JSON.stringify(wireLabel(expr.name))}, ${owner})`
    : `self.outer_read(${expr.outerLevel ?? 1}, ${JSON.stringify(wireLabel(expr.name))})`;
  // A ref read is a Value here, as a class's own cell is.
  if (expr.type === 'RefRead') return read;
  return `(${convertFromValue(read, expr.outerTypeEnc ?? G.ctx.outerTypes?.get(expr.name))})`;
}

// A cell's write of \`val\` (its Rust expression), of type \`t\`: a Tuple keeps its tags beside
// it (bv_cell_put_object).
function cellInsert(name, val, t) {
  // The value first: it may read the state, or call through \`self\`.
  if (t === 'Tuple') return `{ let _o = (${val}).bv_object(); bv_cell_put_object(&mut self.state, "${stateKey(name)}", _o); }`;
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
    if (!clause.negated && clause.targetTypeEnc === targetType) return clause;
    if (clause.negated && clause.targetTypeEnc !== targetType) return clause;
  }
  return null;
}

function findFreeVarsSimple(funcNode) {
  const vars = new Set();
  function walk(expr) {
    if (!expr) return;
    if (expr.type === 'Identifier') { vars.add(expr.name); return; }
    if (expr.type === 'BinaryExpr') { walk(expr.left); walk(expr.right); }
  }
  if (funcNode.expr) walk(funcNode.expr);
  if (funcNode.body) {
    for (const s of funcNode.body) {
      if (s.type === 'ImplicitReturn' && s.expr) walk(s.expr);
    }
  }
  return [...vars];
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

function analyzeFunctions(body, mutableVars, typeEnv) {
  const fnDefs = new Map();
  const skipSet = new Set();
  const capturePoints = new Map();
  const objectFunctions = new Map();

  for (let i = 0; i < body.length; i++) {
    const s = body[i];

    // f = () { x }  OR  f : Function = |x| { ... }
    // Skip overload <</Function() — they don't create new function definitions
    if ((s.type === 'Assign' && s.value.type === 'Function') ||
        (s.type === 'TypedAssign' && s.value.type === 'Function')) {
      if (s.value.overloadMode === 'append' || s.value.emptyOverload) continue;
      // Skip if this function name has subsequent overload operators (<<) in the body
      const hasOverload = body.slice(i + 1).some(ss =>
        (ss.type === 'Assign' || ss.type === 'TypedAssign') &&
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
    if (((s.type === 'TypedAssign' && s.typeNameEnc === 'Tuple') || s.type === 'Assign') && (s.value?.type === 'ObjectConstructor' || s.value?.type === 'ObjectLiteral')) {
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
    const freeVars = findFreeVarsSimple(info.node);
    const captures = new Map();
    for (const v of freeVars) {
      if (mutableVars.has(v)) {
        const capName = `_cap_${name}_${v}`;
        captures.set(v, capName);
        if (!capturePoints.has(info.defIdx)) capturePoints.set(info.defIdx, []);
        const t = typeEnv.get(v);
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
    if (s.type === 'TypedAssign' || s.type === 'Assign') {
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
  if (targetType === 'Value' && expr.type === 'IntLiteral') return intToValue(raw);
  // A local of a known type, made a Value as its type is.
  if (targetType === 'Value' && expr.type === 'Identifier' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(raw) && typeof brevityType === 'string' && brevityType !== 'Anything') return toJsonValue(raw, brevityType);
  if (targetType === 'Value' && needsJsonWrap(expr)) return `json!(${raw})`;
  if (targetType === 'Value') return raw.startsWith('Value::') || raw.startsWith('json!(') || raw.startsWith('bv_val(') ? raw : `bv_val(${raw})`;
  if (targetType === 'String' && expr.type === 'StringLiteral') return `${raw}.to_string()`;
  // StateVar/RefRead return Value, as \`a ?? b\` does, and so does a branch read as one (a
  // cell's): convert to target type.
  if ((raw.startsWith('bv_val(') || expr.type === 'StateVar' || expr.type === 'RefRead' || (expr.type === 'BinaryExpr' && expr.op === '??') || (expr.type === 'FunctionCallExpr' && expr.callee?.type === 'Identifier' && G.ctx.actorFnNames.has(expr.callee.name))) && targetType && targetType !== 'Value') {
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
      if (s.type === 'Assign' && s.value.type === 'IndexExpr') return true;
      if (s.type === 'Assign' && s.value.type === 'Function') return true;
      if (s.type === 'TypedAssign' && s.typeNameEnc === 'Tuple') return true;
      if (s.type === 'TypedAssign' && (s.value.type === 'ObjectConstructor' || s.value.type === 'ObjectLiteral')) return true;
      if (s.type === 'Assign' && (s.value.type === 'ObjectConstructor' || s.value.type === 'ObjectLiteral')) return true;
      if (s.type === 'TypedAssign' && s.value.type === 'FunctionCallExpr') return true;
    }
  }
  return false;
}

function fnReturnsFunction(fn) {
  const reply = fn.body.find(s => s.type === 'Reply');
  if (!reply) return false;
  return reply.fields.some(f => f.typeEnc === 'Function' || isFn(f.typeEnc));
}

function needsDotCallAwait(actor) {
  // A constructor block's local bound from a send waits for its reply.
  if ((actor.initBody || []).some(s => (s.type === 'TypedAssign' || s.type === 'Assign') && s.value?.type === 'DotCallExpr')) return true;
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
    if (own(p.typeEnc)) return true;
  }
  const decls = [
    ...(actor.constructorBody || []),
    ...(actor.stateVarDecls || []),
    ...(actor.initBody || []),
  ];
  for (const d of decls) {
    if ((d.type === 'RefDecl' || d.type === 'TypedAssign') && d.typeNameEnc !== undefined) {
      if (members(d.typeNameEnc).some(m => typeof m === 'string' && own(m))) return true;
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
  RUST_KEYWORDS, outerRead, buildTypeEnv, inferLiteralType, rustIdent, mintRustSsa, rustSsaResolve, rustType, convertFromValue, toJsonValue, resolveVarExpr, isFunctionArg, isFunctionOnlyConstructor, createRustContext, rsStore, stateKey, cellInsert, findRsAsClauseMatch, findFreeVarsSimple, substituteCaptures, analyzeFunctions, findMutableVars, needsJsonWrap, convertBranchExpr, isBoolExpr, forceJsonWrap, needsObject, fnReturnsFunction, needsDotCallAwait, classNeedsSpawnedInstances, classRefersToSelf,
};
