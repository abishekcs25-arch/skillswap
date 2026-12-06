// C++ answer-key checks, compiled with zig c++ (Clang, libc++) to WebAssembly and
// run under Node's WASI sandbox. WASI's runtime has no exception unwinding, so
// questions about throwing are answered from the standard and not executed here.
const HEAD = ['iostream', 'vector', 'string', 'map', 'memory', 'algorithm', 'functional', 'climits', 'concepts']
  .map((h) => `#include <${h}>`).join('\n') + '\n\n'
/** Code shown as a bare block of statements. */
const snippet = (key, option, extra = {}) => ({ key, lang: 'cpp', option, prefix: HEAD + 'int main() {\n', suffix: '\n}\n', ...extra })
/** Code shown with its own main() but without #include lines. */
const program = (key, option, extra = {}) => ({ key, lang: 'cpp', option, prefix: HEAD, ...extra })
/** Code shown as a complete program. */
const whole = (key, option, extra = {}) => ({ key, lang: 'cpp', option, ...extra })
const src = (key, body, extra) => ({ key, lang: 'cpp', src: HEAD + body, ...extra })

export const checks = [
  snippet('cpp-b-01', '3 1'),
  snippet('cpp-b-03', '10'),
  snippet('cpp-b-04', '20'),
  src('cpp-b-05', 'static_assert(sizeof(char) == 1);\nint main() { std::cout << sizeof(char); }\n', { expect: '1' }),
  src('cpp-b-08', 'int main() {\n  int a = 1, b = 2;\n  const int* p = &a;\n  p = &b;\n  std::cout << *p;\n}\n', { expect: '2' }),
  src('cpp-b-08', 'int main() {\n  int a = 1;\n  const int* p = &a;\n  *p = 2;\n}\n', { compileFail: 'read-only' }),
  snippet('cpp-b-09', '5e'),
  snippet('cpp-b-10', '44'),
  src('cpp-b-11', 'class C { int secret = 1; };\nint main() { C c; return c.secret; }\n', { compileFail: 'private member' }),
  src('cpp-b-11', 'struct S { int open = 7; };\nint main() { S s; std::cout << s.open; }\n', { expect: '7' }),
  snippet('cpp-b-15', '2 2.5'),
  whole('cpp-b-16', '19'),
  snippet('cpp-b-18', '024'),
  snippet('cpp-b-19', '1 true'),

  whole('cpp-i-03', 'Db'),
  whole('cpp-i-04', 'B'),
  snippet('cpp-i-05', '1a2b3c'),
  src('cpp-i-08', 'struct C {\n  int n = 0;\n  void bump() const { n++; }\n};\nint main() {}\n', { compileFail: 'const' }),
  program('cpp-i-09', '7 2.5'),
  snippet('cpp-i-10', '15'),
  program('cpp-i-11', '3'),
  src('cpp-i-13', 'int main() {\n  auto a = std::make_unique<int>(1);\n  auto b = a;\n}\n', { compileFail: 'deleted' }),
  src('cpp-i-13', 'int main() {\n  auto a = std::make_unique<int>(1);\n  auto b = std::move(a);\n  std::cout << (a == nullptr) << *b;\n}\n', { expect: '11' }),
  whole('cpp-i-14', 'int'),
  snippet('cpp-i-16', 'xabcd3'),
  program('cpp-i-17', '5'),
  src('cpp-i-18', 'struct Meters { explicit Meters(double v) : v(v) {} double v; };\nvoid walk(Meters) {}\nint main() { walk(3.0); }\n', { compileFail: 'no matching function' }),
  src('cpp-i-18', 'struct Meters { Meters(double v) : v(v) {} double v; };\nvoid walk(Meters m) { std::cout << m.v; }\nint main() { walk(3.0); }\n', { expect: '3' }),
  src('cpp-i-19', 'int main() {\n  unsigned int u = 0;\n  u--;\n  std::cout << (u == UINT_MAX);\n}\n', { expect: '1' }),
  snippet('cpp-i-20', '321'),

  src('cpp-a-01', 'struct Widget { int x = 1; };\nint main() {\n  Widget w();\n  return w.x;\n}\n', { compileFail: 'function' }),
  whole('cpp-a-04', 'c'),
  program('cpp-a-06', '9'),
  program('cpp-a-07', '2'),
  src('cpp-a-07', 'struct A { int v = 0; };\nstruct B : A {};\nstruct C : A {};\nstruct D : B, C {};\nint main() {\n  D d;\n  d.B::v = 1;\n  d.C::v = 2;\n  std::cout << d.B::v;\n}\n', { expect: '1' }),
  snippet('cpp-a-08', '32'),
  program('cpp-a-11', 'generic int'),
  whole('cpp-a-12', undefined, { compileFail: 'constraints not satisfied' }),
  // vector relocation goes through std::move_if_noexcept. Running the vector itself here
  // would mislead: built with -fno-exceptions, libc++ drops the strong guarantee and always
  // moves. std::move_if_noexcept is a type-level rule that the flag does not change.
  src('cpp-a-13', 'struct T {\n  T() {}\n  T(const T&) { std::cout << "C"; }\n  T(T&&) { std::cout << "M"; }\n};\nint main() {\n  T a;\n  T b(std::move_if_noexcept(a));\n}\n', { expect: 'C' }),
  src('cpp-a-13', 'struct T {\n  T() {}\n  T(const T&) { std::cout << "C"; }\n  T(T&&) noexcept { std::cout << "M"; }\n};\nint main() {\n  T a;\n  T b(std::move_if_noexcept(a));\n}\n', { expect: 'M' }),
  program('cpp-a-18', 'LRR'),
  whole('cpp-a-19', 'Base'),
  src('cpp-a-20', 'int main() {\n  std::vector<bool> v{true};\n  bool& r = v[0];\n}\n', { compileFail: 'non-const lvalue reference' }),
]
