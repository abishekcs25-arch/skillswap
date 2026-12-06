// Compiler Design answer-key checks. A small grammar toolkit (FIRST/FOLLOW,
// LR(0)/LR(1) automata, SLR and LALR conflict detection, LL(1) test) plus a C
// tokenizer computes each answer instead of trusting it.
const js = (key, option, src) => ({ key, lang: 'js', option, src: TOOLS + src })

const TOOLS = String.raw`
const parse = (text) => { const P = []
  for (const line of text.trim().split(/\n|, /)) { const [lhs, rhs] = line.split('→').map((s) => s.trim())
    for (const alt of rhs.split('|')) P.push([lhs, alt.trim().split(/\s+/).filter((s) => s && s !== 'ε')]) }
  return P }
const augment = (P) => [["S'", [P[0][0]]], ...P]
const nonterms = (P) => new Set(P.map((p) => p[0]))
const firstSets = (P) => { const N = nonterms(P), F = {}; for (const n of N) F[n] = new Set()
  const firstOf = (seq) => { const out = new Set(); for (const s of seq) { if (!N.has(s)) { out.add(s); return out }
    for (const x of F[s]) if (x !== 'ε') out.add(x); if (!F[s].has('ε')) return out } out.add('ε'); return out }
  let ch = true; while (ch) { ch = false; for (const [A, rhs] of P) for (const x of firstOf(rhs)) if (!F[A].has(x)) { F[A].add(x); ch = true } }
  return { F, firstOf } }
const followSets = (P, start = P[0][0]) => { const N = nonterms(P), { firstOf } = firstSets(P), FO = {}
  for (const n of N) FO[n] = new Set(); FO[start].add('$')
  let ch = true; while (ch) { ch = false; for (const [A, rhs] of P) rhs.forEach((B, i) => { if (!N.has(B)) return
    const f = firstOf(rhs.slice(i + 1)); const add = (x) => { if (!FO[B].has(x)) { FO[B].add(x); ch = true } }
    for (const x of f) if (x !== 'ε') add(x); if (f.has('ε')) for (const x of FO[A]) add(x) }) }
  return FO }
const lr = (P, k) => { const N = nonterms(P), { firstOf } = firstSets(P), key = (it) => it.join('|')
  const closure = (items) => { const set = new Map(items.map((i) => [key(i), i])), work = [...items]
    while (work.length) { const [p, d, la] = work.pop(), B = P[p][1][d]; if (!N.has(B)) continue
      const las = k ? [...firstOf([...P[p][1].slice(d + 1), la])].filter((x) => x !== 'ε') : [null]
      P.forEach(([A], q) => { if (A !== B) return; for (const b of las) { const it = [q, 0, b]; if (!set.has(key(it))) { set.set(key(it), it); work.push(it) } } }) }
    return [...set.values()] }
  const sk = (I) => I.map(key).sort().join(';'), start = closure([[0, 0, k ? '$' : null]])
  const states = [start], index = new Map([[sk(start), 0]]), trans = []
  for (let s = 0; s < states.length; s++) { const syms = new Set(states[s].map(([p, d]) => P[p][1][d]).filter(Boolean))
    for (const X of syms) { const J = closure(states[s].filter(([p, d]) => P[p][1][d] === X).map(([p, d, la]) => [p, d + 1, la]))
      if (!index.has(sk(J))) { index.set(sk(J), states.length); states.push(J) } trans.push([s, X, index.get(sk(J))]) } }
  return { states, trans, N } }
const countConflicts = (P, groups, trans, N, laOf) => { let n = 0
  for (const members of groups) { const act = {}, add = (t, a) => (act[t] ??= new Set()).add(a)
    for (const [from, X] of trans) if (members.ids.includes(from) && !N.has(X)) add(X, 'shift')
    for (const it of members.items) { const [p, d] = it; if (d === P[p][1].length && p !== 0) for (const t of laOf(it)) add(t, 'r' + p) }
    for (const t in act) if (act[t].size > 1) n++ }
  return n }
const slrConflicts = (P) => { const { states, trans, N } = lr(P, 0), FO = followSets(P)
  return countConflicts(P, states.map((I, s) => ({ ids: [s], items: I })), trans, N, ([p]) => FO[P[p][0]]) }
const lalr = (P) => { const { states, trans, N } = lr(P, 1), core = (I) => [...new Set(I.map(([p, d]) => p + '.' + d))].sort().join(';'), g = new Map()
  states.forEach((I, s) => { const c = core(I); if (!g.has(c)) g.set(c, { ids: [], items: [] }); g.get(c).ids.push(s); g.get(c).items.push(...I) })
  return { lr1States: states.length, lalrStates: g.size, conflicts: countConflicts(P, [...g.values()], trans, N, ([, , la]) => [la]) } }
const isLL1 = (P) => { const { firstOf } = firstSets(P), FO = followSets(P), byA = {}
  P.forEach(([A, rhs]) => (byA[A] ??= []).push(rhs))
  for (const A in byA) { const preds = byA[A].map((rhs) => { const f = firstOf(rhs), s = new Set([...f].filter((x) => x !== 'ε')); if (f.has('ε')) for (const x of FO[A]) s.add(x); return s })
    for (let i = 0; i < preds.length; i++) for (let j = i + 1; j < preds.length; j++) if ([...preds[i]].some((x) => preds[j].has(x))) return false }
  return true }
const setEq = (a, optionText) => { const b = new Set(optionText.replace(/[{}]/g, '').split(',').map((s) => s.trim())); return a.size === b.size && [...a].every((x) => b.has(x)) }
const tokens = (s) => s.match(/"(?:\\.|[^"\\])*"|[A-Za-z_]\w*|\d+(?:\.\d+)?|\+\+|--|->|<<=|>>=|<=|>=|==|!=|&&|\|\||[-+*\/%=&|^<>!~?:;,.(){}\[\]]/g)
const EXPR = parse("E → T E'\nE' → + T E' | ε\nT → F T'\nT' → * F T' | ε\nF → ( E ) | id")
`

export const checks = [
  js('compiler-design-b-04', '7', `console.log(String(tokens('int x = a + 10;').length))`),

  js('compiler-design-i-01', '{ (, id }', `const F = firstSets(EXPR).F.E; console.log(setEq(F, '{ (, id }') ? '{ (, id }' : [...F].join(','))`),
  js('compiler-design-i-02', '{ ), $ }', `const F = followSets(EXPR)["E'"]; console.log(setEq(F, '{ ), $ }') ? '{ ), $ }' : [...F].join(','))`),
  js('compiler-design-i-03', '{ +, ), $ }', `const F = followSets(EXPR).T; console.log(setEq(F, '{ +, ), $ }') ? '{ +, ), $ }' : [...F].join(','))`),
  js('compiler-design-i-05', 'E → T E\', E\' → + T E\' | ε', `// Both grammars must generate the same strings (checked up to length 7) and the new one must be LL(1).
const gen = (P, max) => { const out = new Set(), N = nonterms(P), go = (form) => { const t = form.filter((s) => !N.has(s)); if (t.length > max) return
  const i = form.findIndex((s) => N.has(s)); if (i < 0) { out.add(form.join(' ')); return } if (form.length > max + 4) return
  for (const [A, rhs] of P) if (A === form[i]) go([...form.slice(0, i), ...rhs, ...form.slice(i + 1)]) }; go([P[0][0]]); return out }
const old = parse('E → E + T | T, T → id'), neu = parse("E → T E', E' → + T E' | ε, T → id")
const a = gen(old, 7), b = gen(neu, 7)
console.log(a.size === b.size && [...a].every((x) => b.has(x)) && isLL1(neu) && !isLL1(old) ? "E → T E', E' → + T E' | ε" : 'mismatch')`),
  js('compiler-design-i-13', 'a b c * +', `const prec = { '+': 1, '*': 2 }, out = [], ops = []
for (const t of 'a + b * c'.split(' ')) { if (prec[t]) { while (ops.length && prec[ops.at(-1)] >= prec[t]) out.push(ops.pop()); ops.push(t) } else out.push(t) }
while (ops.length) out.push(ops.pop()); console.log(out.join(' '))`),
  js('compiler-design-i-14', '9', `const toks = 'a + a * ( b - c ) + ( b - c ) * d'.split(' '); let i = 0; const nodes = new Set()
const node = (k) => (nodes.add(k), k)
const primary = () => { const t = toks[i++]; if (t === '(') { const e = expr(); i++; return e } return node(t) }
const term = () => { let l = primary(); while (toks[i] === '*') { i++; l = node('(' + l + '*' + primary() + ')') } return l }
const expr = () => { let l = term(); while (toks[i] === '+' || toks[i] === '-') { const op = toks[i++]; l = node('(' + l + op + term() + ')') } return l }
expr(); console.log(String(nodes.size))`),
  js('compiler-design-i-19', '1 under static scoping, 2 under dynamic scoping', `// Static: JavaScript itself is lexically scoped. Dynamic: look names up on a stack of call frames.
let x = 1; function f() { return x } function g() { let x = 2; return f() }
const frames = [{ x: 1 }], dynF = () => frames.findLast((fr) => 'x' in fr).x, dynG = () => { frames.push({ x: 2 }); const r = dynF(); frames.pop(); return r }
console.log(g() + ' under static scoping, ' + dynG() + ' under dynamic scoping')`),

  js('compiler-design-a-01', 'LR(1): 10 states; LALR(1): 7 states', `const P = augment(parse('S → C C, C → c C | d')), r = lalr(P)
console.log(r.lalrStates === lr(P, 0).states.length ? 'LR(1): ' + r.lr1States + ' states; LALR(1): ' + r.lalrStates + ' states' : 'core mismatch')`),
  js('compiler-design-a-02', 'It is LALR(1) but not SLR(1)', `const P = augment(parse('S → L = R | R, L → * R | id, R → L'))
const slr = slrConflicts(P), la = lalr(P).conflicts
console.log(slr > 0 && la === 0 ? 'It is LALR(1) but not SLR(1)' : 'slr=' + slr + ' lalr=' + la)`),
  js('compiler-design-a-03', '10', `console.log(String(tokens('printf("i = %d, &i = %x", i, &i);').length))`),
  js('compiler-design-a-04', '3', `// Myhill-Nerode: strings are equivalent if every suffix gives the same membership.
const inL = (w) => w.endsWith('ab'), words = (n) => n === 0 ? [''] : words(n - 1).flatMap((w) => [w + 'a', w + 'b'])
const all = [0, 1, 2, 3, 4].flatMap(words), suffixes = [0, 1, 2, 3, 4, 5].flatMap(words)
console.log(String(new Set(all.map((w) => suffixes.map((z) => (inL(w + z) ? 1 : 0)).join(''))).size))`),
  js('compiler-design-a-06', '3', `const code = [['a', []], ['b', []], ['c', ['a', 'b']], ['d', ['c', 'a']], ['e', ['d', 'b']], [null, ['e']]]
let live = new Set(), most = 0
for (const [def, uses] of [...code].reverse()) { if (def) live.delete(def); for (const u of uses) live.add(u); most = Math.max(most, live.size) }
console.log(String(most))`),
  js('compiler-design-a-13', 'S → a S | a', `const options = ['S → a S | a', 'S → a S b | ε', 'S → a B, B → b | c', 'S → A b, A → a | ε']
console.log(options.filter((o) => !isLL1(parse(o))).join(' / '))`),
  js('compiler-design-a-14', '2', `const t = ['id', '+', 'id', '*', 'id'], memo = {}
const count = (i, j) => { const k0 = i + ',' + j; if (k0 in memo) return memo[k0]; let n = j === i ? (t[i] === 'id' ? 1 : 0) : 0
  for (let k = i + 1; k < j; k++) if (t[k] === '+' || t[k] === '*') n += count(i, k - 1) * count(k + 1, j)
  return (memo[k0] = n) }
console.log(String(count(0, t.length - 1)))`),
  js('compiler-design-a-20', 'x ++ + y', `const t = tokens('x+++y'); let x = 1, y = 10; const r = x+++y
console.log(r === 11 && x === 2 ? t.join(' ') : 'parse mismatch')`),
]
