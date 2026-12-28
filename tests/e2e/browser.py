"""Run from repository root after npm run build. Requires Edge or Playwright Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys,zipfile,xml.etree.ElementTree as ET,subprocess
root=Path('.build')
url=Path('.build/index.html').resolve().as_uri()
demo=json.loads(Path('src/web/demo.json').read_text())
def handler(route):
    r=route.request.url
    if '/assets?' in r: value=demo['assets']
    elif '/releases/latest' in r or '/releases/tags/' in r: value=demo
    elif '/releases?' in r:value=[demo]
    elif r.endswith('/microsoft/PowerToys'):value={'full_name':'microsoft/PowerToys','default_branch':'main'}
    else: return route.fulfill(status=404,json={})
    route.fulfill(json=value,headers={'Access-Control-Allow-Origin':'*'})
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
    assert p.locator('#links a').count()==6, errors
    assert p.locator('#arch .platform').count()==4
    snap('start')
    download('multi-default')
    for lang in ['en','ru']:
        if lang=='ru':p.click('#language')
        for n in [320,390,768,1024,1440]:
            p.set_viewport_size({'width':n,'height':900})
            for view in ['preview','compare','code']:
                pick('view',view)
                assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth"),(lang,n,view)
                if view=='compare':assert p.locator('.pair img').count()==12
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
        for n in [320,390,768,1024,1440]:
            p.set_viewport_size({'width':n,'height':900})
            for view in ['preview','compare','code']:
                pick('view',view)
                assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth"),(lang,n,view)
                if view=='compare':assert p.locator('.pair img').count()==12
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
    p.fill('#url-0','https://github.com/example-owner/clicky/releases/download/2.0/test-x64.exe')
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
    p.route('https://api.github.com/repos/slow/first',lambda route:None)
    p.fill('#url','slow/first')
    p.press('#url','Enter')
    p.wait_for_selector('#status:visible')
    p.fill('#url','microsoft/PowerToys')
    p.press('#url','Enter')
    p.wait_for_selector('#rules')
    p.locator('[data-pair]').first.press('Enter')
    p.locator('#rules button[type=submit]').press('Enter')
    assert p.locator('#repoPath').text_content()=='microsoft/PowerToys'
    assert not errors,errors
    b.close()
    print('Browser checks complete.')
