"""python -B preview.py --chapter 1: one 540x960 preview per chapter.

Defaults to chapter 2. Use --final for 1080x1920 or --join to combine all five masters.
Requires imageio-ffmpeg. Rerun after interruption to reuse completed cuts.
"""

import argparse
from hashlib import sha256
from pathlib import Path
import subprocess
from tempfile import NamedTemporaryFile
from time import perf_counter

import imageio_ffmpeg
from PIL import Image

from coordinates import Nucleosome, Ribosome
from molecules import SIZE as FULL_SIZE, Renderer, captions
from sound import RATE, Sound
from stills import scene
from structure import ADDITIONS, Complex, ease
from transcription import structure_scene
from translation import FIRST_CYCLE, NEXT_CYCLE


ROOT = Path(__file__).resolve().parent
SIZE = (540, 960)
FPS = 30
SECONDS = 6
CUTS = {1: 6, 2: 7, 3: 5, 4: 10, 5: 7}
FFMPEG = [imageio_ffmpeg.get_ffmpeg_exe(), "-nostdin", "-hide_banner", "-loglevel", "error", "-y"]


def transcription_effects(track):
    track.tone(1.85, 73.42, .16, .52, .04, 45)
    for i in range(7):
        track.click(6.36+i*.49, .14)
    track.tone(18.6, 1318.5, .105, .34, .007)
    for cut, times in ADDITIONS.items():
        offset = (int(cut[-1])-1)*SECONDS
        for i, at in enumerate(times):
            if cut == "2-6":
                track.click(offset+at, .16-.013*i)
            else:
                track.bead(offset+at, (523.25, 587.33, 659.25)[i % 3])


def soundtrack(chapter=2):
    track = Sound(CUTS[chapter]*SECONDS)
    track.pad()
    for i in range(CUTS[chapter]):
        track.bell(i*SECONDS)
    if chapter == 1:
        track.tone(0, 55, .11, 2.3, .63)
        track.air(6.4, 3.9, .018, 1450)
        track.tone(15.15, 110, .16, .33, .015, 32)
        for i in range(4):
            track.tone(18.8+i*.45, 146.83, .1*.69**i, .85, .06)
        track.air(24.85, 3.9, .024, 1030)
        track.tone(30.5, 82.41, .14, 1.8, .7, -32)
    elif chapter == 2:
        transcription_effects(track)
    elif chapter == 3:
        track.tone(.25, 329.63, .09, .9, .22)
        for i in range(3):
            track.tone(8.6+i*.27, 110, .15*.55**i, .72, .026, 25)
        track.glide(12.3, 5.6)
        track.tone(13.1, 740, .052, 1.85, .41, -180)
        track.air(17, 4.2, .013, 1500)
        track.tone(26.7, 146.83, .15, .45, .025, 45)
    elif chapter == 4:
        track.tone(3.55, 1174.66, .088, .23, .016)
        track.click(8.25, .15)
        track.tone(15.8, 92.5, .2, .45, .025, 65)
        for index, (arrival, bond, move, leave) in enumerate([FIRST_CYCLE]+[NEXT_CYCLE]*3):
            offset = 18 if index == 0 else 42+(index-1)*SECONDS
            track.click(offset+arrival, .14)
            track.bond(offset+bond)
            track.glide(offset+move, 3.6 if index == 0 else 1.25)
            if index == 0:
                track.air(offset+leave, 2.7, .022, 1900)
    elif chapter == 5:
        track.tone(1.5, 82.41, .15, .53, .022)
        track.tone(8.7, 98, .17, .24, .03, 45)
        track.release(12.6)
        track.bell(20.25)
        track.bond(26.2)
        track.release(27.85)
        for at, pitch in [(30.7, 440), (32.8, 329.63)]:
            track.tone(at, pitch, .09, .58, .025)
    return track.pcm()


def encode(renderer, models, cut, caption, path):
    temp = path.with_suffix(".partial.mp4")
    width, height = renderer.size
    command = FFMPEG + ["-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{width}x{height}",
                        "-r", str(FPS), "-i", "pipe:0", "-an", "-c:v", "libx264",
                        "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", str(temp)]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as proc:
        for i in range(SECONDS*FPS):
            t = i/FPS
            if cut.startswith("2-"):
                frame = structure_scene(models[1], cut, caption, t)
            else:
                frame = scene(cut, caption, *models, t)
            image = renderer.render(frame)
            if cut == "5-7" and t > 5:
                image = Image.blend(image, Image.new("RGB", renderer.size), ease(t-5))
            proc.stdin.write(image.tobytes())
    if proc.returncode:
        raise subprocess.CalledProcessError(proc.returncode, command)
    temp.replace(path)


def mux(paths, pcm, output):
    # Keep video PTS at zero even when the input's first AAC packet has negative
    # time for encoder priming. Encode the continuous soundtrack only once.
    with NamedTemporaryFile("w", dir=paths[0].parent, suffix=".ffconcat",
                            encoding="ascii", delete=False) as file:
        manifest = Path(file.name)
        file.writelines(f"file '{path.name}'\n" for path in paths)
    temp = manifest.with_suffix(".mp4")
    try:
        subprocess.run(FFMPEG + ["-xerror", "-copyts", "-f", "concat", "-i", str(manifest),
                                "-f", "s16le", "-ar", str(RATE), "-ac", "1", "-i", "pipe:0",
                                "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy",
                                "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart",
                                str(temp)], input=pcm, check=True)
        temp.replace(output)
    finally:
        manifest.unlink()
        temp.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--chapter", type=int, choices=CUTS, default=2)
    source.add_argument("--join", action="store_true", help="combine chapter-1.mp4 through chapter-5.mp4")
    parser.add_argument("--final", action="store_true", help="write the chapter at 1080x1920")
    args = parser.parse_args()
    chapter, final = args.chapter, args.final
    start = perf_counter()
    if args.join:
        if final:
            parser.error("--join uses the existing masters; do not specify --final")
        paths = [ROOT / f"chapter-{i}.mp4" for i in CUTS]
        for path in paths:
            if not path.is_file():
                parser.error(f"Missing master: {path.name}")
        output = ROOT / "protein-synthesis.mp4"
        mux(paths, b"".join(soundtrack(i) for i in CUTS), output)
        print(f"{output.name}: {perf_counter()-start:.2f}s")
        return
    shots = captions(chapter)
    if list(shots) != [f"{chapter}-{i}" for i in range(1, CUTS[chapter]+1)]:
        raise ValueError(f"Incomplete captions for chapter {chapter}")
    cache = ROOT / (f".final-{chapter}" if final else f".preview-{chapter}")
    cache.mkdir(exist_ok=True)
    version = sha256()
    for name in ("preview.py", "transcription.py", "structure.py", "molecules.py", "stills.py",
                 "nucleus.py", "translation.py", "coordinates.py", "script.md",
                 "1KX5.cif.gz", "3JAG.cif.gz", "5C4X.pdb.gz"):
        version.update((ROOT / name).read_bytes())
    paths = [cache / f"{version.hexdigest()[:16]}-{cut}.mp4" for cut in shots]
    renderer = Renderer(FULL_SIZE if final else SIZE)
    models = (Nucleosome() if chapter in (1, 3, 5) else None,
              Complex() if chapter <= 3 else None, Ribosome() if chapter >= 3 else None)
    for (cut, caption), path in zip(shots.items(), paths, strict=True):
        if path.exists():
            print(f"{cut}: cached", flush=True)
            continue
        before = perf_counter()
        encode(renderer, models, cut, caption, path)
        print(f"{cut}: {perf_counter()-before:.2f}s", flush=True)
    output = ROOT / (f"chapter-{chapter}.mp4" if final else f"chapter-{chapter}-preview.mp4")
    mux(paths, soundtrack(chapter), output)
    for path in paths:
        path.unlink()
    if not any(cache.iterdir()):
        cache.rmdir()
    print(f"{output.name}: {perf_counter()-start:.2f}s")


if __name__ == "__main__":
    main()
