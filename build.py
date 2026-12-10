import pathlib
src = pathlib.Path(__file__).parent / 'src'
html = (src / 'index.html').read_text()
html = html.replace('/*ENGINE*/', (src / 'engine.js').read_text()).replace('/*APP*/', (src / 'app.js').read_text().replace('/*VIEW3D*/', (src / 'view3d.js').read_text()))
out = pathlib.Path(__file__).parent / 'dist'
out.mkdir(exist_ok=True)
(out / 'Ridgeline.html').write_text(html)
print('built', len(html), 'bytes')
