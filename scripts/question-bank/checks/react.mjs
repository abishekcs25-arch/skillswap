// React answer-key checks. The component code shown in each question is compiled with
// TypeScript's JSX transform and rendered with the project's React 19 into a jsdom
// document, inside act() so effects and state updates flush the way they do in a browser.
// Needs jsdom: set CHECK_NODE_PATH to a node_modules folder that has it.
const HARNESS = `
const { JSDOM } = require('jsdom')
const __dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
globalThis.window = __dom.window
globalThis.document = __dom.window.document
Object.defineProperty(globalThis, 'navigator', { value: __dom.window.navigator, configurable: true })
globalThis.HTMLElement = __dom.window.HTMLElement
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { act: __act } = require('react')
const { createRoot: __createRoot } = require('react-dom/client')
const __container = document.getElementById('root')
const __root = __createRoot(__container)
const show = (el) => __act(async () => { __root.render(el) })
const click = async (times = 1) => {
  for (let i = 0; i < times; i++) {
    await __act(async () => {
      document.querySelector('button').dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    })
  }
}
const wait = (ms) => __act(() => new Promise((r) => setTimeout(r, ms)))
const text = () => __container.textContent
`
const NEEDS = ['jsdom', 'react', 'react-dom']
/** Renders the shown code, runs `steps`, then prints the rendered text (unless steps print). */
const react = (key, option, steps = 'await show(<App />)', { print = true, ...extra } = {}) => ({
  key, lang: 'jsx', option, needs: NEEDS, prefix: HARNESS + '\n',
  suffix: `\n;(async () => {\n${steps}\n${print ? 'console.log(text())' : ''}\nprocess.exit(0)\n})()\n`, ...extra,
})

export const checks = [
  react('react-b-06', 'Hello, Asha!'),
  react('react-b-08', 'Please log in'),
  react('react-b-14', '3', 'await show(<App />)\nawait click(3)'),
  react('react-b-15', 'ABC'),
  react('react-b-19', 'OK'),

  react('react-i-01', '0'),
  react('react-i-02', '1', 'await show(<App />)\nawait click()'),
  react('react-i-03', '2', 'await show(<App />)\nawait click()'),
  react('react-i-11', 'darklight'),
  react('react-i-19', undefined, 'await show(<App />)', { print: false, expect: 'render\neffect' }),

  // The question shows only the hook calls; wrap them in a component and let 3 seconds pass.
  react('react-a-03', undefined, 'await show(<App />)\nawait wait(3300)', {
    expect: '1',
    prefix: HARNESS + "\nimport { useEffect, useState } from 'react'\nfunction App() {\n",
    suffix: '\nreturn <p>{count}</p>\n}\n;(async () => {\nawait show(<App />)\nawait wait(3300)\nconsole.log(text())\nprocess.exit(0)\n})()\n',
  }),
  react('react-a-08', '1', 'await show(<App />)\nawait click(3)'),
  react('react-a-11', '0', 'await show(<App />)\nawait click(3)'),
  react('react-a-14', '1', 'await show(<App />)\nawait click()'),
  react('react-a-15', undefined, 'await show(<Tracker n={0} />)\nawait show(<Tracker n={1} />)', { print: false, expect: 'effect 0\ncleanup 0\neffect 1' }),
  react('react-a-19', '0', 'await show(<App />)\nawait click()', { print: false }),
  react('react-a-20', 'INPUT', 'await show(<App />)', { print: false }),
]
