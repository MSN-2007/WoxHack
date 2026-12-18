import subprocess,base64
from pathlib import Path as P
subprocess.run(['node_modules/.bin/esbuild','app.js','--bundle','--minify','--outfile=bundle.js'],check=True)
out=P('..')
(out/'index.html').write_text(P('template').read_text().replace('CSS',P('style').read_text().replace('FONT',base64.b64encode((out/'assets/inter.woff2').read_bytes()).decode())).replace('CODE',P('bundle.js').read_text()))
index=out/'index.html'
index.write_text(index.read_text().replace('EMBED_PDF',base64.b64encode((out/'paper/ritzrl-sqd-ieee.pdf').read_bytes()).decode()))
