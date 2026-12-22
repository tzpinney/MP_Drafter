// app.js is a plain browser script, so it runs here inside a tiny stand-in for the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");

function loadApp() {
  const els = {};
  const el = () => ({
    value: "", textContent: "", innerHTML: "", hidden: false, checked: false, style: {}, dataset: {},
    addEventListener() {}, setAttribute() {}, append() {}, appendChild() {},
  });
  const $ = id => (els[id] ||= el());
  const context = vm.createContext({
    document: { getElementById: $, createElement: el, querySelectorAll: () => [], head: el() },
    window: {}, navigator: {},
    fetch: async () => ({ ok: false, status: 404 }),
    setTimeout, clearTimeout,
  });
  vm.runInContext(read("app.js"), context);
  return { $, run: code => vm.runInContext(code, context) };
}

test("every postcode in the data gets a state for the signature line", () => {
  const { run } = loadApp();
  const state = run("stateForPostcode");
  const missing = Object.keys(JSON.parse(read("data/localities.json"))).filter(pc => !state(pc));
  assert.deepEqual(missing, []);
  assert.equal(state("2899"), "NSW"); // Norfolk Island
  assert.equal(state("2600"), "ACT");
  assert.equal(state("3757"), "VIC");
  assert.equal(state("0800"), "NT");
  assert.equal(state("375"), "");
});

test("suburb and postcode resolve to a single MP, a choice, or manual entry", () => {
  const { $, run } = loadApp();
  const resolve = () => JSON.parse(run("JSON.stringify(resolve())"));
  assert.deepEqual(resolve(), { mode: "empty" });
  $("postcode").value = "3757"; $("suburb").value = " whittlesea ";
  assert.deepEqual(resolve(), { mode: "found", electorate: "McEwen" });
  run(`MPS = { A: {}, B: {} }; LOCALITIES = { "1000": { X: ["A", "B", "NoMp"] } }`);
  $("postcode").value = "1000"; $("suburb").value = "X";
  assert.deepEqual(resolve(), { mode: "choice", list: ["A", "B"] });
  run(`state.chosen = "B"`);
  assert.deepEqual(resolve(), { mode: "found", electorate: "B" });
  $("postcode").value = "9999";
  assert.deepEqual(resolve(), { mode: "manual" });
});

test("the letter greets the MP and carries the voter's words and signature", () => {
  const { $, run } = loadApp();
  $("postcode").value = "3757"; $("suburb").value = "Whittlesea"; $("name").value = "Sam Taylor";
  $("personal").value = "My own paragraph.";
  const letter = run("compose()");
  assert.ok(letter.startsWith("Dear Mr Mitchell,"));
  assert.match(letter, /constituent of McEwen/);
  assert.match(letter, /My own paragraph\./);
  assert.ok(letter.endsWith("Sam Taylor\n[Street address]\nWhittlesea VIC 3757"));
  assert.doesNotMatch(letter, /\{(years|electorate)\}/);
});

test("a pasted AI draft never ends up with two greetings or sign-offs", () => {
  for (const signoff of ["Yours sincerely,", "Yours faithfully,", "Kind regards,", "Sincerely,"]) {
    const { $, run } = loadApp();
    $("aiPaste").value = `Dear Mr Mitchell,\n\nThe body.\n\n${signoff}\n[Name]`;
    $("useAi").onclick();
    assert.equal(run("state.aiBody"), "The body.", signoff);
  }
});

test("the AI prompt never carries the voter's name or address", () => {
  const { $, run } = loadApp();
  Object.assign($("name"), { value: "Sam Taylor" });
  $("street").value = "1 Example St"; $("email").value = "sam@example.com";
  $("postcode").value = "3757"; $("suburb").value = "Whittlesea";
  const prompt = run("aiPrompt()");
  assert.doesNotMatch(prompt, /Sam Taylor|Example St|sam@example|Whittlesea|3757/);
  assert.match(prompt, /Member for McEwen/);
});
