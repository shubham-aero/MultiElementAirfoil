"""Regenerate the browser downloads, examples, verification log and Pages site."""
import os
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
SRC = ROOT / 'src'
NAME = 'MultiElementAirfoil'


def publish():
    # No network access or Git operations. Review and commit the resulting files.
    env = dict(os.environ, NO_COLOR='1')
    subprocess.run([sys.executable, 'build.py'], check=True, cwd=SRC)
    subprocess.run(['node', 'examples.js'], check=True, cwd=SRC, env=env)
    tests = subprocess.run(['node', 'verify.js'], stdout=subprocess.PIPE, cwd=SRC, env=env)
    sys.stdout.buffer.write(tests.stdout)
    tests.check_returncode()
    (SRC / 'verification.txt').write_bytes(tests.stdout)
    html = (SRC / 'dist/index.html').read_bytes()
    (ROOT / (NAME+'.html')).write_bytes(html)
    docs = ROOT / 'docs'
    docs.mkdir(exist_ok=True)
    (docs / 'index.html').write_bytes(html)
    (docs / '.nojekyll').write_bytes(b'')
    files = [SRC / f for f in ('README.md', 'app.js', 'build.py', 'charts.js',
             'euler.js', 'transonic.js', 'design.js', 'design-ui.js', 'examples.js', 'experiments.js', 'files.js', 'scene.js', 'solver.js',
             'start.js', 'studies.js', 'style.css', 'template.html', 'verification.txt',
             'verify.js', 'viscous.js', 'worker.js', 'dist/index.html')]
    files += sorted(f for f in (SRC / 'examples').iterdir()
                    if f.is_file() and (f.suffix in ('.csv', '.dat', '.json') or f.name == 'blade.three'))
    with ZipFile(ROOT / (NAME+'_Source.zip'), 'w') as archive:
        for f in files:
            entry = ZipInfo(NAME + '/' + f.relative_to(SRC).as_posix())
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, f.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)


if __name__ == '__main__':
    publish()
