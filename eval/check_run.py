#!/usr/bin/env python3
"""Plays video files through the deployed Check page exactly as a user does (open a video file, drag a box around the
interpreter, Start checking) in headless Chromium, and saves everything the page showed.
usage: check_run.py jobs.json OUTDIR      jobs: [{"id","video","box":[x,y,w,h]}] with the box in 0-1 of the picture"""
import asyncio, json, os, sys, time
from playwright.async_api import async_playwright
B = os.environ.get("BASE", "https://hk-iris-5-hackathon.fly.dev")
async def one(ctx, job, out):
    pg = await ctx.new_page()
    await pg.goto(B + "/check", wait_until="networkidle")
    await pg.set_input_files("input[type=file]", job["video"])
    await pg.wait_for_function("() => { const v = document.querySelector('video'); return v && v.videoWidth > 0 }", timeout=60000)
    dur = await pg.evaluate("document.querySelector('video').duration")
    await pg.locator("video").first.scroll_into_view_if_needed()
    bb = await pg.locator("video").first.bounding_box(); x, y, w, h = job["box"]
    await pg.mouse.move(bb["x"] + x * bb["width"], bb["y"] + y * bb["height"]); await pg.mouse.down()
    await pg.mouse.move(bb["x"] + (x + w) * bb["width"], bb["y"] + (y + h) * bb["height"], steps=10); await pg.mouse.up()
    await pg.get_by_role("button", name="Start checking").click()
    t0 = time.time(); states = []; last = None
    while time.time() - t0 < dur + 120:
        c = await pg.evaluate("window.__CHECK && JSON.parse(JSON.stringify(window.__CHECK))")
        if c:
            if c["state"] != (last or {}).get("state"): states.append([round(await pg.evaluate("document.querySelector('video').currentTime"), 1), c["state"]])
            last = c
            if c["status"] in ("ended", "error") and time.time() - t0 > 20:
                await asyncio.sleep(12); last = await pg.evaluate("JSON.parse(JSON.stringify(window.__CHECK))")
                if last["state"] != c["state"]: states.append(["after the end", last["state"]])
                break
        if job.get("film"): await pg.screenshot(path=os.path.join(out, "film", f"{len(os.listdir(os.path.join(out, 'film'))):05d}_{time.time() - t0:07.2f}.jpg"), type="jpeg", quality=92); continue
        await asyncio.sleep(0.5)
    if job.get("shot"): await pg.screenshot(path=os.path.join(out, job["id"] + ".png"), full_page=True)
    last["events"] = [e for e in last.get("events") or [] if "delta" not in e["type"]]
    json.dump({**job, "duration": dur, "recorded": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "states": states, "final": last}, open(os.path.join(out, job["id"] + ".json"), "w"), indent=1)
    print(job["id"], states, "ticks", len(last["ticks"]), [t["score"] for t in last["ticks"]], [[(d["said"], d["signed"], d.get("look")) for d in t.get("details") or []] for t in last["ticks"]], last.get("error"), flush=True)
    await pg.close()
async def main():
    jobs = json.load(open(sys.argv[1])); out = sys.argv[2]; os.makedirs(os.path.join(out, "film"), exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        ctx = await b.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1.5)
        for i in range(0, len(jobs), 2): await asyncio.gather(*[one(ctx, j, out) for j in jobs[i:i + 2]])
        await b.close()
asyncio.run(main())
