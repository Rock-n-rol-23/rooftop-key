#!/usr/bin/env python3
"""Package the Yandex Games edition, without modifying the browser edition.

    python3 tools/package-yandex.py [path/to/build.zip]

The host supplies /sdk.js. Rebuild from the same tree with the same Python/zlib
version to reproduce the ZIP byte-for-byte. No network access or credentials.
"""
from argparse import ArgumentParser
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import posixpath
import re
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
DEFAULT = ROOT.parent / 'rooftop-key-yandex.zip'
LICENSES = ('assets/OFL.txt', 'scene/THREE-LICENSE.txt', 'scene/draco/LICENSE.txt')


def replace_one(source, pattern, replacement=''):
    """Refuse to ship a partial conversion after a source refactor."""
    result, count = re.subn(pattern, lambda _: replacement, source, flags=re.S)
    if count != 1:
        raise ValueError(f'Expected one match for {pattern!r}, found {count}')
    return result


def entry_page(source):
    # The web edition also serves as a search landing page. Only the game runs
    # inside Yandex. Keep #brief as a stub for the initial visibility switch.
    source = re.sub(r'<(?:link rel="(?:canonical|alternate)"|meta (?:name="(?:robots|twitter:[^"]+)"|property="og:[^"]+"))[^>]*>\s*', '', source)
    source = re.sub(r'<script type="application/ld\+json">.*?</script>\s*', '', source, flags=re.S)
    source = replace_one(source, r'<article id="brief".*?</article>', '<article id="brief" hidden></article>')
    return replace_one(source, r'(?=<script src="platform-config\.js)', '<script src="/sdk.js" defer></script>\n')


def yandex_only(source):
    # Keep local fallback, SDK player data, ads and pause/resume. Exclude the
    # Mini App SDKs, arbitrary backend, external SDK injection and deep links.
    source = source[source.index('(()=>{'):]
    source = replace_one(source, r' const urlOf=.*?(?= const timeout=)')
    source = replace_one(source, r' const sdk=.*?(?= function launchValue)')
    source = replace_one(source, r'  async share\(\{text,url\}\).*?(?= class YandexDriver )',
                         '  async share({text}){return copy(text)}\n }\n\n')
    source = replace_one(source, r'   if\(!W\.YaGames.*?(?=   const ya=this\.ya=)',
                         "   if(!W.YaGames?.init)throw Error('sdk_unavailable');\n")
    source = replace_one(source, r'   this\.config=config;this\.kind=.*?(?=   this\.queue=)',
                         "   this.config=config;this.kind='yandex';this.api='';this.startParam='';\n")
    source = replace_one(source, r'   const Driver=\{.*?this\.driver=new Driver\(this\);',
                         '   this.driver=new YandexDriver(this);')
    source = replace_one(source, r'  get canPay\(\).*?(?=  get canReward\()',
                         '  get canPay(){return false}\n  get canNotify(){return false}\n  get canStory(){return false}\n')
    source = replace_one(source, r'  async rpc\(.*?(?=  serial\(fn\))',
                         "  async rpc(){throw Error('unavailable')}\n")
    source = replace_one(source, r'  link\(start\).*?(?=  dailyLink\()', "  link(){return ''}\n")
    source = replace_one(source, r'   const href=https\(url\).*?;', "   const href='';")
    return replace_one(source, r'W\.TelegramDriver=TelegramDriver;')


def transform(name, source):
    if name == 'index.html':
        return entry_page(source)
    if name == 'platform-config.js':
        return "window.RKPlatformConfig=Object.freeze({platform:'yandex',api:'',analytics:false});\n"
    if name == 'platform.js':
        return yandex_only(source)
    if name == 'game.js':
        source = re.sub(r'<a [^>]*href="review\.html[^"]*"[^>]*>.*?</a>', '', source)
        source = source.replace('Поделиться рейсом', 'Скопировать результат')
        source = source.replace('Результат и ссылка скопированы.', 'Результат скопирован.')
        source = source.replace('Результат и ссылка', 'Результат')
    return source


def dependencies(name, source):
    # These are namespace URIs in SVGs and Three.js, never network requests.
    check = re.sub(r'http://www\.w3\.org/(?:2000/svg|1999/xhtml)', '', source)
    if re.search(r'https?://|["\'(]//[a-z0-9]', check, flags=re.I):
        raise ValueError(f'Unexpected external URL in {name}')
    if name.endswith('.html'):
        for href in re.findall(r'(?:src|href)="([^"]+)"', source):
            if href != '/sdk.js' and not href.startswith(('#', 'data:')):
                yield href
    if name.endswith('.css'):
        for href in re.findall(r'url\(["\']?([^"\')]+)', source):
            if not href.startswith(('#', 'data:')):
                yield href
    if name.endswith('.js'):
        # Imports are module-relative; Three.js asset URLs resolve from index.html.
        for target in re.findall(r'(?:\bfrom\s*|\bimport\s*\(\s*)["\']([^"\']+\.js[^"\']*)', source):
            yield posixpath.normpath(posixpath.join(posixpath.dirname(name), target))
        yield from re.findall(r'["\']((?:scene|assets)/[\w./-]+\.(?:glb|webp))[^"\']*["\']', source)
        if name == 'scene/house.js':
            for stem in re.findall(r"artwork\('([\w-]+)'", source):
                yield f'assets/{stem}.webp'
        if name == 'scene/diorama.js':
            folder, = re.findall(r"setDecoderPath\('([^']+)'\)", source)
            yield folder + 'draco_wasm_wrapper.js'
            yield folder + 'draco_decoder.wasm'


def collect():
    pending = ['index.html', *LICENSES]
    files = {}
    while pending:
        name = pending.pop().split('?')[0]
        if name in files:
            continue
        if not re.fullmatch(r'[\w./-]+', name, re.ASCII) or name.startswith('/') or '..' in name:
            raise ValueError(f'Invalid archive path {name!r}')
        path = (ROOT / name).resolve()
        if ROOT not in path.parents or not path.is_file():
            raise FileNotFoundError(name)
        data = path.read_bytes()
        if path.suffix in ('.html', '.js', '.css'):
            source = transform(name, data.decode('utf-8'))
            pending.extend(dependencies(name, source))
            data = source.encode('utf-8')
        elif path.suffix == '.glb':
            # The production kitten embeds all three texture maps.
            length = int.from_bytes(data[12:16], 'little')
            gltf = json.loads(data[20:20+length])
            for section in ('images', 'buffers'):
                if any('uri' in obj for obj in gltf.get(section, [])):
                    raise ValueError(f'{name} must be self-contained')
        files[name] = data
    if sum(map(len, files.values())) > 100_000_000:
        raise ValueError('Uncompressed release exceeds 100 MB')
    return files


def package(output):
    if output.suffix.lower() != '.zip':
        raise ValueError('Specify a .zip output file')
    files = collect()
    buf = BytesIO()
    with ZipFile(buf, 'w') as archive:
        for name, data in sorted(files.items()):
            info = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(buf) as archive:
        if archive.testzip() is not None:
            raise ValueError('ZIP failed CRC validation')
    data = buf.getvalue()
    digest = sha256(data).hexdigest()
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(data)
    print(f'{output} ({len(files)} files, {len(data)} bytes)')
    print(f'SHA256 {digest}')


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, nargs='?', default=DEFAULT)
    package(parser.parse_args().output)
