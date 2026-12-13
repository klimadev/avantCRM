import { chromium } from '@playwright/test';
const BASE='https://assessoriavant.com.br'; const OUT='legados-2026-12-13';
const browser=await chromium.launch();
async function login(page){await page.goto(`${BASE}/login`,{waitUntil:'domcontentloaded'});await page.fill('input[name="email"]','limawebvision@gmail.com');await page.fill('input[name="password"]','12345678');await page.click('button[type="submit"]');await page.waitForURL(u=>!u.pathname.startsWith('/login'),{timeout:20000});}
async function measure(page,label){
  const m=await page.evaluate(()=>{
    const d=document.querySelector('[data-testid="funnel-config-drawer"],[data-testid="deal-drawer"],[data-testid="create-deal-drawer"],[data-testid="task-drawer"],[data-testid="contact-profile-drawer"],[data-testid="release-announcement"],[role="dialog"]');
    if(!d) return null;
    const r=d.getBoundingClientRect(); const cs=getComputedStyle(d);
    const handle=document.querySelector('[data-testid="sheet-handle"]');
    const hr=handle?handle.getBoundingClientRect():null; const hdr=d.querySelector('.sheet-header'); const hdrR=hdr?hdr.getBoundingClientRect():null;
    const foot=d.querySelector('.sheet-footer'); const fr=foot?foot.getBoundingClientRect():null;
    return {x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom,right:r.right,vw:innerWidth,vh:innerHeight,cls:d.className,snap:d.getAttribute('data-snap'),
      handle: hr?{x:hr.x,y:hr.y,w:hr.width,h:hr.height}:null, headerY:hdrR?hdrR.y:null, headerBelowHandle: hr&&hdrR? hdrR.y>=hr.bottom-1 : null,
      footer: fr?{y:fr.y,bottom:fr.bottom,h:fr.height}:null, footerAtBottom: fr? Math.abs(d.getBoundingClientRect().bottom-fr.bottom)<2 : null};
  });
  console.log(label, JSON.stringify(m));
  return m;
}
async function openAndShot(page, label, setup){
  await setup();
  await page.waitForTimeout(900);
  await page.screenshot({path:`${OUT}/${label}.png`});
  const m=await measure(page,label);
  await page.keyboard.press('Escape').catch(()=>undefined);
  await page.waitForTimeout(500);
  return m;
}
async function shotDismiss(page,label,setup){
  await setup(); await page.waitForTimeout(900);
  await page.screenshot({path:`${OUT}/${label}.png`});
  await measure(page,label);
  await page.keyboard.press('Escape').catch(()=>undefined); await page.waitForTimeout(500);
}

// ---------- DESKTOP ----------
const page=await browser.newPage({viewport:{width:1440,height:900}});
await login(page);
// Funnel config
await page.goto(`${BASE}/funnel`,{waitUntil:'domcontentloaded'}); await page.waitForTimeout(2800);
await openAndShot(page,'desktop-funnel-config', async()=>{
  const b=page.getByRole('button',{name:/Configurar funis/}).first(); console.log('cfg btn',await b.count().catch(()=>-1)); if(await b.count().catch(()=>0)>0) await b.click();
  await page.locator('[data-testid="funnel-config-drawer"]').waitFor({state:'visible',timeout:10000}).catch(()=>undefined);
});
// Deal detail: click first card/link in kanban
await openAndShot(page,'desktop-deal-drawer', async()=>{
  const c=page.locator('.kanban-board [data-deal-id], .kanban-card, [class*="kanban"] >> text=/R\$/').first();
  console.log('deal card count', await page.locator('.kanban-board').count().catch(()=>-1));
  // click first deal card generically
  const card=page.locator('.kanban-card').first();
  if(await card.count().catch(()=>0)>0){ await card.click().catch(()=>undefined); }
  else { await page.locator('button').filter({hasText:/deal|negócio/i}).first().click().catch(()=>undefined); }
  await page.locator('[data-testid="deal-drawer"]').waitFor({state:'visible',timeout:8000}).catch(()=>undefined);
});
// Create deal: Novo negócio button on funnel
await openAndShot(page,'desktop-create-deal', async()=>{
  await page.goto(`${BASE}/funnel`,{waitUntil:'domcontentloaded'}); await page.waitForTimeout(2000);
  const b=page.getByRole('button',{name:/Novo negócio/}).first(); console.log('create btn',await b.count().catch(()=>-1)); if(await b.count().catch(()=>0)>0) await b.click();
  await page.locator('[data-testid="create-deal-drawer"]').waitFor({state:'visible',timeout:8000}).catch(()=>undefined);
});
// Task drawer
await page.goto(`${BASE}/tasks`,{waitUntil:'domcontentloaded'}); await page.waitForTimeout(2800);
await openAndShot(page,'desktop-task-drawer', async()=>{
  const t=page.locator('.task-open-title').first(); console.log('task title',await t.count().catch(()=>-1)); if(await t.count().catch(()=>0)>0) await t.click();
  await page.locator('[data-testid="task-drawer"]').waitFor({state:'visible',timeout:8000}).catch(()=>undefined);
});
// Contact profile
await page.goto(`${BASE}/base`,{waitUntil:'domcontentloaded'}); await page.waitForTimeout(2800);
await openAndShot(page,'desktop-contact-profile', async()=>{
  const row=page.locator('tbody tr, [class*="contact"]').first();
  const link=page.getByRole('button',{name:/perfil|ver/i}).first();
  if(await link.count().catch(()=>0)>0) await link.click().catch(()=>undefined);
  else if(await row.count().catch(()=>0)>0) await row.click().catch(()=>undefined);
  await page.locator('[data-testid="contact-profile-drawer"]').waitFor({state:'visible',timeout:8000}).catch(()=>undefined);
});
// Release announcement: only if unread minor exists for this user; check visibility
const relVisible=await page.locator('[data-testid="release-announcement"]').count().catch(()=>0);
console.log('release count on /base', relVisible);
if(relVisible>0){ await page.screenshot({path:`${OUT}/desktop-release.png`}); await measure(page,'desktop-release'); }
else {
  // navigate to dashboard root (Layout mounts it everywhere except /novidades)
  await page.goto(`${BASE}/`,{waitUntil:'domcontentloaded'}); await page.waitForTimeout(2500);
  const c2=await page.locator('[data-testid="release-announcement"]').count().catch(()=>0);
  console.log('release count on dashboard', c2);
  if(c2>0){ await page.screenshot({path:`${OUT}/desktop-release.png`}); await measure(page,'desktop-release'); await page.keyboard.press('Escape').catch(()=>undefined); await page.waitForTimeout(400); }
  else console.log('RELEASE: nao exibido p/ este usuario (sem minor nao lida) — sem screenshot');
}
await page.close();

// ---------- MOBILE 390 ----------
const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const mp=await ctx.newPage();
await login(mp);
await mp.goto(`${BASE}/funnel`,{waitUntil:'domcontentloaded'}); await mp.waitForTimeout(2800);
await openAndShot(mp,'mobile-funnel-config', async()=>{
  const b=mp.getByRole('button',{name:/Configurar funis/}).first(); console.log('m cfg',await b.count().catch(()=>-1)); if(await b.count().catch(()=>0)>0) await b.click();
  await mp.locator('[data-testid="funnel-config-drawer"]').waitFor({state:'visible',timeout:10000}).catch(()=>undefined);
});
await openAndShot(mp,'mobile-deal-drawer', async()=>{
  const card=mp.locator('.kanban-card').first();
  if(await card.count().catch(()=>0)>0) await card.click().catch(()=>undefined);
  await mp.locator('[data-testid="deal-drawer"]').waitFor({state:'visible',timeout:8000}).catch(()=>undefined);
});
await openAndShot(mp,'mobile-create-deal', async()=>{
  await mp.goto(`${BASE}/funnel`,{waitUntil:'domcontentloaded'}); await mp.waitForTimeout(2000);
  const b=mp.getByRole('button',{name:/Novo negócio/}).first(); console.log('m create',await b.count().catch(()=>-1)); if(await b.count().catch(()=>0)>0) await b.click();
  await mp.locator('[data-testid="create-deal-drawer"]').waitFor({state:'visible',timeout:8000}).catch(()=>undefined);
});
await mp.goto(`${BASE}/tasks`,{waitUntil:'domcontentloaded'}); await mp.waitForTimeout(2800);
await openAndShot(mp,'mobile-task-drawer', async()=>{
  const t=mp.locator('.task-open-title').first(); console.log('m task',await t.count().catch(()=>-1)); if(await t.count().catch(()=>0)>0) await t.click();
  await mp.locator('[data-testid="task-drawer"]').waitFor({state:'visible',timeout:8000}).catch(()=>undefined);
});
await mp.goto(`${BASE}/base`,{waitUntil:'domcontentloaded'}); await mp.waitForTimeout(2800);
await openAndShot(mp,'mobile-contact-profile', async()=>{
  const link=mp.getByRole('button',{name:/perfil|ver/i}).first();
  if(await link.count().catch(()=>0)>0) await link.click().catch(()=>undefined);
  else { const row=mp.locator('tbody tr').first(); if(await row.count().catch(()=>0)>0) await row.click().catch(()=>undefined); }
  await mp.locator('[data-testid="contact-profile-drawer"]').waitFor({state:'visible',timeout:8000}).catch(()=>undefined);
});
const mrel=await mp.locator('[data-testid="release-announcement"]').count().catch(()=>0);
console.log('m release count', mrel);
if(mrel>0){ await mp.screenshot({path:`${OUT}/mobile-release.png`}); await measure(mp,'mobile-release'); }
else console.log('MOBILE RELEASE: nao exibido p/ este usuario (sem minor nao lida)');
await mp.close(); await ctx.close();
await browser.close(); console.log('done');
