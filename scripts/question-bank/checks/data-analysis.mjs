// Data Analysis answer-key checks. pandas questions run the exact code shown; the
// statistics questions are computed with Python's statistics module or plain JS,
// and the SQL questions run in SQLite.
const pandas = (key, option) => ({ key, lang: 'pandas', option })
const stats = (key, option, body) => ({ key, lang: 'python', option, src: 'import math, statistics as st\n' + body })
const js = (key, option, body) => ({ key, lang: 'js', option, src: body })
const sqlShown = (key, extra) => ({ key, lang: 'sql', ...extra })

export const checks = [
  stats('data-analysis-b-01', '3', 'print(st.median([2, 3, 3, 5, 100]))'),
  { ...stats('data-analysis-b-01', undefined, 'print(st.mean([2, 3, 3, 5, 100]))'), expect: '22.6' },
  stats('data-analysis-b-02', '3', 'print(st.mode([1, 2, 2, 3, 3, 3, 4]))'),
  stats('data-analysis-b-04', '8', 'xs = [4, 9, 1, 7]\nprint(max(xs) - min(xs))'),
  pandas('data-analysis-b-06', '(3, 2)'),
  stats('data-analysis-b-13', '25%', 'print(f"{45 / 180:.0%}")'),
  { key: 'data-analysis-b-15', lang: 'sql', option: '2', src: "CREATE TABLE orders (amount INTEGER);\nINSERT INTO orders VALUES (50), (150), (200), (80);\nSELECT COUNT(*) FROM orders WHERE amount > 100" },
  pandas('data-analysis-b-20', '3'),

  stats('data-analysis-i-01', '2', 'sd = st.pstdev([2, 4, 4, 4, 5, 5, 7, 9])\nassert sd == 2\nprint(int(sd))'),
  pandas('data-analysis-i-02', '2.14 2.0'),
  pandas('data-analysis-i-03', '15.0'),
  pandas('data-analysis-i-04', '2'),
  pandas('data-analysis-i-05', '3 2'),
  pandas('data-analysis-i-06', '2.0'),
  js('data-analysis-i-09', '35', 'const q1 = 10, q3 = 20, iqr = q3 - q1\nconsole.log(String(q3 + 1.5 * iqr))'),
  stats('data-analysis-i-10', '4', 'print(int(st.median([1, 3, 5, 7])))'),
  sqlShown('data-analysis-i-11', { expect: 'North; South' }),
  sqlShown('data-analysis-i-12', { expect: '1|5; 2|15; 3|35' }),
  js('data-analysis-i-13', '0.4', 'console.log(String((30 - 10) / (60 - 10)))'),
  js('data-analysis-i-14', '-2.5', 'console.log(String((45 - 50) / 2))'),
  pandas('data-analysis-i-18', '4.0'),

  js('data-analysis-a-04', 'About 64%', "console.log('About ' + Math.round((1 - 0.95 ** 20) * 100) + '%')"),
  js('data-analysis-a-05', '1', 'console.log(String(10 / Math.sqrt(100)))'),
  pandas('data-analysis-a-06', '[0, 0, 0]'),
  pandas('data-analysis-a-07', '[2.0, 2.0, 5.0]'),
  pandas('data-analysis-a-08', '6'),
  pandas('data-analysis-a-09', '[3, 7]'),
  pandas('data-analysis-a-10', '[nan, 1.5, 2.5, 3.5]'),
  sqlShown('data-analysis-a-11', { expect: '2' }),
  { key: 'data-analysis-a-12', lang: 'sql', expect: '15|3|2', src: 'CREATE TABLE scores (score INTEGER);\nINSERT INTO scores VALUES (10), (NULL), (20);\nSELECT AVG(score), COUNT(*), COUNT(score) FROM scores' },
  pandas('data-analysis-a-14', '(4, 3)'),
  pandas('data-analysis-a-19', '0.98 1.0'),
  js('data-analysis-a-20', 'About 6.86', "console.log('About ' + ((3 * 8 + 4 * 6) / 7).toFixed(2))"),
]
