// Go answer-key checks. Code shown in a question is compiled to WebAssembly and run
// under Node's WASI sandbox (see verify-code.mjs), wrapped only in what it needs to
// be a complete program.
const SNIPPET = { prefix: 'package main\n\nimport "fmt"\n\nfunc main() {\n', suffix: '\n}\n' }
const PROGRAM = { prefix: 'package main\n\nimport "fmt"\n\n' }
const BARE = { prefix: 'package main\n\n' }
const snippet = (key, option, extra = {}) => ({ key, lang: 'go', option, ...SNIPPET, ...extra })
const program = (key, option, extra = {}) => ({ key, lang: 'go', option, ...PROGRAM, ...extra })
const src = (key, body, extra) => ({ key, lang: 'go', src: 'package main\n\n' + body, ...extra })

export const checks = [
  src('go-b-01', 'x := 5\n\nfunc main() {}\n', { compileFail: 'non-declaration statement outside function body' }),
  src('go-b-01', 'import "fmt"\n\nfunc main() {\n\tx := 5\n\tfmt.Println(x)\n}\n', { expect: '5' }),
  snippet('go-b-02', '"" 0'),
  src('go-b-03', 'func main() {\n\tx := 1\n}\n', { compileFail: 'declared and not used' }),
  snippet('go-b-04', '4'),
  program('go-b-06', '3 2'),
  snippet('go-b-07', '0 false'),
  program('go-b-11', 'hello world'),
  program('go-b-12', '{10 2}'),
  snippet('go-b-13', '5'),
  src('go-b-14', 'func main() {\n\tvar a [3]int\n\tvar b [4]int = a\n\t_ = b\n}\n', { compileFail: 'cannot use a' }),
  src('go-b-17', 'import "fmt"\n\nfunc main() {\n\tch := make(chan int, 1)\n\tch <- 5\n\tfmt.Println(<-ch)\n}\n', { expect: '5' }),
  snippet('go-b-18', '0a 1b'),
  snippet('go-b-19', '3'),

  snippet('go-i-01', '[1 99 3 4]'),
  { key: 'go-i-02', lang: 'go', option: '6 5', ...BARE },
  program('go-i-05', '1'),
  program('go-i-06','It crashes with "all goroutines are asleep - deadlock!"', { throws: 'all goroutines are asleep - deadlock!' }),
  { key: 'go-i-09', lang: 'go', option: 'true false', prefix: 'package main\n\nimport (\n\t"errors"\n\t"fmt"\n)\n\n' },
  snippet('go-i-10', '210'),
  snippet('go-i-11', '1'),
  program('go-i-13', 'other string'),
  snippet('go-i-14', 'It panics: assignment to entry in nil map', { throws: 'assignment to entry in nil map', prefix: 'package main\n\nfunc main() {\n' }),
  snippet('go-i-15', '012'),
  { key: 'go-i-17', lang: 'go', option: '{"Name":"Asha"}', prefix: 'package main\n\nimport (\n\t"encoding/json"\n\t"fmt"\n)\n\n' },
  snippet('go-i-18', '2 [7 8]'),

  snippet('go-a-01', '5 5'),
  program('go-a-02', 'false'),
  snippet('go-a-06', '1 true 0 false'),
  snippet('go-a-07', '6'),
  program('go-a-09', '4 3'),
  program('go-a-12', 'recovered: oops'),
  program('go-a-13', '1 2'),
  { key: 'go-a-14', lang: 'go', ...BARE, compileFail: 'cannot assign to struct field m["a"].n in map' },
  { key: 'go-a-15', lang: 'go', ...BARE, compileFail: 'method Area has pointer receiver' },
  src('go-a-15', 'import "fmt"\n\ntype Shape interface{ Area() float64 }\n\ntype Square struct{ s float64 }\n\nfunc (q *Square) Area() float64 { return q.s * q.s }\n\nfunc main() {\n\tvar sh Shape = &Square{2}\n\tfmt.Println(sh.Area())\n}\n', { expect: '4' }),
  src('go-a-18', 'func main() {\n\t_ = map[[]byte]int{}\n}\n', { compileFail: 'invalid map key type' }),
  src('go-a-18', 'import "fmt"\n\nfunc main() {\n\tm := map[[4]byte]int{{1}: 1}\n\tm2 := map[struct{ X int }]int{{1}: 2}\n\tfmt.Println(len(m), len(m2))\n}\n', { expect: '1 1' }),
  snippet('go-a-19', '-128'),
]
