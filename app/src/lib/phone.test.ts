import assert from "node:assert/strict";
import {
  extractRuPhoneDigits,
  formatRuPhone,
  isCompleteRuPhone,
  normalizeRuPhone,
} from "./phone";

assert.equal(formatRuPhone(""), "+7 ");
assert.equal(normalizeRuPhone(""), "");
assert.equal(isCompleteRuPhone(""), false);

assert.equal(formatRuPhone("9"), "+7 (9");
assert.equal(normalizeRuPhone("9"), "+79");
assert.equal(isCompleteRuPhone("9"), false);

assert.equal(formatRuPhone("9991112233"), "+7 (999) 111-22-33");
assert.equal(normalizeRuPhone("9991112233"), "+79991112233");
assert.equal(isCompleteRuPhone("9991112233"), true);

assert.equal(formatRuPhone("89991112233"), "+7 (999) 111-22-33");
assert.equal(normalizeRuPhone("89991112233"), "+79991112233");

assert.equal(formatRuPhone("79991112233"), "+7 (999) 111-22-33");
assert.equal(normalizeRuPhone("79991112233"), "+79991112233");

assert.equal(formatRuPhone("+7 (999) 111-22-33"), "+7 (999) 111-22-33");
assert.equal(normalizeRuPhone("+7 (999) 111-22-33"), "+79991112233");

assert.equal(formatRuPhone("89991112233999"), "+7 (999) 111-22-33");
assert.equal(extractRuPhoneDigits("89991112233999"), "9991112233");

// Paste into pre-filled "+7 " prefix and non-digit filtering
assert.equal(formatRuPhone("+7 +7 (999) 111-22-33"), "+7 (999) 111-22-33");
assert.equal(formatRuPhone("+7 89991112233"), "+7 (999) 111-22-33");
assert.equal(formatRuPhone("+7 abc914def"), "+7 (914");

console.log("phone self-check passed (all assertions ok)");
