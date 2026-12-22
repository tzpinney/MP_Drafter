import { test } from "node:test";
import assert from "node:assert/strict";
import { aphUrl, parseCsv } from "../scripts/build-mps.mjs";

test("only Parliament's own https addresses are fetched", () => {
  assert.equal(aphUrl("https://static.aph.gov.au/a.csv"), "https://static.aph.gov.au/a.csv");
  assert.equal(aphUrl("/-/media/a.csv"), "https://www.aph.gov.au/-/media/a.csv");
  for (const bad of ["http://www.aph.gov.au/a", "https://example.com/a", "https://aph.gov.au.example.com/a",
    "https://evilaph.gov.au/a", "//127.0.0.1/a", "https://www.aph.gov.au@example.com/a", "file:///etc/passwd"]) {
    assert.throws(() => aphUrl(bad), /Refusing/, bad);
  }
});

test("CSV fields keep quoted commas and quotes", () => {
  assert.deepEqual(parseCsv('a,b,c\r\n"x, y","say ""hi""",\r\n\r\n1,2,3'), [["a", "b", "c"], ["x, y", 'say "hi"', ""], ["1", "2", "3"]]);
});
