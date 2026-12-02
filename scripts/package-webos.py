"""Build the LG webOS .ipk from app/ with the webOS adapter. Offline; contacts no TV."""
import json
import shutil
import subprocess
import zipfile

from font_assets import ROOT, write_widget_archive

stage, out = ROOT / 'dist/webos/app', ROOT / 'dist'
shutil.rmtree(stage, ignore_errors=True)
stage.mkdir(parents=True)
# Same public-font, private-file-checked contents as export:public.
archive = ROOT / 'dist/webos/public.zip'
write_widget_archive(archive, include_private=False)
with zipfile.ZipFile(archive) as z:
    z.extractall(stage)
archive.unlink()
(stage / 'config.xml').unlink()  # Tizen manifest; webOS reads appinfo.json.
(stage / 'device.js').unlink()
index = (stage / 'index.html').read_text()
assert index.count('<script src="device.js">') == 1, 'index.html must load device.js exactly once'
(stage / 'index.html').write_text(index.replace('<script src="device.js">', '<script src="device-webos.js">'))
info = json.loads((ROOT / 'webos/appinfo.json').read_text())
assert info['version'] == json.loads((ROOT / 'package.json').read_text())['version'], 'appinfo/package versions differ'
(stage / 'appinfo.json').write_text(json.dumps(info, indent=2))
for size in (80, 130):
    target = stage / f'icon-{size}.png'
    if shutil.which('sips'):
        subprocess.run(['sips', '-z', str(size), str(size), str(ROOT / 'app/icon.png'), '--out', str(target)], check=True, capture_output=True)
    else:
        shutil.copy(ROOT / 'app/icon.png', target)
for notice in ['LICENSE', 'THIRD_PARTY_NOTICES.md']:
    shutil.copy(ROOT / notice, stage / notice)
cli = ['ares-package'] if shutil.which('ares-package') else ['npx', '--yes', '-p', '@webos-tools/cli', 'ares-package']
subprocess.run(cli + ['--no-minify', '-o', str(out), str(stage)], check=True)
print('Built ' + str((out / f"{info['id']}_{info['version']}_all.ipk").relative_to(ROOT)))
