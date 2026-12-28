// value.js — The program's one value type (notes/typed-tree-values-held-2026-12-15.md, rust).
//
// Inside the program every value is a `Value` of this enum; `serde_json::Value` appears only at
// the two crossings, where a line is read (`Value::from_wire`) and where one is written
// (`Value::to_wire`). `json!` builds a `Value` as serde_json's macro does, each interpolated
// expression through `IntoValue`, so a value keeps what it is.
export const RUST_VALUE_PREAMBLE = `type Map<K, V> = std::collections::BTreeMap<K, V>;

#[derive(Clone, Debug, PartialEq, Default)]
enum Value {
    #[default]
    Null,
    Bool(bool),
    // A number is its kind (notes/wire-untagged-scalars-2026-12-09.md): on the wire, its lexeme.
    Int(BigInt),
    Dec(BvDecimal),
    Float(f64),
    String(String),
    Array(Vec<Value>),
    Object(Map<String, Value>),
    // A Blob, its bytes (on the wire, their base64: notes/blob-wire-form-2026-12-15.md). What a
    // String can't say of itself: an actor held by its address (its address and tag), one of the
    // actor's own functions as a value (its address and signature).
    Blob(Vec<u8>),
    Actor(String, Box<Value>),
    Fn(String, Box<Value>),
    // A Tuple held as one value (in a List, an \`Anything\` or union slot): its entries, and
    // beside them its values' tags laid out as it is.
    Tuple(Box<Value>, Box<Value>),
    // In the process only, never a value: a call's arg beside its tags, and a reply's values
    // beside theirs (a subscription's, to its subscriber).
    Arg(Box<Value>, Box<Value>),
    Re(Box<Value>, Option<Box<Value>>),
    // A Map (notes/map-and-collection-literals-2026-12-26.md): its entries by key, sorted. On the
    // wire, its [k, v] pairs.
    Map(Map<BvKey, Value>),
}

// A Map's key, an Integer or a Text: an Integer sorts before a Text, Integers by value, Texts by
// their bytes, so by their code points.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
enum BvKey { Int(BigInt), Text(String) }
impl BvKey {
    fn of(v: &Value) -> BvKey {
        match v {
            Value::Int(n) => BvKey::Int(n.clone()),
            Value::String(s) => BvKey::Text(s.clone()),
            _ => panic!("a Map's key is a Text or an Integer"),
        }
    }
    fn value(&self) -> Value { match self { BvKey::Int(n) => Value::Int(n.clone()), BvKey::Text(s) => Value::String(s.clone()) } }
}

static BV_NULL: Value = Value::Null;

impl Value {
    fn from_wire(v: serde_json::Value) -> Value {
        match v {
            serde_json::Value::Null => Value::Null,
            serde_json::Value::Bool(b) => Value::Bool(b),
            serde_json::Value::Number(n) => {
                let s = n.to_string();
                match bv_lexeme_kind(&s) {
                    "Integer" => Value::Int(BigInt::from_str(&s).unwrap_or_else(|_| BigInt::zero())),
                    "Decimal" => Value::Dec(BvDecimal::from_lexeme(&s)),
                    _ => Value::Float(n.as_f64().unwrap_or(0.0)),
                }
            }
            serde_json::Value::String(s) => Value::String(s),
            serde_json::Value::Array(a) => Value::Array(a.into_iter().map(Value::from_wire).collect()),
            serde_json::Value::Object(o) => Value::Object(o.into_iter().map(|(k, v)| (k, Value::from_wire(v))).collect()),
        }
    }
    fn to_wire(&self) -> serde_json::Value {
        match self {
            Value::Null => serde_json::Value::Null,
            Value::Bool(b) => serde_json::Value::Bool(*b),
            Value::Int(n) => serde_json::Value::Number(Number::from_str(&n.to_string()).unwrap_or_else(|_| Number::from(0))),
            Value::Dec(d) => serde_json::Value::Number(Number::from_str(&d.lexeme()).unwrap_or_else(|_| Number::from(0))),
            // A Float on the wire, in its most compact readable form (\`4e0\`, \`1.5e0\`, \`1e-10\`).
            Value::Float(f) if f.is_finite() => serde_json::Value::Number(Number::from_str(&format!("{:e}", f)).unwrap_or_else(|_| Number::from(0))),
            Value::Float(_) => serde_json::Value::Null,
            Value::String(s) => serde_json::Value::String(s.clone()),
            Value::Array(a) => serde_json::Value::Array(a.iter().map(Value::to_wire).collect()),
            Value::Object(o) => serde_json::Value::Object(o.iter().map(|(k, v)| (k.clone(), v.to_wire())).collect()),
            Value::Blob(b) => serde_json::Value::String(bv_base64_encode(b)),
            Value::Actor(s, _) | Value::Fn(s, _) => serde_json::Value::String(s.clone()),
            Value::Tuple(e, _) => e.to_wire(),
            Value::Map(m) => serde_json::Value::Array(m.iter().map(|(k, x)| serde_json::Value::Array(vec![k.value().to_wire(), x.to_wire()])).collect()),
            Value::Arg(..) | Value::Re(..) => panic!("a call or reply held in the process, on the wire"),
        }
    }
    fn is_null(&self) -> bool { matches!(self, Value::Null) }
    fn is_boolean(&self) -> bool { matches!(self, Value::Bool(_)) }
    fn is_number(&self) -> bool { matches!(self, Value::Int(_) | Value::Dec(_) | Value::Float(_)) }
    fn is_string(&self) -> bool { matches!(self, Value::String(_)) }
    fn is_array(&self) -> bool { matches!(self, Value::Array(_)) }
    fn is_object(&self) -> bool { matches!(self, Value::Object(_)) }
    fn is_i64(&self) -> bool { self.as_i64().is_some() }
    fn is_u64(&self) -> bool { self.as_u64().is_some() }
    fn is_f64(&self) -> bool { matches!(self, Value::Dec(_) | Value::Float(_)) }
    fn as_bool(&self) -> Option<bool> { if let Value::Bool(b) = self { Some(*b) } else { None } }
    // The String a value is held as: a Text's, an actor's or a function's address.
    fn as_str(&self) -> Option<&str> {
        match self { Value::String(s) | Value::Actor(s, _) | Value::Fn(s, _) => Some(s), _ => None }
    }
    fn as_i64(&self) -> Option<i64> { if let Value::Int(n) = self { n.to_i64() } else { None } }
    fn as_u64(&self) -> Option<u64> { if let Value::Int(n) = self { n.to_u64() } else { None } }
    fn as_f64(&self) -> Option<f64> {
        match self { Value::Int(n) => n.to_f64(), Value::Dec(d) => Some(d.to_f64()), Value::Float(f) => Some(*f), _ => None }
    }
    fn as_array(&self) -> Option<&Vec<Value>> { if let Value::Array(a) = self { Some(a) } else { None } }
    fn as_array_mut(&mut self) -> Option<&mut Vec<Value>> { if let Value::Array(a) = self { Some(a) } else { None } }
    fn as_object(&self) -> Option<&Map<String, Value>> { if let Value::Object(o) = self { Some(o) } else { None } }
    fn as_object_mut(&mut self) -> Option<&mut Map<String, Value>> { if let Value::Object(o) = self { Some(o) } else { None } }
    fn get<I: BvIndex>(&self, i: I) -> Option<&Value> { i.index_into(self) }
    fn get_mut<I: BvIndex>(&mut self, i: I) -> Option<&mut Value> { i.index_into_mut(self) }
    fn take(&mut self) -> Value { std::mem::take(self) }
    fn is_tuple(&self) -> bool { matches!(self, Value::Tuple(..)) }
    fn is_call(&self) -> bool { matches!(self, Value::Arg(..)) }
    // Its tag, for a value that carries one of its own (a Blob, an actor, a function value).
    fn own_tag(&self) -> Option<Value> {
        match self {
            Value::Blob(_) => Some(Value::String("Blob".to_string())),
            Value::Actor(_, t) | Value::Fn(_, t) => Some((**t).clone()),
            _ => None,
        }
    }
    // Its value as the wire has it, where a type says what it is: the String it is held as.
    fn unheld(&self) -> Value {
        match self {
            Value::Blob(b) => Value::String(bv_base64_encode(b)),
            Value::Actor(s, _) | Value::Fn(s, _) => Value::String(s.clone()),
            v => v.clone(),
        }
    }
    // An address held (an actor, a function value) with its address rewritten by f, still what
    // it is; any other value as it is.
    fn map_addr(&self, f: &dyn Fn(&str) -> String) -> Value {
        match self {
            Value::Actor(s, t) => Value::Actor(f(s), t.clone()),
            Value::Fn(s, t) => Value::Fn(f(s), t.clone()),
            v => v.clone(),
        }
    }
}

trait BvIndex {
    fn index_into<'v>(&self, v: &'v Value) -> Option<&'v Value>;
    fn index_into_mut<'v>(&self, v: &'v mut Value) -> Option<&'v mut Value>;
}
    // Indented to stay with the trait: the shaker keeps a unit by its type's name.
    impl BvIndex for str {
        fn index_into<'v>(&self, v: &'v Value) -> Option<&'v Value> { v.as_object().and_then(|o| o.get(self)) }
        fn index_into_mut<'v>(&self, v: &'v mut Value) -> Option<&'v mut Value> { v.as_object_mut().and_then(|o| o.get_mut(self)) }
    }
    impl BvIndex for String {
        fn index_into<'v>(&self, v: &'v Value) -> Option<&'v Value> { self.as_str().index_into(v) }
        fn index_into_mut<'v>(&self, v: &'v mut Value) -> Option<&'v mut Value> { self.as_str().index_into_mut(v) }
    }
    impl BvIndex for usize {
        fn index_into<'v>(&self, v: &'v Value) -> Option<&'v Value> { v.as_array().and_then(|a| a.get(*self)) }
        fn index_into_mut<'v>(&self, v: &'v mut Value) -> Option<&'v mut Value> { v.as_array_mut().and_then(|a| a.get_mut(*self)) }
    }
    impl<T: BvIndex + ?Sized> BvIndex for &T {
        fn index_into<'v>(&self, v: &'v Value) -> Option<&'v Value> { (**self).index_into(v) }
        fn index_into_mut<'v>(&self, v: &'v mut Value) -> Option<&'v mut Value> { (**self).index_into_mut(v) }
    }
impl<I: BvIndex> std::ops::Index<I> for Value {
    type Output = Value;
    fn index(&self, i: I) -> &Value { i.index_into(self).unwrap_or(&BV_NULL) }
}
// As serde_json's: a missing key is inserted as null, and a null becomes an object to hold it.
impl std::ops::IndexMut<&str> for Value {
    fn index_mut(&mut self, k: &str) -> &mut Value {
        if self.is_null() { *self = Value::Object(Map::new()); }
        match self {
            Value::Object(o) => o.entry(k.to_string()).or_insert(Value::Null),
            _ => panic!("cannot index a non-object by a key"),
        }
    }
}
impl std::ops::IndexMut<usize> for Value {
    fn index_mut(&mut self, i: usize) -> &mut Value {
        match self {
            Value::Array(a) => &mut a[i],
            _ => panic!("cannot index a non-array by a position"),
        }
    }
}
impl std::fmt::Display for Value {
    fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result { write!(f, "{}", self.to_wire()) }
}
impl PartialEq<str> for Value { fn eq(&self, o: &str) -> bool { self.as_str() == Some(o) } }
impl PartialEq<&str> for Value { fn eq(&self, o: &&str) -> bool { self.as_str() == Some(*o) } }
impl PartialEq<String> for Value { fn eq(&self, o: &String) -> bool { self.as_str() == Some(o.as_str()) } }
impl PartialEq<bool> for Value { fn eq(&self, o: &bool) -> bool { self.as_bool() == Some(*o) } }
impl PartialEq<i64> for Value { fn eq(&self, o: &i64) -> bool { self.as_i64() == Some(*o) } }
impl From<bool> for Value { fn from(b: bool) -> Value { Value::Bool(b) } }
impl From<String> for Value { fn from(s: String) -> Value { Value::String(s) } }
impl From<&str> for Value { fn from(s: &str) -> Value { Value::String(s.to_string()) } }
impl From<i64> for Value { fn from(n: i64) -> Value { Value::Int(BigInt::from(n)) } }
impl From<Vec<Value>> for Value { fn from(a: Vec<Value>) -> Value { Value::Array(a) } }
impl From<Map<String, Value>> for Value { fn from(o: Map<String, Value>) -> Value { Value::Object(o) } }
impl std::iter::FromIterator<Value> for Value {
    fn from_iter<I: IntoIterator<Item = Value>>(it: I) -> Value { Value::Array(it.into_iter().collect()) }
}

// A JSON text read as a Value, as a line in is.
fn bv_from_str(s: &str) -> Result<Value, serde_json::Error> { serde_json::from_str::<serde_json::Value>(s).map(Value::from_wire) }

// An expression in \`json!\`, read and not moved, as serde_json's macro reads it.
fn bv_json<T: IntoValue + Clone>(v: &T) -> Value { v.clone().into_value() }

// serde_json's \`json!\`, building this program's Value.
macro_rules! json {
    ($($json:tt)+) => { json_internal!($($json)+) };
}
macro_rules! json_internal {
    (@array [$($elems:expr,)*]) => { vec![$($elems,)*] };
    (@array [$($elems:expr),*]) => { vec![$($elems),*] };
    (@array [$($elems:expr,)*] null $($rest:tt)*) => { json_internal!(@array [$($elems,)* json_internal!(null)] $($rest)*) };
    (@array [$($elems:expr,)*] true $($rest:tt)*) => { json_internal!(@array [$($elems,)* json_internal!(true)] $($rest)*) };
    (@array [$($elems:expr,)*] false $($rest:tt)*) => { json_internal!(@array [$($elems,)* json_internal!(false)] $($rest)*) };
    (@array [$($elems:expr,)*] [$($array:tt)*] $($rest:tt)*) => { json_internal!(@array [$($elems,)* json_internal!([$($array)*])] $($rest)*) };
    (@array [$($elems:expr,)*] {$($map:tt)*} $($rest:tt)*) => { json_internal!(@array [$($elems,)* json_internal!({$($map)*})] $($rest)*) };
    (@array [$($elems:expr,)*] $next:expr, $($rest:tt)*) => { json_internal!(@array [$($elems,)* json_internal!($next),] $($rest)*) };
    (@array [$($elems:expr,)*] $last:expr) => { json_internal!(@array [$($elems,)* json_internal!($last)]) };
    (@array [$($elems:expr),*] , $($rest:tt)*) => { json_internal!(@array [$($elems,)*] $($rest)*) };
    (@object $object:ident () () ()) => {};
    (@object $object:ident [$($key:tt)+] ($value:expr) , $($rest:tt)*) => {
        let _ = $object.insert(($($key)+).into(), $value);
        json_internal!(@object $object () ($($rest)*) ($($rest)*));
    };
    (@object $object:ident [$($key:tt)+] ($value:expr)) => { let _ = $object.insert(($($key)+).into(), $value); };
    (@object $object:ident ($($key:tt)+) (: null $($rest:tt)*) $copy:tt) => { json_internal!(@object $object [$($key)+] (json_internal!(null)) $($rest)*); };
    (@object $object:ident ($($key:tt)+) (: true $($rest:tt)*) $copy:tt) => { json_internal!(@object $object [$($key)+] (json_internal!(true)) $($rest)*); };
    (@object $object:ident ($($key:tt)+) (: false $($rest:tt)*) $copy:tt) => { json_internal!(@object $object [$($key)+] (json_internal!(false)) $($rest)*); };
    (@object $object:ident ($($key:tt)+) (: [$($array:tt)*] $($rest:tt)*) $copy:tt) => { json_internal!(@object $object [$($key)+] (json_internal!([$($array)*])) $($rest)*); };
    (@object $object:ident ($($key:tt)+) (: {$($map:tt)*} $($rest:tt)*) $copy:tt) => { json_internal!(@object $object [$($key)+] (json_internal!({$($map)*})) $($rest)*); };
    (@object $object:ident ($($key:tt)+) (: $value:expr , $($rest:tt)*) $copy:tt) => { json_internal!(@object $object [$($key)+] (json_internal!($value)) , $($rest)*); };
    (@object $object:ident ($($key:tt)+) (: $value:expr) $copy:tt) => { json_internal!(@object $object [$($key)+] (json_internal!($value))); };
    (@object $object:ident () (($key:expr) : $($rest:tt)*) $copy:tt) => { json_internal!(@object $object ($key) (: $($rest)*) (: $($rest)*)); };
    (@object $object:ident ($($key:tt)*) ($tt:tt $($rest:tt)*) $copy:tt) => { json_internal!(@object $object ($($key)* $tt) ($($rest)*) ($($rest)*)); };
    (null) => { Value::Null };
    (true) => { Value::Bool(true) };
    (false) => { Value::Bool(false) };
    ([]) => { Value::Array(vec![]) };
    ([ $($tt:tt)+ ]) => { Value::Array(json_internal!(@array [] $($tt)+)) };
    ({}) => { Value::Object(Map::new()) };
    ({ $($tt:tt)+ }) => { Value::Object({ let mut object: Map<String, Value> = Map::new(); json_internal!(@object object () ($($tt)+) ($($tt)+)); object }) };
    ($other:expr) => { bv_json(&$other) };
}
`;
