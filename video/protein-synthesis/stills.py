"""python -B stills.py [1-1 3-5 ...] [--replace] — chapter 1, 3, 4 and 5 stills only."""

import argparse
from time import perf_counter

from coordinates import Nucleosome, Ribosome
from molecules import BASES, Frame, Renderer, captions
from nucleus import chapter_one, chapter_three
from structure import Complex
from transcription import OUT, save, sheet
from translation import comparison, handoff, translation


def scene(cut, caption, core, polymerase, rib, t=None):
    frame = Frame(caption, 220, bases=BASES)
    if cut.startswith("1-"):
        chapter_one(frame, cut, core, polymerase, t)
    elif cut == "3-5":
        handoff(frame, rib, 3.6 if t is None else t)
    elif cut.startswith("3-"):
        chapter_three(frame, cut, core, polymerase, t)
    elif cut.startswith("4-") or cut in ("5-1", "5-2", "5-3"):
        translation(frame, cut, rib, t)
    else:
        comparison(frame, cut, rib, core, t)
    return frame


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cuts", nargs="*")
    parser.add_argument("--replace", action="store_true")
    args = parser.parse_args()
    chapters = {i: captions(i) for i in (1, 3, 4, 5)}
    all_cuts = {cut: lines for shots in chapters.values() for cut, lines in shots.items()}
    if set(args.cuts)-all_cuts.keys():
        parser.error(f"Expected cuts: {', '.join(all_cuts)}")
    output = OUT / "pdb"
    output.mkdir(parents=True, exist_ok=True)
    wanted = args.cuts or list(all_cuts)
    renderer = None
    for cut in wanted:
        path = output / f"{cut}.png"
        if path.exists() and not args.replace:
            print(f"{cut}: skip")
            continue
        if renderer is None:
            renderer = Renderer()
            core, polymerase, rib = Nucleosome(), Complex(), Ribosome()
        start = perf_counter()
        frame = scene(cut, all_cuts[cut], core, polymerase, rib)
        image = renderer.render(frame)
        rendered = perf_counter()
        save(image, path)
        print(f"{cut}: {sum(map(len, frame.parts))} spheres, render {rendered-start:.3f}s, "
              f"including PNG {perf_counter()-start:.3f}s")
    for chapter, shots in chapters.items():
        if shots.keys() & set(wanted) and all((output / f"{cut}.png").exists() for cut in shots):
            sheet(shots, output, chapter)


if __name__ == "__main__":
    main()
