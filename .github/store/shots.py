"""Store screenshots for Blokla. Env: APP (url), OUT (dir), LANGS (optional, comma list)."""
import asyncio, os
from playwright.async_api import async_playwright

APP = os.environ.get('APP', 'http://localhost:8765/')
OUT = os.environ.get('OUT', 'shots')
LANGS = os.environ.get('LANGS', 'en,tr,de,es,fr,it,pt,ru,ja,zh').split(',')
SCENES = [('1-combo', 'combo'), ('2-drag', 'drag'), ('3-home', 'home'), ('4-daily', 'daily'), ('5-record', 'over')]

async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for lang in LANGS:
            for fname, scene in SCENES:
                ctx = await b.new_context(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1, locale=lang)
                pg = await ctx.new_page()
                errs = []
                pg.on('pageerror', lambda e: errs.append(str(e)))
                await pg.goto(APP + '?lang=' + lang)
                await pg.evaluate("() => { localStorage.clear(); }")
                await pg.goto(APP + '?lang=' + lang)
                await pg.wait_for_timeout(300)
                await pg.evaluate("() => { document.getElementById('bgfx').style.display = 'none'; }") if scene != 'home' else None
                res = await pg.evaluate(f"() => window.__blokla.scene('{scene}')")
                await pg.wait_for_timeout(700)
                if scene in ('combo', 'drag'):
                    await pg.evaluate("() => window.__blokla.render()")
                path = os.path.join(OUT, f'{lang}-{fname}.png')
                await pg.screenshot(path=path)
                print(path, res, errs)
                if errs:
                    raise SystemExit('page errors: ' + '; '.join(errs))
                await ctx.close()
        await b.close()

asyncio.run(main())
