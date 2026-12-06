// Rust answer-key checks, compiled with rustc --target wasm32-wasip1 (a debug build,
// so overflow checks are on) and run under Node's WASI sandbox. Compile errors are
// matched against rustc's own message to prove the reason, not just the failure.
const snippet = (key, option, extra = {}) => ({ key, lang: 'rust', option, prefix: 'fn main() {\n', suffix: '\n}\n', ...extra })
const whole = (key, option, extra = {}) => ({ key, lang: 'rust', option, ...extra })
const src = (key, body, extra) => ({ key, lang: 'rust', src: body, ...extra })
const NO_MAIN = { suffix: '\n\nfn main() {}\n' }

export const checks = [
  snippet('rust-b-01', undefined, { compileFail: 'cannot assign twice to immutable variable' }),
  snippet('rust-b-02', '12 6'),
  snippet('rust-b-03', undefined, { compileFail: 'borrow of moved value' }),
  snippet('rust-b-04', '5 5'),
  src('rust-b-08', 'enum E { A, B }\nfn main() {\n    let e = E::A;\n    match e {\n        E::A => {}\n    }\n    let _ = E::B;\n}\n', { compileFail: 'non-exhaustive patterns' }),
  snippet('rust-b-09', '6'),
  whole('rust-b-10', '3'),
  snippet('rust-b-12', '[1, 2]'),
  snippet('rust-b-13', '30'),
  snippet('rust-b-14', 'yes'),
  snippet('rust-b-15', '123'),
  whole('rust-b-17', undefined, { throws: 'attempt to add with overflow' }),
  whole('rust-b-18', '16'),
  snippet('rust-b-19', '2'),
  src('rust-b-20', 'fn f(s: &str) -> Result<i32, std::num::ParseIntError> {\n    let n: i32 = s.parse()?;\n    Ok(n + 1)\n}\nfn main() {\n    println!("{:?} {}", f("1"), f("?").is_err());\n}\n', { expect: 'Ok(2) true' }),

  whole('rust-i-01', undefined, { ...NO_MAIN, compileFail: 'missing lifetime specifier' }),
  src('rust-i-01', "fn longest<'a>(a: &'a str, b: &'a str) -> &'a str {\n    if a.len() > b.len() { a } else { b }\n}\nfn main() {\n    println!(\"{}\", longest(\"ab\", \"c\"));\n}\n", { expect: 'ab' }),
  snippet('rust-i-02', undefined, { compileFail: 'cannot borrow `v` as mutable because it is also borrowed as immutable' }),
  whole('rust-i-04', 'Hello, Asha'),
  snippet('rust-i-05', '[1, 9, 25]'),
  snippet('rust-i-06', undefined, { expect: '' }),
  whole('rust-i-07', '7'),
  snippet('rust-i-08', 'xx'),
  snippet('rust-i-09', '3'),
  whole('rust-i-10', 'Ok(42) true'),
  whole('rust-i-13', undefined, { ...NO_MAIN, compileFail: 'recursive type' }),
  src('rust-i-13', 'enum List {\n    Cons(i32, Box<List>),\n    Nil,\n}\nfn main() {\n    let l = List::Cons(1, Box::new(List::Nil));\n    if let List::Cons(v, _) = l { println!("{}", v); }\n}\n', { expect: '1' }),
  snippet('rust-i-14', 'hello'),
  snippet('rust-i-15', '-1'),
  src('rust-i-16', '#[derive(Debug)]\nstruct P { x: i32 }\nfn main() {\n    let p = P { x: 1 };\n    println!("{}", p);\n}\n', { compileFail: "doesn't implement `std::fmt::Display`" }),
  snippet('rust-i-17', '2'),
  snippet('rust-i-18', 'odd'),
  whole('rust-i-19', '9 z'),

  whole('rust-a-01', undefined, { compileFail: 'cannot be sent between threads safely' }),
  whole('rust-a-04', 'ba'),
  whole('rust-a-05', '132'),
  whole('rust-a-06', undefined, { throws: 'RefCell already borrowed' }),
  src('rust-a-08', 'fn main() {\n    let v: Vec<Box<dyn Clone>> = Vec::new();\n    let _ = v;\n}\n', { compileFail: 'the trait `Clone` is not dyn compatible' }),
  whole('rust-a-09', '[3, 2, 1]'),
  whole('rust-a-12', undefined, { compileFail: 'may outlive' }),
  snippet('rust-a-14', 'None 4 255'),
  snippet('rust-a-16', undefined, { throws: 'char boundary' }),
  whole('rust-a-18', '5'),
  whole('rust-a-19', undefined, { ...NO_MAIN, compileFail: 'cannot be implemented for this type' }),
  snippet('rust-a-20', 'a ab'),
]
