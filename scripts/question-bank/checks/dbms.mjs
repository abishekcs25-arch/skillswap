// DBMS answer-key checks. SQL checks run the exact query shown in the question
// (after `prefix` creates the tables described in it) in SQLite via node:sqlite.
const q = (key, option, prefix) => ({ key, lang: 'sql', option, prefix })
const js = (key, option, src) => ({ key, lang: 'js', option, src })

// Attribute-closure helpers shared by the functional-dependency checks.
const FD = `
const closure = (attrs, fds) => { const c = new Set(attrs); let grew = true
  while (grew) { grew = false; for (const [l, r] of fds) if ([...l].every((a) => c.has(a)) && ![...r].every((a) => c.has(a))) { for (const a of r) c.add(a); grew = true } }
  return c }
const subsets = (xs) => xs.reduce((acc, x) => acc.concat(acc.map((s) => s + x)), [''])
const keysOf = (R, fds) => { const supers = subsets([...R]).filter((s) => s && closure(s, fds).size === R.length)
  return supers.filter((s) => !supers.some((t) => t !== s && [...t].every((a) => s.includes(a)))) }
`

export const checks = [
  q('dbms-b-04', '3|2', 'CREATE TABLE t (x INT); INSERT INTO t VALUES (1), (NULL), (3);\n'),
  q('dbms-b-07', '0', 'CREATE TABLE t (x INT); INSERT INTO t VALUES (1), (NULL), (3);\n'),
  { key: 'dbms-b-08', lang: 'sql', option: '3', src: "CREATE TABLE people (city TEXT); INSERT INTO people VALUES ('Pune'), ('Delhi'), ('Pune'), ('Goa'), ('Delhi');\nSELECT COUNT(*) FROM (SELECT DISTINCT city FROM people);" },
  q('dbms-b-12', '20', 'CREATE TABLE scores (marks INT); INSERT INTO scores VALUES (10), (20), (30), (NULL);\n'),
  q('dbms-b-15', '2', "CREATE TABLE people (name TEXT); INSERT INTO people VALUES ('Asha'), ('Ravi'), ('Anil'), ('Meera');\n"),
  { key: 'dbms-b-20', lang: 'sql', option: '3', src: "CREATE TABLE emp (dept TEXT); INSERT INTO emp VALUES ('A'), ('B'), ('A'), ('C'), ('B'), ('A');\nSELECT COUNT(*) FROM (SELECT dept, COUNT(*) FROM emp GROUP BY dept);" },

  { key: 'dbms-i-01', lang: 'sql', option: '3', src: "CREATE TABLE emp (id INT, dept_id INT); INSERT INTO emp VALUES (1, 1), (2, 2), (3, 9);\nCREATE TABLE dept (id INT, name TEXT); INSERT INTO dept VALUES (1, 'X'), (2, 'Y');\nSELECT COUNT(*) FROM (SELECT e.id, d.name FROM emp e LEFT JOIN dept d ON e.dept_id = d.id);" },
  q('dbms-i-02', 'A', "CREATE TABLE emp (name TEXT, dept TEXT); INSERT INTO emp VALUES ('Asha', 'A'), ('Ravi', 'B'), ('Anil', 'A'), ('Meera', 'C'), ('Dev', 'A');\n"),
  js('dbms-i-03', 'A', FD + `console.log(keysOf('ABCD', [['A', 'B'], ['B', 'C'], ['C', 'D']]).join(' '))`),
  q('dbms-i-10', '2', "CREATE TABLE emp (name TEXT, dept TEXT, salary INT); INSERT INTO emp VALUES ('Asha', 'A', 50), ('Ravi', 'A', 70), ('Anil', 'B', 40), ('Meera', 'B', 60), ('Dev', 'B', 80);\n"),
  q('dbms-i-11', '2', 'CREATE TABLE a (x INT); CREATE TABLE b (x INT); INSERT INTO a VALUES (1), (2); INSERT INTO b VALUES (1), (2);\n'),
  q('dbms-i-12', '4', "CREATE TABLE R (A INT, B TEXT); INSERT INTO R VALUES (1, 'x'), (2, 'y'), (3, 'x');\nCREATE TABLE S (B TEXT, C INT); INSERT INTO S VALUES ('x', 10), ('x', 20), ('z', 30);\n"),
  { key: 'dbms-i-17', lang: 'sql', option: '2', src: "CREATE TABLE emp (dept TEXT); INSERT INTO emp VALUES ('A'), (NULL), ('A'), (NULL);\nSELECT COUNT(*) FROM (SELECT dept, COUNT(*) FROM emp GROUP BY dept);" },

  q('dbms-a-01', '0', 'CREATE TABLE t (x INT); INSERT INTO t VALUES (1), (2), (3); CREATE TABLE s (y INT); INSERT INTO s VALUES (2), (NULL);\n'),
  js('dbms-a-02', '8', FD + `const R = 'ABCD', fds = [['A', 'BCD']]
console.log(String(subsets([...R]).filter((s) => s && closure(s, fds).size === R.length).length))`),
  js('dbms-a-03', '3', FD + `console.log(String(keysOf('ABCD', [['A', 'B'], ['B', 'C'], ['C', 'A']]).length))`),
  js('dbms-a-04', '3NF', FD + `const R = 'ABC', fds = [['AB', 'C'], ['C', 'B']], keys = keysOf(R, fds), prime = new Set(keys.join(''))
const isSuper = (l) => closure(l, fds).size === R.length
const bcnf = fds.every(([l]) => isSuper(l)), nf3 = fds.every(([l, r]) => isSuper(l) || [...r].every((a) => prime.has(a)))
console.log(bcnf ? 'BCNF' : nf3 ? '3NF' : 'below 3NF')`),
  js('dbms-a-05', 'No; its precedence graph has the cycle T1 → T2 → T1', `const ops = [[1, 'r', 'X'], [2, 'w', 'X'], [1, 'w', 'X']], edges = new Set()
for (let i = 0; i < ops.length; i++) for (let j = i + 1; j < ops.length; j++) { const [a, oa, xa] = ops[i], [b, ob, xb] = ops[j]
  if (a !== b && xa === xb && (oa === 'w' || ob === 'w')) edges.add(a + '>' + b) }
console.log(edges.has('1>2') && edges.has('2>1') ? 'No; its precedence graph has the cycle T1 → T2 → T1' : 'acyclic')`),
  js('dbms-a-09', '64', `let p = 1; while (8 * (p + 1) + 8 * p <= 1024) p++; console.log(String(p))`),
  js('dbms-a-10', '3', `let nodes = Math.ceil(1000000 / 100), levels = 1; while (nodes > 1) { nodes = Math.ceil(nodes / 100); levels++ } console.log(String(levels))`),
  js('dbms-a-12', '5,100', `const bR = 100, bS = 500, M = 12, cost = bR + Math.ceil(bR / (M - 2)) * bS; console.log(cost.toLocaleString('en-US'))`),
  q('dbms-a-15', '60', 'CREATE TABLE sales (day INT, amount INT); INSERT INTO sales VALUES (1, 10), (2, 20), (3, 30);\n'),
  q('dbms-a-16', '3|2', "CREATE TABLE results (name TEXT, score INT); INSERT INTO results VALUES ('Asha', 90), ('Ravi', 90), ('Anil', 80);\n"),
  q('dbms-a-17', '200', 'CREATE TABLE emp (salary INT); INSERT INTO emp VALUES (100), (300), (300), (200);\n'),
]
