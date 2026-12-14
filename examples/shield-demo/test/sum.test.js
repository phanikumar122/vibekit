// Minimal assertion harness using only Node built-ins (no deps to install).
const assert = require('node:assert');

const sum = (a, b) => a + b;

assert.strictEqual(sum(1, 2), 3);
assert.strictEqual(sum(-1, 1), 0);

console.log('sum.test.js: 2 assertions passed');
