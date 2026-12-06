// Embedded Systems answer-key checks. C snippets are compiled with zig cc for wasm32
// (a 32-bit, little-endian target like most microcontrollers) and run under WASI; the
// electrical and timing answers are recomputed.
const C_PRELUDE = { prefix: '#include <stdio.h>\n#include <stdint.h>\n\nint main(void) {\n', suffix: '\nreturn 0;\n}\n' }
const cSnippet = (key, option, extra = {}) => ({ key, lang: 'c', option, ...C_PRELUDE, ...extra })
const js = (key, option, src) => ({ key, lang: 'js', option, src })

export const checks = [
  cSnippet('embedded-systems-b-03', '8'),
  cSnippet('embedded-systems-b-04', '251'),
  { key: 'embedded-systems-b-05', lang: 'c', expect: '1 0', src: '#include <stdio.h>\n#include <stdint.h>\nint main(void) {\n  uint8_t reg = 0xF0;\n  reg ^= (1 << 0);\n  uint8_t once = reg & 1;\n  reg ^= (1 << 0);\n  printf("%u %u", once, reg & 1);\n  return reg == 0xF0 ? 0 : 1;\n}\n' },
  js('embedded-systems-b-08', '1,024', `console.log((2 ** 10).toLocaleString('en-US'))`),
  js('embedded-systems-b-09', '1.65 V', `console.log((512 * 3.3 / 1024).toFixed(2) + ' V')`),
  js('embedded-systems-b-10', '1.25 V', `console.log(0.25 * 5 + ' V')`),
  js('embedded-systems-b-15', '47', `console.log(String(0x2F))`),
  cSnippet('embedded-systems-b-18', '4'),
  js('embedded-systems-b-19', '2.5 V', `console.log(5 * 10 / (10 + 10) + ' V')`),

  js('embedded-systems-i-05', '960', `console.log(String(9600 / (1 + 8 + 1)))`),
  js('embedded-systems-i-06', '250', `const tick = 64 / 16e6; console.log(String(Math.round(1e-3 / tick)))`),
  cSnippet('embedded-systems-i-07', '8'),
  cSnippet('embedded-systems-i-08', '78'),
  cSnippet('embedded-systems-i-09', '10'),
  js('embedded-systems-i-10', 'More than 10 kHz', `console.log('More than ' + 2 * 5 + ' kHz')`),
  js('embedded-systems-i-17', '384', `console.log(String(1.5 * 2 ** 8))`),
  cSnippet('embedded-systems-i-18', '-1'),
  cSnippet('embedded-systems-i-20', 'false'),

  js('embedded-systems-a-03', 'About 78%', `const n = 3; console.log('About ' + Math.round(n * (2 ** (1 / n) - 1) * 100) + '%')`),
  cSnippet('embedded-systems-a-09', '0'),
  js('embedded-systems-a-12', 'About 0.81 mV', `console.log('About ' + (3.3 / 4096 * 1000).toFixed(2) + ' mV')`),
  js('embedded-systems-a-13', 'About 167 days', `console.log('About ' + Math.round(2000 / 0.5 / 24) + ' days')`),
  js('embedded-systems-a-14', 'About 0.11 mA', `console.log('About ' + (0.01 * 10 + 0.99 * 0.010).toFixed(2) + ' mA')`),
]
