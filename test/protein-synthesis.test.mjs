import test from "node:test";
import assert from "node:assert/strict";
import { synthesis } from "../site/js/models/protein-synthesis.js";
import { translationPose } from "../site/js/lessons/protein-scene.js";

test("鋳型鎖から相補的なRNAを作り、AUGから読み、終止コドンは鎖に含めない", () => {
  const { dna, rna, chain, steps } = synthesis("normal");
  assert.equal(dna.join(""), "TACCGAATACCAAAGATT");
  assert.deepEqual(rna, ["AUG", "GCU", "UAU", "GGU", "UUC", "UAA"]);
  assert.deepEqual(chain.map(([symbol]) => symbol), ["Met", "Ala", "Tyr", "Gly", "Phe"]);
  assert.deepEqual(steps.filter(s => s.event === "stop").map(s => s.index), [5]);
  assert.equal(steps.at(-1).count, 5);
});

test("鎖はtRNAの到着ではなく結合で1個伸び、転位では長さが変わらない", () => {
  const { steps } = synthesis("normal");
  const elongation = steps.filter(s => s.phase === "翻訳" && s.index > 0);
  for (let i = 1; i <= 4; i++) {
    const stages = elongation.filter(s => s.index === i);
    assert.deepEqual(stages.map(s => [s.event, s.count]), [
      ["arrival", i], ["bond", i + 1], ["exit", i + 1], ["shift", i + 1],
    ]);
  }
});

test("3番目が終止なら、それ以降のコドンは読まず、残りのmRNAは消えない", () => {
  const { rna, chain, steps } = synthesis("early");
  assert.deepEqual(rna, ["AUG", "GCU", "UAA", "GGU", "UUC", "UAA"]);
  assert.deepEqual(chain.map(([symbol]) => symbol), ["Met", "Ala"]);
  assert.ok(steps.filter(s => ["翻訳", "終結"].includes(s.phase)).every(s => s.index <= 2 && s.count <= 2));
  assert.equal(steps.at(-1).event, "released");
  assert.equal(steps.at(-1).count, 2);
  assert.throws(() => synthesis("unknown"), RangeError);
});

test("鎖の末端が結合でA部位へ、転位でP部位へ移り、終止では運搬役が変わる", () => {
  for (const example of ["normal", "early"]) {
    const { steps, chain } = synthesis(example);
    const pose = (step, fraction) => translationPose(step, fraction, chain.length);
    for (const [i, step] of steps.entries()) {
      if (step.event !== "bond") continue;
      const bound = pose(step, 0);
      assert.equal(bound.points.at(-1)[0], bound.x);
      assert.deepEqual(pose(step, 1).points, pose(steps[i + 1], 0).points);
      assert.equal(pose(step, 1).points.at(-1)[0], bound.px);
      assert.equal(pose(steps[i + 1], 1).exit, 1);
      assert.equal(pose(steps[i + 2], 1).factor, step.count === chain.length);
    }
  }
});
