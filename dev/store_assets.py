"""Render Chrome Web Store screenshots (1280x800) and the small promo tile (440x280)
from the real extension running on the mock page. Run: python3 dev/store_assets.py"""
import base64, pathlib
from PIL import Image
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'store'; OUT.mkdir(exist_ok=True)
MOCK = (ROOT / 'dev/mock-chatgpt.html').read_text()
TITLES = ["Trip itinerary for Lisbon", "Fix useEffect infinite loop", "Lentil soup recipe", "Cover letter draft for product role",
  "SQL window functions explained", "Birthday gift ideas for Dad", "Refactor auth middleware", "Weekly meal plan",
  "Explain Kubernetes pods simply", "Email to landlord about repairs", "Draft blog post on testing", "Translate menu to Spanish",
  "Marathon training plan", "Draft wedding toast", "Regex for email validation", "Summarise meeting notes",
  "Monstera plant care", "Python script to rename files", "Tax deductions for freelancers", "Draft newsletter intro",
  "Compare two job offers", "Kids science fair ideas", "Draft apology email", "Learn Spanish verbs", "Old test chat"]
ICON = base64.b64encode((ROOT / 'assets/icon-512.png').read_bytes()).decode()

def sidebar_png(page, path):
    page.mouse.move(900, 300); page.wait_for_timeout(150)
    page.screenshot(path=str(path), clip={'x': 0, 'y': 0, 'width': 260, 'height': 420})

def frame(b, name, title, sub, panel, dark=False, size=(1280, 800)):
    w, h = size
    img = base64.b64encode(panel.read_bytes()).decode()
    pw, ph = Image.open(panel).size
    k = min(520 / pw, (h - 110) / ph); dw, dh = round(pw * k), round(ph * k)
    bg = 'linear-gradient(135deg,#1c1f2e 0%,#262b45 100%)' if dark else 'linear-gradient(135deg,#eef2ff 0%,#dfe6ff 55%,#cfd9ff 100%)'
    fg, mu = ('#f4f5fb', '#b9bfd6') if dark else ('#141a33', '#4a5275')
    html = f"""<html><body style="margin:0;width:{w}px;height:{h}px;background:{bg};font-family:-apple-system,'SF Pro Display','Segoe UI',system-ui,sans-serif;display:flex;align-items:center;gap:48px;padding:0 64px;box-sizing:border-box;overflow:hidden">
      <div style="flex:1;min-width:0">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:28px"><img src="data:image/png;base64,{ICON}" width=44 height=44><span style="font-size:20px;font-weight:600;color:{fg}">Bulk Delete for ChatGPT</span></div>
        <h1 style="font-size:50px;line-height:1.08;letter-spacing:-.02em;text-wrap:balance;margin:0 0 20px;color:{fg};font-weight:700">{title}</h1>
        <p style="font-size:21px;line-height:1.45;margin:0;color:{mu};max-width:460px">{sub}</p>
      </div>
      <img src="data:image/png;base64,{img}" width={dw} height={dh} style="flex-shrink:0;border-radius:18px;box-shadow:0 30px 80px rgba(20,30,80,.28),0 4px 14px rgba(20,30,80,.12)">
    </body></html>"""
    pg = b.new_page(viewport={'width': w, 'height': h}); pg.set_content(html); pg.wait_for_timeout(150)
    pg.screenshot(path=str(OUT / name)); pg.close()

with sync_playwright() as p:
    b = p.chromium.launch()
    shots = ROOT / 'store/.panels'; shots.mkdir(exist_ok=True)
    def stage(dark=False):
        ctx = b.new_context(viewport={'width': 1280, 'height': 420}, device_scale_factor=2, color_scheme='dark' if dark else 'light')
        page = ctx.new_page()
        page.add_init_script(f"window.MOCK_TITLES = {TITLES!r}; window.MOCK_TOTAL = {len(TITLES)};")
        page.route('**/*', lambda r: r.fulfill(body=MOCK, content_type='text/html') if r.request.url.startswith('https://chatgpt.com/') else r.abort())
        page.goto('https://chatgpt.com/c/00000003-0000-4000-8000-000000000003')
        if dark: page.evaluate("document.documentElement.className='dark'")
        page.add_script_tag(path=str(ROOT / 'cleaner.js')); page.wait_for_timeout(400)
        return ctx, page
    S = lambda page, sel: page.locator('#local-chat-cleaner-v1').locator(sel)

    def tick(page, *rows):
        for i in rows: page.locator('nav a[data-bd]').nth(i).click(position={'x': 18, 'y': 15})
    ctx, page = stage()
    tick(page, 0, 2, 3, 5, 6); sidebar_png(page, shots / 'select.png')
    S(page, '#delete').click(); sidebar_png(page, shots / 'confirm.png')
    S(page, '#confirm').click(); page.locator('nav a[data-bd=on]').nth(3).wait_for(); page.wait_for_function("() => document.querySelectorAll('nav a[data-bd=on]').length === 3")
    page.wait_for_function("() => !document.querySelector('[role=menu],[role=dialog]')"); sidebar_png(page, shots / 'progress.png'); ctx.close()
    ctx, page = stage(dark=True)
    tick(page, 1, 3, 4, 6); sidebar_png(page, shots / 'dark.png'); ctx.close()

    frame(b, '1-select.png', 'Delete ChatGPT chats in bulk', 'Checkboxes appear right in your sidebar. Tick the chats you want gone.', shots / 'select.png')
    frame(b, '2-confirm.png', 'One question, then done', 'Nothing is ticked until you tick it, and nothing is deleted until you confirm.', shots / 'confirm.png')
    frame(b, '3-progress.png', 'Stop any time', "Each chat is deleted through ChatGPT's own menu. If its confirmation doesn't match your chat, it's skipped.", shots / 'progress.png')
    frame(b, '4-dark.png', 'Private, and at home in dark mode', 'No servers, no tracking, nothing stored. It runs only when you click it.', shots / 'dark.png', dark=True)

    # Small promo tile 440x280
    pg = b.new_page(viewport={'width': 440, 'height': 280})
    pg.set_content(f"""<html><body style="margin:0;width:440px;height:280px;background:linear-gradient(135deg,#4c6ef5,#364fc7);font-family:-apple-system,'Segoe UI',system-ui,sans-serif;display:flex;align-items:center;gap:22px;padding:0 34px;box-sizing:border-box;color:#fff">
      <img src="data:image/png;base64,{ICON}" width=104 height=104 style="filter:drop-shadow(0 8px 18px rgba(0,0,0,.25))">
      <div><div style="font-size:30px;font-weight:700;line-height:1.08;letter-spacing:-.01em">Bulk Delete<br>for ChatGPT</div>
      <div style="font-size:15px;opacity:.88;margin-top:10px;line-height:1.35">Tick the chats.<br>Delete them in one go.</div></div></body></html>""")
    pg.wait_for_timeout(100); pg.screenshot(path=str(OUT / 'promo-small-440x280.png')); pg.close()
    b.close()
print('\n'.join(sorted(str(f.relative_to(ROOT)) for f in OUT.glob('*.png'))))
