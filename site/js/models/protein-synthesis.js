// 架空の短い翻訳領域。鋳型鎖は左から 3′ → 5′。
const templates = {
  normal: "TAC CGA ATA CCA AAG ATT",
  early: "TAC CGA ATT CCA AAG ATT",
};
const complement = { A: "U", T: "A", C: "G", G: "C" };
const aminoAcids = {
  AUG: ["Met", "メチオニン"],
  GCU: ["Ala", "アラニン"],
  UAU: ["Tyr", "チロシン"],
  GGU: ["Gly", "グリシン"],
  UUC: ["Phe", "フェニルアラニン"],
  UAA: null,
};

export function synthesis(example) {
  if (!Object.hasOwn(templates, example)) throw new RangeError("配列の例を選んでください。");
  const dna = templates[example].split(" ");
  const rna = dna.map(triplet => triplet.replace(/./g, base => complement[base]));
  const steps = [];
  const add = (phase, event, index, count, seconds, title, text) => {
    steps.push({ phase, event, index, count, seconds, title, text });
  };
  add("核内", "unwind", 0, 0, 6, "核の中に収まるDNA",
    "DNAはヒストンというタンパク質に巻きつき、ヌクレオソームを作ります。これが連なって、核の中でクロマチンを形作ります。");
  add("核内", "open", 0, 0, 3, "DNAの一部がほどける",
    "巻きつきがゆるむと、DNAにほかの分子が近づきやすくなります。次は、遺伝子の情報をRNAに写し取る「転写」を拡大して見てみましょう。");
  for (const [i, triplet] of dna.entries()) {
    add("転写", "copy", i, 0, 2, i === 0 ? "DNAの片方を読み取る" : `${triplet} から ${rna[i]} へ`,
      `RNAポリメラーゼがDNAの鋳型鎖を読み、${triplet} に対応する ${rna[i]} をRNAの伸びる端（3′側）に順に加えます。`);
  }
  add("転写", "copied", dna.length, 0, 2, "RNAの写しができた",
    "鋳型のAに対して、RNAにはTではなくUが入ります。ここでは、写しのうち翻訳される部分と終止コドンを拡大しています。");
  add("核外輸送", "export", 0, 0, 4, "核膜の孔を通る",
    "加工を終えたmRNA（メッセンジャーRNA）が、核膜孔を通って細胞質へ移ります。元のDNAは核の中に残ります。");
  add("核外輸送", "outside", 0, 0, 2, "細胞質で読み手と出会う",
    "次に働くのはリボソームです。mRNAの塩基を3文字ずつ、ひとまとまりのコドンとして読み取ります。");
  add("翻訳", "init", 0, 0, 3, "リボソームが組み上がる",
    "小サブユニットと開始tRNAが開始コドンAUGの位置にそろい、大サブユニットが結合します。ここでは開始位置を探す過程は省いています。");
  add("翻訳", "start", 0, 1, 3, "AUGから読み始める",
    "開始コドンAUGに、メチオニンを持つ開始tRNAが対合しています。ここが鎖を支えるP部位。次のコドンは右のA部位にあります。");
  for (let i = 1; i < rna.length; i++) {
    const codon = rna[i];
    const amino = aminoAcids[codon];
    if (amino === null) {
      add("終結", "stop", i, i, 3, `${codon} で止まる`,
        `終止コドン${codon}はアミノ酸を指定しません。A部位にはtRNAの代わりに終結因子が入り、鎖を切り離します。`);
      add("終結", "released", i, i, 0, "ペプチド鎖が離れた",
        `アミノ酸${i}個、ペプチド結合${i - 1}本の短い鎖です。${i + 1 < rna.length ? "終止より先のコドンは、この鎖には使われません。" : "最後のUAAは鎖に含まれません。"}これ自体を完成した機能性タンパク質とはみなしません。`);
      break;
    }
    const [, name] = amino;
    add("翻訳", "arrival", i, i, 2, `${codon} に合うtRNAが来る`,
      `${name}を運ぶtRNA（転移RNA）が、A部位で${codon}と対合します。この時点で${name}はまだ鎖につながっていません。`);
    add("翻訳", "bond", i, i + 1, 2, `${name}がつながる`,
      "ペプチド結合ができ、P部位のtRNAからA部位のアミノ酸へ鎖が移りました。左のtRNAは空になります。");
    add("翻訳", "exit", i, i + 1, 1.8, "3文字ぶん進む",
      "リボソームがmRNAの3′側へ1コドン進みました。鎖を持つtRNAはAからPへ、空のtRNAはPから出口のEへ移ります。");
    add("翻訳", "shift", i, i + 1, 2, "次のコドンを読む",
      "空のtRNAがE部位を離れました。鎖はP部位で支えられ、次のコドンがA部位にあります。");
  }
  const chain = rna.slice(0, steps.at(-1).count).map(codon => aminoAcids[codon]);
  return { dna, rna, chain, steps };
}
