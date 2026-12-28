"""Run from repository root after npm run build. Requires Edge or Playwright Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys,zipfile,xml.etree.ElementTree as ET,subprocess
root=Path('.build')
url=Path('.build/index.html').resolve().as_uri()
demo=json.loads(Path('src/web/demo.json').read_text())
multi=json.loads(Path('src/web/localsend.json').read_text())
cli_only=False
def handler(route):
    r=route.request.url
    headers={'Access-Control-Allow-Origin':'*'}
    repo='localsend/localsend' if '/localsend/localsend' in r else 'microsoft/PowerToys'
    fixture=multi if repo=='localsend/localsend' else demo
    if '/assets?' in r:
        value=fixture['assets']
        if fixture is multi and cli_only:
            value=[next(a for a in value if 'CLI' in a['name'] and a['name'].endswith('.exe'))]
    elif '/releases/latest' in r or '/releases/tags/' in r: value=fixture
    elif '/releases?' in r:value=[fixture]
    elif r.endswith('/'+repo):value={'full_name':repo,'default_branch':'main'}
    else: return route.fulfill(status=429 if r.endswith('/limited/project') else 404,json={},headers=headers)
    route.fulfill(json=value,headers=headers)
with sync_playwright() as pw:
    try:b=pw.chromium.launch(channel='msedge',headless=True)
    except Exception:b=pw.chromium.launch(headless=True)
    p=b.new_page(viewport={'width':1366,'height':902},locale='en-US')
    p.set_default_timeout(4500)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(url)
    p.route('https://api.github.com/**',handler)
    def pick(k,v):p.click('#'+k+' [data-v="'+v+'"]')
    def snap(name):
        p.evaluate('Promise.all(Array.from(document.images).map(i=>i.decode()))')
        p.screenshot(path=str(root/(name+'.png')),full_page=True)
    def download(name):
        with p.expect_download() as ev:p.click('#export')
        fn=root/(name+'.zip')
        ev.value.save_as(fn)
        with zipfile.ZipFile(fn) as z:
            assert not z.testzip()
            assert z.read('buttons.md').decode()==p.locator('#md').text_content()
            for n in z.namelist():
                if n.endswith('.svg'):ET.fromstring(z.read(n))
            if '.github/whereismyexe.json' in z.namelist():
                folder=root/name;z.extractall(folder)
                subprocess.run(['node','tests/parity.mjs',str(folder)],check=True)
            return z.namelist()
    def suspended():
        assert p.locator('#restore').is_visible()
        assert p.locator('#export').is_disabled() and p.locator('#install').is_disabled()
        assert all(el.is_disabled() for el in p.locator('.copy').all())
        assert not p.text_content('#md') and not p.is_visible('#code')
        assert not p.locator('#getKit').count()
    def search(value):
        p.fill('#url',value)
        suspended()
        p.press('#url','Enter')
    assert p.locator('#links a').count()==6, errors
    assert p.locator('#arch .platform').count()==4
    snap('start')
    download('multi-default')
    for lang in ['en','ru']:
        if lang=='ru':p.click('#language')
        assert p.is_visible('#copyHint')
        hint=p.inner_text('#copyHint')
        for word in ('SVG','ZIP','whereismyexe/', 'корень' if lang=='ru' else 'root'):
            assert word in hint
        for n in [320,390,768,1024,1440]:
            p.set_viewport_size({'width':n,'height':900})
            for view in ['preview','compare','code']:
                pick('view',view)
                assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth"),(lang,n,view)
                if view=='compare':assert p.locator('.pair img').count()==12
                if view=='code':
                    guide=p.inner_text('#code p')
                    assert all(word in guide for word in ('SVG','ZIP','whereismyexe/', 'корень' if lang=='ru' else 'root'))
            pick('view','preview')
            if n==390:snap('multi-mobile-'+lang)
    assert p.inner_text('#submitRepo')=='Найти релиз'
    pick('lang','ru')
    snap('multi-ru')
    p.click('#toggle-windows-x64-exe')
    p.click('#toggle-linux-x64-rpm')
    p.click('#toggle-linux-x64-deb')
    p.click('#group-android')
    p.click('#group-android')
    assert p.locator('#links a').count()==6
    p.select_option('#prefer','linux-x64-rpm')
    pick('lang','ru')
    for style in ['native','minimal','fluent','retro','terminal','custom']:
        pick('style',style)
        pick('theme','dark')
        p.evaluate('Promise.all(Array.from(document.images).map(i=>i.decode()))')
        pick('theme','light')
        names=download('multi-'+style)
        assert 'whereismyexe/linux-x64-rpm.svg' in names and 'whereismyexe/linux-x64-deb.svg' in names
        assert 'whereismyexe/windows-x64-exe.svg' not in names
    p.click('#selectFiles')
    p.wait_for_selector('#rules')
    assert p.locator('#rules input[type=checkbox]:checked').count()==6
    # Choose the CPU for the DMG that has no architecture in its filename.
    dmg=p.locator('.candidate').filter(has_text='LocalSend-1.19.1.dmg')
    dmg.locator('select').last.select_option('arm64')
    p.click('#rules button[type=submit]')
    assert p.locator('#links a').count()==6
    assert 'macos-arm64-dmg' in p.locator('#md').text_content()
    assert 'macos-generic-dmg' not in p.locator('#md').text_content()
    download('multi-manual-cpu')
    p.click('#language')
    p.click('#example')
    p.click('#reset')
    assert p.locator('#links a').count()==2
    snap('powertoys')
    for lang in ['en','ru']:
        if lang=='ru':p.click('#language')
        assert p.is_visible('#copyHint')
        hint=p.inner_text('#copyHint')
        for word in ('SVG','ZIP','whereismyexe/', 'корень' if lang=='ru' else 'root'):
            assert word in hint
        for n in [320,390,768,1024,1440]:
            p.set_viewport_size({'width':n,'height':900})
            for view in ['preview','compare','code']:
                pick('view',view)
                assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth"),(lang,n,view)
                if view=='compare':assert p.locator('.pair img').count()==12
                if view=='code':
                    guide=p.inner_text('#code p')
                    assert all(word in guide for word in ('SVG','ZIP','whereismyexe/', 'корень' if lang=='ru' else 'root'))
            pick('view','preview')
            if n==390:snap('mobile-'+lang)
    for k in ['native','minimal','fluent','retro','terminal','custom']:
        pick('style',k)
        pick('theme','dark')
        p.evaluate('Promise.all(Array.from(document.images).map(i=>i.decode()))')
        pick('theme','light')
        download(k)
    for k in ['card','line','badge']:
        pick('shape',k)
        download('custom-'+k)
    p.set_input_files('#iconFile',{'name':'icon.png','mimeType':'image/png','buffer':p.locator('.logo svg').screenshot()})
    p.wait_for_selector('#upload img',state='attached')
    assert '.github/whereismyexe-icon.png' in download('custom-png') or not p.locator('#mode [data-v=commit]').is_enabled()
    p.click('#reset')
    p.fill('#url','https://github.com/microsoft/PowerToys')
    p.press('#url','Enter')
    p.wait_for_selector('#rules')
    snap('choice')
    for box in p.locator('#rules input[type=checkbox]').all():box.check()
    p.click('#rules button[type=submit]')
    assert p.locator('#issue').text_content()
    p.click('[data-pair]:has-text("Для себя")')
    p.click('#rules button[type=submit]')
    assert p.locator('#links a').count()==2
    assert 'UserSetup' in p.locator('#links a').first.get_attribute('href')
    if p.locator('#mode [data-v=pr]').is_enabled():
        pick('mode','pr')
        assert '.github/workflows/whereismyexe.yml' in download('pr')
    pick('mode','static')
    assert all(not n.startswith('.github/') for n in download('static'))
    p.click('#project')
    p.fill('#url-0','https://github.com/example-owner/clicky/releases/download/2.0/test_cLi-x64.exe')
    assert 'CLI' in p.inner_text('#manualList')
    p.click('#addLink')
    p.fill('#url-1','https://github.com/example-owner/clicky/releases/download/2.0/test-aarch64.dmg')
    p.click('#addLink')
    p.fill('#url-2','https://github.com/example-owner/clicky/releases/download/2.0/test.zip')
    p.click('#fileForm button[type=submit]')
    assert p.locator('#issue').text_content()
    p.locator('#manualList .targetFields').last.locator('select').first.select_option('ios')
    p.click('#fileForm button[type=submit]')
    assert p.locator('#links a').count()==3
    assert 'ios-generic-zip' in p.locator('#md').text_content()
    assert 'clicky' in p.locator('#md').text_content()
    assert ' CLI (' in p.text_content('#md')
    assert not p.input_value('#url')
    p.click('#example')
    p.fill('#url','https://bad.invalid/example/test')
    p.click('#submitRepo')
    assert p.is_visible('#status.warn')
    assert p.locator('#links a').count()==2
    p.fill('#url','microsoft/PowerToys/releases/tag/'+demo['tag_name'])
    p.press('#url','Enter')
    p.wait_for_selector('#rules')
    p.locator('[data-pair]').first.press('Enter')
    p.locator('#rules button[type=submit]').press('Enter')
    assert p.locator('#mode [data-v=commit]').is_disabled()
    assert p.locator('#status button').is_visible()
    # Project A is a successful import. No stale code or kit, including from the open dialog.
    url_a=p.input_value('#url')
    md_a=p.text_content('#md')
    pick('view','code')
    p.click('#install')
    assert p.is_visible('#getKit')
    p.evaluate("""() => {
        const input = document.getElementById('url')
        input.value = 'invalid'
        input.dispatchEvent(new Event('input'))
    }""")
    suspended()
    assert not p.is_visible('#dialog')
    p.press('#url','Enter')
    p.wait_for_selector('#status.warn')
    suspended()
    p.click('#restore')
    assert p.input_value('#url')==url_a and p.text_content('#md')==md_a
    assert p.locator('#mode [data-v=commit]').is_disabled()
    for value,reason in [('missing/project','недоступен'),('limited/project','Лимит')]:
        search(value)
        p.wait_for_selector('#status.warn')
        assert reason in p.inner_text('#status')
        suspended()
    p.click('#language')
    suspended()
    search('localsend/localsend')
    p.wait_for_selector('#rules')
    p.keyboard.press('Escape')
    suspended()
    p.click('#restore')
    assert p.text_content('#md')==md_a
    download('restored')
    # Resolve an old request after B succeeds, even when the transport ignored abort.
    p.evaluate("""() => {
        const original = window.fetch
        window.fetch = (url, opts) => url.endsWith('/repos/slow/first')
            ? new Promise(resolve => {
                window.finishSlow = () => resolve(Response.json({full_name:'microsoft/PowerToys',default_branch:'main'}))
            }) : original(url, opts)
        Object.defineProperty(navigator, 'clipboard', {value:{writeText: async text => window.copied=text}})
    }""")
    search('slow/first')
    p.wait_for_function('!!window.finishSlow')
    suspended()
    p.click('#submitRepo')
    assert 'cancelled' in p.inner_text('#status')
    suspended()
    search('slow/first')
    suspended()
    search('localsend/localsend')
    p.wait_for_selector('#rules')
    candidates=p.locator('.candidate')
    cli=candidates.filter(has_text='LocalSend-CLI')
    assert candidates.count()==22 and cli.count()==8
    assert cli.locator('input:checked').count()==0
    assert all('CLI' in hint.inner_text() for hint in cli.locator('small').all())
    assert candidates.locator('input:checked').count()==14
    p.click('#rules button[type=submit]')
    p.evaluate('window.finishSlow()')
    p.wait_for_function("document.getElementById('submitRepo').textContent==='Find release'")
    assert p.text_content('#repoPath')=='localsend/localsend'
    md_b=p.text_content('#md')
    assert 'PowerToys' not in md_b and 'localsend/localsend' in md_b and 'CLI' not in md_b
    p.click('.head .copy')
    assert p.evaluate('window.copied')==md_b
    download('imported-localsend')
    # A CLI-only release must still ask for an explicit choice.
    cli_only=True
    search('localsend/localsend')
    p.wait_for_selector('#rules')
    assert candidates.count()==1 and not cli.locator('input:checked').count()
    p.click('#rules button[type=submit]')
    assert p.text_content('#issue')
    cli.locator('input[type=checkbox]').check()
    p.click('#rules button[type=submit]')
    assert 'CLI' in p.inner_text('#arch')
    assert ' CLI (' in p.text_content('#md')
    download('only-cli')
    with zipfile.ZipFile(root/'only-cli.zip') as archive:
        assert ' CLI · EXE' in archive.read('INSTALL.md').decode()
    p.click('#selectFiles')
    assert cli.locator('input:checked').count()==1
    p.click('#close')
    assert not errors,errors
    b.close()
    print('Browser checks complete.')
