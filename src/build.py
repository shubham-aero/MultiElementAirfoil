"""Build a dependency-free standalone HTML file from the source modules."""
from pathlib import Path
base = Path(__file__).resolve().parent
contents = (base/'template.html').read_text(encoding='utf-8')
for token, files in {
    'STYLE': ['style.css'],
    'SOLVER': ['solver.js'],
    'STUDIES': ['studies.js','euler.js','design.js'],
    'WORKER': ['worker.js'],
    'UI': ['app.js','scene.js','charts.js','experiments.js','files.js','viscous.js','transonic.js','design-ui.js','start.js']
}.items():
    src = '\n'.join((base/f).read_text(encoding='utf-8') for f in files)
    assert '</script>' not in src.lower()
    contents = contents.replace('/* '+token+' */',src)
(base/'dist').mkdir(exist_ok=True)
(base/'dist'/'index.html').write_text(contents,encoding='utf-8')
