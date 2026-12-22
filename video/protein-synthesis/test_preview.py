import subprocess
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from preview import FFMPEG, RATE, ROOT, mux


class PreviewTest(unittest.TestCase):
    def test_aac_priming_does_not_delay_video_when_joining_chapters(self):
        with TemporaryDirectory(dir=ROOT) as folder:
            cut, chapter, joined = [Path(folder) / f"{name}.mp4" for name in ("cut", "chapter", "joined")]
            subprocess.run(FFMPEG + ["-f", "lavfi", "-i", "color=s=36x64:r=30:d=1",
                                     "-c:v", "libx264", str(cut)], check=True)
            pcm = bytes(RATE*2)
            mux([cut], pcm, chapter)
            mux([chapter, chapter], pcm*2, joined)
            packets = subprocess.check_output(FFMPEG + ["-i", str(joined), "-an", "-c:v", "copy",
                                                        "-f", "framecrc", "pipe:1"], text=True)
            # B-frames are stored in decode order, not in presentation order.
            rows = [line.split(",") for line in packets.splitlines() if not line.startswith("#")]
            step = int(rows[0][3])
            self.assertEqual(sorted(int(row[2]) for row in rows), [i*step for i in range(60)])
