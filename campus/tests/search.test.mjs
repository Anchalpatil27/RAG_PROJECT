import test from "node:test";
import assert from "node:assert/strict";
import {
  terms,
  rank,
  passages,
  focus,
  followUp,
  grounded,
} from "../src/search.js";
test("PDF chunk coordinates stay on the right page", () => {
  const lines = [
    "Fees:",
    "Tuition Fee: 80,000 per year",
    "Hostel Fee: 50,000 per year",
    "Hours:",
    "Library opens at 9 AM",
  ];
  const result = passages(
    lines.map((text, i) => ({ text, box: [10, 500 - i * 15, 150, 12] })),
    3,
  );
  assert.equal(result.length, 2);
  assert.equal(result[0].page, 3);
  assert.equal(result[1].boxes[0][1], 455);
  assert.equal(focus(result[0], "What is the hostel fee?"), lines[2]);
  assert.equal(focus(result[0], "What are the fees?"), result[0].text);
});
test("bounded ranked matches and keyword fallback", () => {
  const chunks = [
    { text: "Books for loan", vector: [1, 0] },
    { text: "Attendance", vector: [0, 1] },
  ];
  assert.equal(rank(chunks, "library", [1, 0])[0].text, "Books for loan");
  assert.equal(rank(chunks, "Attendance")[0].text, "Attendance");
  assert.equal(rank(chunks, "volcano").length, 0);
  assert.deepEqual(terms("What is the tuition fee?"), ["tuition", "fee"]);
  assert.equal(rank(Array(8).fill(chunks[0]), "books").length, 3);
});
test("unsupported model claims fall back to text", () => {
  assert.equal(grounded("75%", "Minimum 75% attendance"), "75%");
  assert.equal(grounded("95%", "Minimum 75% attendance"), "");
  assert.equal(grounded("Sunday", "Closed on Monday"), "");
});
test("follow-ups stay in the selected collection", () => {
  const prior = {
    question: "When is the library open?",
    matches: [{}],
    scope: "a",
  };
  assert.match(followUp("And Saturday?", prior, "a"), /library/);
  assert.equal(followUp("And Saturday?", prior, "b"), "And Saturday?");
});
