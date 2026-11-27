async (page) => {
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const position = () => page.evaluate(() => Math.round(scrollY));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('http://127.0.0.1:4173/?intro=off');
  await page.locator('#puer-tea .spirit-card').first().waitFor();
  await page.mouse.move(700, 450);
  for (let i = 0; i < 8; i++) {
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(650);
  check(await position() === 900, 'One wheel gesture must land at collection, not skip chapters');
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(650);
  check(await position() === 1800, 'Next gesture must land at green tea');
  await page.mouse.wheel(0, -120);
  await page.waitForTimeout(650);
  check(await position() === 900, 'Reverse wheel must return to collection');

  const labels = await page.locator('#puer-tea .spirit-card-name').allTextContents();
  check(labels.length === 6 && labels.slice(0, 5).every(s => s.startsWith('（生）'))
    && labels[5] === '（熟）普洱熟茶', 'Puer card prefixes');
  const href = await page.locator('#puer-tea .spirit-card').first().getAttribute('href');
  check(new URL(href, page.url()).searchParams.get('tea') === '老班章', 'Canonical URL must stay unchanged');

  await page.locator('#tea-grid .tea-card').first().click();
  await page.locator('#detail-dialog').waitFor({ state: 'visible' });
  const beforeDialog = await position();
  await page.mouse.move(700, 450);
  await page.mouse.wheel(0, 150);
  await page.waitForTimeout(650);
  check(await position() === beforeDialog, 'Dialog wheel must not change chapters');
  await page.locator('.dialog-close').click();

  await page.locator('#browse-all').click();
  await page.waitForTimeout(650);
  const greenTop = await page.locator('#green-tea').evaluate(e => e.getBoundingClientRect().top + scrollY);
  check(greenTop > 2700, 'Expanded catalogue must contain multiple screens');
  await page.mouse.move(700, 450);
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(650);
  check(await position() === 1800 && await position() < greenTop, 'Do not skip expanded catalogue rows');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.mouse.wheel(0, -120);
  await page.waitForTimeout(80);
  check(await position() === 900, 'Reduced motion must jump without animation');

  await page.goto(new URL(href, page.url()).href);
  check(await page.locator('#spirit-title').textContent() === '（生）老班章', 'Existing detail title must match');
  await page.goto('http://127.0.0.1:4173/?intro=off#puer-tea');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No horizontal overflow at 390px');
  console.log('PASS: wheel gesture lock, forward/back pages, dialog scroll, expanded catalogue, reduced motion, puer labels, unchanged URLs, detail title and mobile width.');
}
