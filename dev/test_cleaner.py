"""Drive cleaner.js against the mock page served at https://chatgpt.com/ (intercepted, never hits the network).
Run: python3 dev/test_cleaner.py [group]   (no group: every group, in parallel)"""
import sys, pathlib, subprocess
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
MOCK = (ROOT / 'dev/mock-chatgpt.html').read_text()
failures = 0

def check(cond, msg):
    global failures
    print(('PASS ' if cond else 'FAIL ') + msg)
    failures += not cond

class Page:
    def __init__(self, browser, before=''):
        self.p = browser.new_page(viewport={'width': 1280, 'height': 700})
        self.p.set_default_timeout(8000)
        self.p.route('**/*', lambda r: r.fulfill(body=MOCK, content_type='text/html') if r.request.url.startswith('https://chatgpt.com/') else r.abort())
        self.p.goto('https://chatgpt.com/')
        if before: self.js(before)
        self.icon()
    def js(self, code): return self.p.evaluate(code)
    def icon(self): self.p.add_script_tag(path=str(ROOT / 'cleaner.js')); self.p.wait_for_timeout(250)
    def bar(self, sel): return self.p.locator('#local-chat-cleaner-v1').locator(sel)
    def chat(self, title): return self.p.locator('nav a', has=self.p.get_by_text(title, exact=True))
    def tick(self, *titles):
        for t in titles: self.chat(t).click(position={'x': 18, 'y': 15})
    def on(self): return self.p.locator('a[data-bd=on]').count()
    def rename(self, i, title):
        self.p.evaluate("([i, t]) => { document.querySelectorAll('nav a[href*=\"/c/0\"] span')[i].textContent = t }", [i, title]); self.p.wait_for_timeout(250)
    def delete(self):
        self.bar('#delete').click(); self.bar('#confirm').click(); self.finished()
        return self.bar('#note').inner_text()
    def finished(self): self.p.wait_for_function("() => !document.querySelector('#local-chat-cleaner-v1').dataset.busy", timeout=40000)
    def clean(self): return self.p.locator('[role=dialog],[role=menu]').count() == 0

def select(b):
    t = Page(b)
    check(t.p.locator('nav a[data-bd]').count() == 20, 'every loaded chat gets a checkbox')
    check(t.p.locator('main a[data-bd]').count() == 0 and t.p.locator('a[data-bd]', has_text='Project chat').count() == 0, 'links in the conversation and Project chats get none')
    check(t.on() == 0 and t.bar('#delete').is_disabled(), 'nothing is ticked at first')
    t.tick('Trip to Lisbon 0')
    check(t.on() == 1 and t.bar('#delete').inner_text() == 'Delete 1 chat' and not t.js('window.navigated'), 'clicking a chat ticks it and does not open it')
    t.chat('Trip budget sheet 3').click(modifiers=['Shift'], position={'x': 60, 'y': 15})
    check(t.on() == 4, 'shift-click ticks a range')
    t.tick('Fix React bug 1'); check(t.on() == 3, 'clicking again unticks')
    t.chat('Fix React bug 1').focus(); t.p.keyboard.press('Space'); check(t.on() == 4, 'Space ticks the focused chat')
    t.p.keyboard.press('Enter'); check(t.on() == 3, 'Enter toggles too')
    t.bar('#delete').click(); check(t.bar('#sureTitle').inner_text() == 'Delete 3 chats?', 'asks once, with the count')
    t.tick('Birthday ideas 5'); check(t.bar('#pick').is_visible() and t.on() == 4, 'ticking another chat goes back to choosing')
    t.bar('#delete').click(); t.p.keyboard.press('Escape'); check(t.bar('#pick').is_visible() and t.on() == 4, 'Escape cancels the question, ticks kept')
    t.js("document.getElementById('scroll').scrollTop = 1e6"); t.p.wait_for_timeout(800)
    check(t.p.locator('nav a[data-bd]').count() == 40 and t.on() == 4, 'scrolling the sidebar adds checkboxes to older chats, ticks kept')
    t.bar('#all').click(); check(t.on() == 40, 'Select all ticks every loaded chat')
    t.bar('#all').click(); check(t.on() == 0, 'and unticks them')

def page_state(b):
    t = Page(b, "window.before = document.querySelector('nav').outerHTML")
    gap = t.js("() => { const b = document.querySelector('#local-chat-cleaner-v1').shadowRoot.querySelector('#bar').getBoundingClientRect(), n = document.querySelector('nav').getBoundingClientRect(); return b.left >= n.left && b.right <= n.right && b.bottom <= innerHeight }")
    check(gap, 'the bar sits inside the sidebar')
    for _ in range(5): t.js("document.getElementById('scroll').scrollTop = 1e6"); t.p.wait_for_timeout(500)
    check(t.js("() => { const a = [...document.querySelectorAll('nav a')].at(-1).getBoundingClientRect(); return a.bottom <= document.querySelector('#local-chat-cleaner-v1').shadowRoot.querySelector('#bar').getBoundingClientRect().top }"), 'the last chat can be scrolled clear of the bar')
    t.p.close()
    t = Page(b, "window.before = document.querySelector('nav').outerHTML")
    t.tick('Trip to Lisbon 0'); t.p.mouse.move(700, 300); t.p.keyboard.press('Escape')
    check(t.js("document.querySelector('nav').outerHTML === window.before && !document.querySelector('#local-chat-cleaner-v1')"), 'Escape closes and leaves the sidebar exactly as it was')
    t.chat('Trip to Lisbon 0').click(); check(t.js('window.navigated') == 1, 'chats open normally again')
    t.icon(); check(t.on() == 0 and t.bar('#bar').is_visible(), 'the icon turns it back on, nothing ticked')
    t.icon(); check(t.p.locator('#local-chat-cleaner-v1').count() == 0, 'the icon turns it off again')
    t.js("document.documentElement.lang = 'de'"); t.icon(); check('English' in t.bar('#note').inner_text(), 'warns when ChatGPT is not in English'); t.icon()
    t.js("document.documentElement.lang = 'en'; document.querySelector('nav').style.display='none'; document.querySelector('[data-testid=open-sidebar-button]').style.display=''")
    t.icon(); check(t.p.locator('a[data-bd]').first.is_visible(), 'opens a closed sidebar')
    t.tick('Trip to Lisbon 0'); t.js("document.querySelector('nav').style.display='none'"); t.p.wait_for_timeout(300)
    check(t.bar('#delete').is_disabled(), 'nothing can be deleted while the sidebar is hidden')
    t.js("document.querySelector('nav').style.display=''"); t.p.wait_for_timeout(300); check(t.on() == 1, 'ticks survive closing the sidebar')
    t.js("document.documentElement.className='dark'"); t.p.wait_for_timeout(300)
    check(t.bar('#bar').evaluate("e => e.classList.contains('dark')"), 'follows the dark theme')

def delete(b):
    t = Page(b)
    titles = lambda: t.js("[...document.querySelectorAll('nav a[data-bd] span')].map(e => e.textContent)")
    before = titles()
    t.tick('Trip to Lisbon 0', 'Fix React bug 1', 'Trip budget sheet 3', 'Birthday ideas 5')
    check(t.delete() == 'Deleted 4 chats.' and t.chat('Fix React bug 1').count() == 0, 'deletes ticked chats (hover-only and nested options buttons, custom GPT chat)')
    gone = [x for x in before if x not in titles()]
    check(gone == ['Trip to Lisbon 0', 'Fix React bug 1', 'Trip budget sheet 3', 'Birthday ideas 5'] and t.on() == 0, 'only those 4 are gone')
    t.tick('Broken confirm 6', 'Cover letter draft 7', 'Trip packing list 8')
    note = t.delete()
    check('Deleted 2 of 3' in note and 'Broken confirm 6' in note and t.on() == 1, 'skips a chat it cannot confirm, keeps it ticked, deletes the rest (both button labels)')
    check(t.clean() and not t.js('window.filesToggled'), 'leaves no dialog open, never touches "also delete files"')
    check(not t.js('window.navigated'), 'no chat was opened along the way')

def refuse(b):
    t = Page(b)
    t.rename(1, 'chat'); t.tick('chat')
    check('Nothing was deleted' in t.delete() and t.clean(), 'a chat titled "chat" is not confirmed via the heading')
    t.tick('chat'); t.rename(2, 'New chat'); t.rename(3, 'Blank name'); t.tick('New chat', 'Blank name')
    note = t.delete()
    check('Deleted 1 of 2' in note and 'Blank name' in note, 'deletes an untitled chat, refuses a titled one with a blank name')

def stop(b):
    t = Page(b)
    for i in (10, 11, 12): t.rename(i, f'Broken {i}')
    t.tick('Broken 10', 'Broken 11', 'Broken 12')
    note = t.delete()
    check('Nothing was deleted' in note and '2 failures in a row' in note and t.on() == 3, 'stops after 2 failures in a row, ticks kept')
    t.p.close(); t = Page(b)
    t.bar('#all').click(); t.bar('#delete').click(); t.bar('#confirm').click(); t.p.wait_for_timeout(300)
    t.chat('Trip packing list 18').click(force=True); check(not t.js('window.navigated'), 'clicks in the sidebar are ignored during a run')
    t.bar('#stop').click(); t.finished()
    left = t.p.locator('nav a[data-bd]').count()
    check(17 <= left < 20 and t.on() == left, f'Stop ends after the current chat, the rest stay ticked ({left} left)')

GROUPS = {f.__name__: f for f in (select, page_state, delete, refuse, stop)}
if len(sys.argv) > 1:
    with sync_playwright() as p:
        b = p.chromium.launch(); GROUPS[sys.argv[1]](b); b.close()
    sys.exit(1 if failures else 0)
with ThreadPoolExecutor() as pool:
    runs = list(pool.map(lambda g: subprocess.run([sys.executable, __file__, g], capture_output=True, text=True, timeout=120), GROUPS))
for g, r in zip(GROUPS, runs): print(f'[{g}]\n{r.stdout}{r.stderr}', end='')
bad = [g for g, r in zip(GROUPS, runs) if r.returncode]
print('All checks passed' if not bad else f'FAILED: {", ".join(bad)}')
sys.exit(1 if bad else 0)
