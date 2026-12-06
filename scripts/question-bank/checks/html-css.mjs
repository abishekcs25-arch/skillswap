// HTML/CSS answer-key checks, run in jsdom (a standards-based DOM and CSS cascade
// implementation). For the "what colour is the text" questions, the CSS and HTML blocks
// shown in the question are read from the bank file and rendered as they appear.
// jsdom has no layout engine, so the box-model, flex and grid sizes are checked as
// arithmetic here; they were also measured in a real Chromium (see the commit message).
// Needs jsdom: set CHECK_NODE_PATH to a node_modules folder that has it.
import fs from 'node:fs'
import path from 'node:path'

const bank = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '..', '..', '..', 'supabase', 'seed', 'question-bank', 'html-css.json'), 'utf8'))
const byKey = Object.fromEntries(Object.values(bank.levels).flat().map((q) => [q.key, q]))
const blocks = (key) => [...(byKey[key]?.prompt ?? '').matchAll(/```(\w+)\n([\s\S]*?)\n```/g)].map((m) => m[2])

const DOM = "const { JSDOM } = require('jsdom')\n"
const NAMES = "const NAMES = { 'rgb(255, 0, 0)': 'Red', 'rgb(0, 0, 255)': 'Blue', 'rgb(0, 128, 0)': 'Green', 'rgb(128, 0, 128)': 'Purple', 'rgb(0, 0, 0)': 'Black' }\n"
/** Renders the question's own CSS and HTML and names the computed colour of the "Hi" text. */
const colour = (key, option) => {
  const [styles, markup] = blocks(key)
  return {
    key, lang: 'node', option, needs: ['jsdom'],
    src: DOM + NAMES + `const w = new JSDOM(${JSON.stringify(`<style>${styles}</style><body>${markup}</body>`)}).window
const el = [...w.document.body.querySelectorAll('*')].find((e) => e.childElementCount === 0 && e.textContent.trim() === 'Hi')
console.log(NAMES[w.getComputedStyle(el).color] ?? w.getComputedStyle(el).color)`,
  }
}
const dom = (key, extra, body) => ({ key, lang: 'node', needs: ['jsdom'], src: DOM + body, ...extra })
const js = (key, option, src) => ({ key, lang: 'js', option, src })

export const checks = [
  dom('html-css-b-12', { expect: 'email' }, `const w = new JSDOM('<label for="email">Email</label> <input id="email">').window
console.log(w.document.querySelector('label').control.id)`),
  dom('html-css-b-13', { option: 'submit' }, `const w = new JSDOM('<form><button>Send</button></form>').window
console.log(w.document.querySelector('button').type)`),
  js('html-css-b-15', '24px', `console.log(1.5 * 16 + 'px')`),
  colour('html-css-b-20', 'Blue'),

  colour('html-css-i-01', 'Red'),
  js('html-css-i-03', '250px', `console.log(200 + 2 * 20 + 2 * 5 + 'px')`),
  js('html-css-i-12', '45px', `console.log(20 * 1.5 * 1.5 + 'px')`),
  dom('html-css-i-13', { expect: 'rgb(255, 0, 0) none' }, `const w = new JSDOM('<style>div { color: red; border: 1px solid; }</style><div><p>x</p></div>').window
const s = w.getComputedStyle(w.document.querySelector('p'))
console.log(s.color + ' ' + s.borderTopStyle)`),
  colour('html-css-i-16', 'Purple'),
  dom('html-css-i-17', { expect: '/a /c' }, `const w = new JSDOM('<a href="https://x.dev/a">1</a><a href="http://x.dev/b">2</a><a href="https://y.dev/c">3</a><a href="/https">4</a>').window
console.log([...w.document.querySelectorAll('a[href^="https"]')].map((a) => new URL(a.href).pathname).join(' '))`),
  dom('html-css-i-18', { option: '4' }, `const w = new JSDOM('<ul>' + '<li>x</li>'.repeat(7) + '</ul>').window
console.log(String(w.document.querySelectorAll('li:nth-child(2n + 1)').length))`),

  colour('html-css-a-02', 'Red'),
  colour('html-css-a-03', 'Blue'),
  colour('html-css-a-04', 'Blue'),
  js('html-css-a-05', '200px', `console.log(400 * 0.5 + 'px')`),
  js('html-css-a-06', '150px', `const container = 300, bases = [200, 200], shrink = [1, 1]
const overflow = bases.reduce((a, b) => a + b, 0) - container
const weights = bases.map((b, i) => b * shrink[i]), total = weights.reduce((a, b) => a + b, 0)
console.log(bases[0] - overflow * weights[0] / total + 'px')`),
  js('html-css-a-07', '100px, 100px and 200px', `const free = 400 - 100
console.log('100px, ' + free * 1 / 3 + 'px and ' + free * 2 / 3 + 'px')`),
  colour('html-css-a-18', 'Red'),
  dom('html-css-a-19', { expect: '<p>Hello</p><div>World</div><p></p>' }, `const w = new JSDOM('<body><p>Hello<div>World</div></p></body>').window
console.log(w.document.body.innerHTML)`),
]
