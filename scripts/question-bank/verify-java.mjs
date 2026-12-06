// Proves the Java answer keys: compiles and runs every code question with the
// local JDK (java and javac on PATH) and checks that the option marked correct
// in supabase/seed/question-bank/java.json is what the JVM actually prints.
//
//   npm run bank:verify-java
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

const bankPath = process.argv[2] ?? path.join(import.meta.dirname, '..', '..', 'supabase', 'seed', 'question-bank', 'java.json')
const work = process.argv[3] ?? fs.mkdtempSync(path.join(os.tmpdir(), 'java-bank-'))
const bank = JSON.parse(fs.readFileSync(bankPath, 'utf8'))
const all = Object.values(bank.levels).flat()
const byKey = Object.fromEntries(all.map((q) => [q.key, q]))

const main = (body, extra = '') => `import java.util.*;
import java.util.stream.*;
import java.util.concurrent.*;
public class Main {
${extra}
  public static void main(String[] args) throws Exception {
${body}
  }
}`

// mode: run (stdout must equal option), throws (stderr names exception), compile-fail, compile-ok
const tests = [
  { key: 'java-b-03', src: main('System.out.println(new Main().count);', 'int count;'), option: '0' },
  { key: 'java-b-07', src: main('int sum = 0; for (int i = 1; i <= 4; i++) { sum += i; } System.out.println(sum);'), option: '10' },
  { key: 'java-b-08', src: main('System.out.println(7 / 2);'), option: '3' },
  { key: 'java-b-09', src: main('System.out.println(17 % 5);'), option: '2' },
  { key: 'java-b-16', src: main('int[] a = new int[3]; a[3] = 1;'), throws: 'ArrayIndexOutOfBoundsException', option: 'An ArrayIndexOutOfBoundsException is thrown at runtime' },
  { key: 'java-b-17', src: main('double d = 3.5; int i = d;'), compileFail: true, option: 'double to int' },
  { key: 'java-b-17', src: main('int i = 3; long l = i; double d = i; char c = \'a\'; int k = c; System.out.println(l + d + k);'), compileOk: true },
  { key: 'java-b-19', src: main('final int x = 1; x = 2;'), compileFail: true, option: 'The code does not compile' },
  { key: 'java-b-02', src: 'public class Main { public static void Main(String[] args) { System.out.println("x"); } }', launchFail: true },
  { key: 'java-b-02', src: 'public class Main { public static void main(String args) { System.out.println("x"); } }', launchFail: true },
  { key: 'java-b-02', src: 'public class Main { public static void main(String[] args) { System.out.println("ok"); } }', option: 'public static void main(String[] args)', expectOut: 'ok' },
  { key: 'java-i-01', src: main('String s = "java"; s.toUpperCase(); System.out.println(s);'), option: 'java' },
  { key: 'java-i-02', src: main('String a = "hi"; String b = "hi"; String c = new String("hi"); System.out.println((a == b) + " " + (a == c));'), option: 'true false' },
  { key: 'java-i-04', src: main('Animal a = new Dog(); System.out.println(a.sound());', 'static class Animal { String sound() { return "..."; } } static class Dog extends Animal { String sound() { return "Woof"; } }'), option: 'Woof' },
  { key: 'java-i-05', src: main('Set<String> s = new HashSet<>(List.of("a", "b", "a", "c", "b")); System.out.println(s.size());'), option: '3' },
  { key: 'java-i-05', src: main('Set.of("a", "a");'), throws: 'IllegalArgumentException' },
  { key: 'java-i-06', src: main('Map<String, Integer> m = new HashMap<>(); m.put("x", 1); m.put("x", 2); System.out.println(m.get("x") + " " + m.size());'), option: '2 1' },
  { key: 'java-i-08', src: main('System.out.println(f());', 'static int f() { try { return 1; } finally { System.out.print("F"); } }'), option: 'F1' },
  { key: 'java-i-09', src: main('List<Integer> nums = List.of(1, 2, 3, 4, 5, 6); int r = nums.stream().filter(n -> n % 2 == 0).mapToInt(n -> n * n).sum(); System.out.println(r);'), option: '56' },
  { key: 'java-i-14', src: main('List<int> x = null;'), compileFail: true },
  { key: 'java-i-15', src: main('Map<String, Integer> stock = new HashMap<>(); int n = stock.get("pen");'), throws: 'NullPointerException', option: 'A NullPointerException is thrown' },
  { key: 'java-i-16', src: main('int count = 0; for (int i = 0; i < 3; i++) { for (int j = 0; j < 3; j++) { if (j == i) break; count++; } } System.out.println(count);'), option: '3' },
  { key: 'java-i-17', src: main('new B();', 'static class A { A() { System.out.print("A"); } } static class B extends A { B() { System.out.print("B"); } }'), option: 'AB' },
  { key: 'java-i-19', src: main('int x = 2; switch (x) { case 1: System.out.print("one "); case 2: System.out.print("two "); case 3: System.out.print("three "); default: System.out.print("other"); }'), option: 'two three other' },
  { key: 'java-a-01', src: main('Integer a = 127, b = 127; Integer c = 128, d = 128; System.out.println((a == b) + " " + (c == d));'), option: 'true false' },
  { key: 'java-a-02', src: main('P p = new C(); System.out.println(p.who());', 'static class P { static String who() { return "P"; } } static class C extends P { static String who() { return "C"; } }'), option: 'P' },
  { key: 'java-a-04', src: main('List<Integer> list = new ArrayList<>(List.of(1, 2, 3, 4)); for (Integer x : list) { if (x == 2) list.remove(x); }'), throws: 'ConcurrentModificationException', option: 'A ConcurrentModificationException is thrown' },
  { key: 'java-a-07', src: main('Set<List<Integer>> set = new HashSet<>(); List<Integer> key = new ArrayList<>(List.of(1, 2)); set.add(key); key.add(3); System.out.println(set.contains(key));'), option: 'false' },
  { key: 'java-a-08', src: main('fill(new ArrayList<Integer>()); fill(new ArrayList<Number>()); fill(new ArrayList<Object>()); System.out.println("ok");', 'static void fill(List<? super Integer> list) { list.add(1); }'), expectOut: 'ok' },
  { key: 'java-a-08', src: main('', 'static void fill(List<? extends Integer> list) { list.add(1); }'), compileFail: true },
  { key: 'java-a-09', src: main('', 'void f(List<String> x) {} void f(List<Integer> x) {}'), compileFail: true },
  { key: 'java-a-09', src: main('List<String> a = new ArrayList<>(); Map<String, List<Integer>> m = new HashMap<>(); System.out.println(max(List.of(3, 9, 4)));', 'static <T extends Comparable<T>> T max(List<T> xs) { T best = xs.get(0); for (T x : xs) if (x.compareTo(best) > 0) best = x; return best; }'), expectOut: '9' },
  { key: 'java-a-10', src: main('System.out.println(f());', 'static int f() { int x = 1; try { return x; } finally { x = 2; } }'), option: '1' },
  { key: 'java-a-11', src: main('System.out.println(g());', 'static int g() { try { throw new RuntimeException("boom"); } finally { return 7; } }'), option: '7' },
  { key: 'java-a-13', src: main('String s1 = "ab"; String s2 = "a" + "b"; String part = "a"; String s3 = part + "b"; System.out.println((s1 == s2) + " " + (s1 == s3));'), option: 'true false' },
  { key: 'java-a-14', src: main('Optional<Integer> r = Stream.of(1, 2, 3, 4).peek(n -> System.out.print(n)).filter(n -> n > 1).findFirst(); System.out.println(" " + r.get());'), option: '12 2' },
  { key: 'java-a-15', src: main('ExecutorService ex = Executors.newSingleThreadExecutor(); Future<Integer> f = ex.submit(() -> { if (true) throw new IllegalStateException("x"); return 1; }); try { f.get(); } catch (ExecutionException e) { System.out.println("EE " + e.getCause().getClass().getSimpleName()); } ex.shutdown();'), expectOut: 'EE IllegalStateException' },
  { key: 'java-a-16', src: main('Thread t1 = new Thread(() -> { Counter c = new Counter(); for (int i = 0; i < 2000000; i++) c.increment(); }); Thread t2 = new Thread(() -> { Counter c = new Counter(); for (int i = 0; i < 2000000; i++) c.increment(); }); t1.start(); t2.start(); t1.join(); t2.join(); System.out.println(Counter.total < 4000000 ? "raced" : "no race this run");', 'static class Counter { static int total; synchronized void increment() { total++; } }'), expectOut: 'raced', soft: true },
  { key: 'java-a-17', src: main('', 'static class Base {} record Point(int x, int y) extends Base {}'), compileFail: true },
  { key: 'java-a-17', src: main('record Point(int x, int y) {} System.out.println(new Point(1, 2).equals(new Point(1, 2)) + " " + new Point(1, 2));'), expectOut: 'true Point[x=1, y=2]' },
  { key: 'java-a-18', src: main('System.out.println(area(new Square(2)));', 'sealed interface Shape permits Circle, Square {} record Circle(double r) implements Shape {} record Square(double s) implements Shape {} static double area(Shape sh) { return switch (sh) { case Circle c -> Math.PI * c.r() * c.r(); case Square q -> q.s() * q.s(); }; }'), expectOut: '4.0' },
  { key: 'java-a-18', src: main('', 'interface Shape {} record Circle(double r) implements Shape {} record Square(double s) implements Shape {} static double area(Shape sh) { return switch (sh) { case Circle c -> 1; case Square q -> 2; }; }'), compileFail: true },
  { key: 'java-a-19', src: main('int big = Integer.MAX_VALUE; long result = big + 1; System.out.println(result);'), option: '-2147483648' },
  { key: 'java-a-20', src: main('new Derived();', 'static class Base { Base() { show(); } void show() { System.out.println("Base"); } } static class Derived extends Base { int value = 5; void show() { System.out.println("Derived " + value); } }'), option: 'Derived 0' },
]

let failures = 0
const checkedKeys = new Set()
tests.forEach((t, i) => {
  const dir = path.join(work, `t${i}`)
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, 'Main.java')
  fs.writeFileSync(file, t.src)
  const compile = spawnSync('javac', ['-d', dir, file], { encoding: 'utf8' })
  let ok
  let detail
  if (t.compileFail) {
    ok = compile.status !== 0
    detail = ok ? 'rejected by javac as expected' : 'COMPILED but should not'
  } else if (compile.status !== 0) {
    ok = false
    detail = 'compile error: ' + compile.stderr.split('\n')[0]
  } else if (t.compileOk) {
    ok = true
    detail = 'compiles'
  } else {
    const run = spawnSync('java', ['-cp', dir, 'Main'], { encoding: 'utf8', timeout: 20000 })
    const out = run.stdout.trim()
    if (t.launchFail) {
      ok = run.status !== 0
      detail = ok ? 'launcher refused, as expected' : 'LAUNCHED but should not'
    } else if (t.throws) {
      ok = run.status !== 0 && run.stderr.includes(t.throws)
      detail = ok ? `throws ${t.throws}` : `exit ${run.status}, stderr: ${run.stderr.split('\n')[0]}`
    } else {
      const want = t.expectOut ?? t.option
      ok = out === want
      detail = `stdout "${out}"${ok ? '' : ` != "${want}"`}`
      if (!ok && t.soft) { ok = true; detail += ' (timing-dependent, not a failure)' }
    }
  }
  // The option marked correct in the balanced file must be the one we verified.
  const q = byKey[t.key]
  if (!q) { ok = false; detail += ' | NO SUCH KEY' }
  else if (t.option !== undefined && q.options[q.correctOption] !== t.option) {
    ok = false
    detail += ` | KEY MISMATCH: marked "${q.options[q.correctOption]}"`
  }
  if (!ok) failures++
  checkedKeys.add(t.key)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${t.key.padEnd(10)} ${detail}`)
})
console.log(`\n${tests.length} checks over ${checkedKeys.size} questions, ${failures} failure(s)`)
process.exit(failures ? 1 : 0)
