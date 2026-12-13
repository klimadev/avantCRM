import { chromium } from '@playwright/test';
const BASE='https://assessoriavant.com.br'; const OUT='legados-2026-12-13';
const browser=await chromium.launch();
async function login(page){await page.goto(`${BASE}/login`,{waitUntil:'domcontentloaded'});await page.fill('input[name="email"]','limawebvision@gmail.com');await page.fill('input[name="password"]','12345678');await page.click('button[type="submit"]');await page.waitForURL(u=>!u.pathname.startsWith('/login'),{timeout:20000});}
async function measure(page,label){
  const m=await page.evaluate(()=>{
    const d=document.querySelector('[role="dialog"]');
    if(!d) return null;
    const r=d.getBoundingClientRect();
    const handle=document.querySelector('[data-testid="sheet-handle"]');
    const hr=handle?handle.getBoundingClientRect():null; const hdr=d.querySelector('.sheet-header'); const hdrR=hdr?hdr.getBoundingClientRect():null;
    const foot=d.querySelector('.sheet-footer'); const fr=foot?foot.getBoundingClientRect():null;
    return {x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom,vw:innerWidth,vh:innerHeight,cls:d.className,snap:d.getAttribute('data-snap'),
      handle: hr?{x:hr.x,y:hr.y,w:hr.width,h:hr.height}:null, headerBelowHandle: hr&&hdrR? hdrR.y>=hr.bottom-1 : null,
      footerAtBottom: fr? Math.abs(r.bottom-fr.bottom)<2 : null, testid:d.getAttribute('data-testid')};
  });
  console.log(label, JSON.stringify(m)); return m;
}
async function step(label, fn){
  try{ await fn(); console.log('OK',label);}catch(e){ console.log('FAIL',label, String(e).split('\n')[0]); }
  await new Promise(r=>setTimeout(r,600));
}
const page=await browser.newPage({viewport:{width:1440,height:900}});
await login(page);
// funnel mobile will be later; desktop remaining attempts
await page.goto(`${BASE}/tasks`,{waitUntil:'domcontentloaded'}); await page.waitForTimeout(2600);
await step('desktop-tasks-page', async()=>{ await page.screenshot({path:`${OUT}/desktop-tasks-page.png`}); });
await step('desktop-task-drawer', async()=>{
  const t=page.locator('.task-open-title').first(); const n=await t.count(); console.log('task-open-title count',n);
  if(n>0){ await t.click({timeout:4000}); await page.locator('[data-testid="task-drawer"]').waitFor({state:'visible',timeout:6000}); await page.waitForTimeout(800); await page.screenshot({path:`${OUT}/desktop-task-drawer.png`}); await measure(page,'desktop-task-drawer'); await page.keyboard.press('Escape'); }
});
await page.goto(`${BASE}/base`,{waitUntil:'domcontentloaded'}); await page.waitForTimeout(2600);
await step('desktop-base-page', async()=>{ await page.screenshot({path:`${OUT}/desktop-base-page.png`}); });
await step('desktop-contact-profile', async()=>{
  const rows=page.locator('tbody tr'); const n=await rows.count(); console.log('base rows',n);
  if(n>0){ await rows.first().click({timeout:4000}); await page.waitForTimeout(1200); await page.screenshot({path:`${OUT}/desktop-contact-profile.png`}); await measure(page,'desktop-contact-profile'); await page.keyboard.press('Escape').catch(()=>{}); }
});
await step('desktop-release-check', async()=>{
  const c=await page.locator('[data-testid="release-announcement"]').count(); console.log('release count',c);
  if(c>0){ await page.screenshot({path:`${OUT}/desktop-release.png`}); await measure(page,'desktop-release'); await page.keyboard.press('Escape'); }
});
await step('desktop-create-deal-check', async()=>{
  await page.goto(`${BASE}/funnel`,{waitUntil:'domcontentloaded'}); await page.waitForTimeout(2200);
  const b=page.getByRole('button',{name:/Novo negócio/}).first(); console.log('create enabled?', await b.isEnabled().catch(()=>false));
});
await page.close();
// mobile
const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const mp=await ctx.newPage();
await login(mp);
await mp.goto(`${BASE}/funnel`,{waitUntil:'domcontentloaded'}); await mp.waitForTimeout(2600);
await step('mobile-funnel-config', async()=>{
  const b=mp.getByRole('button',{name:/Configurar funis/}).first(); if(await b.count()>0) await b.click({timeout:5000});
  await mp.locator('[data-testid="funnel-config-drawer"]').waitFor({state:'visible',timeout:8000});
  await mp.waitForTimeout(900); await mp.screenshot({path:`${OUT}/mobile-funnel-config.png`}); await measure(mp,'mobile-funnel-config');
  await mp.keyboard.press('Escape');
});
await mp.goto(`${BASE}/tasks`,{waitUntil:'domcontentloaded'}); await mp.waitForTimeout(2600);
await step('mobile-task-drawer', async()=>{
  const t=mp.locator('.task-open-title').first(); const n=await t.count(); console.log('m task count',n);
  if(n>0){ await t.click({timeout:4000}); await mp.locator('[data-testid="task-drawer"]').waitFor({state:'visible',timeout:6000}); await mp.waitForTimeout(800); await mp.screenshot({path:`${OUT}/mobile-task-drawer.png`}); await measure(mp,'mobile-task-drawer'); await mp.keyboard.press('Escape'); }
});
await mp.goto(`${BASE}/base`,{waitUntil:'domcontentloaded'}); await mp.waitForTimeout(2600);
await step('mobile-contact-profile', async()=>{
  const rows=mp.locator('tbody tr'); const n=await rows.count(); console.log('m base rows',n);
  if(n>0){ await rows.first().click({timeout:4000}); await mp.waitForTimeout(1200); await mp.screenshot({path:`${OUT}/mobile-contact-profile.png`}); await measure(mp,'mobile-contact-profile'); await mp.keyboard.press('Escape').catch(()=>{}); }
});
await step('mobile-release-check', async()=>{
  const c=await mp.locator('[data-testid="release-announcement"]').count(); console.log('m release count',c);
  if(c>0){ await mp.screenshot({path:`${OUT}/mobile-release.png`}); await measure(mp,'mobile-release'); }
});
await mp.close(); await ctx.close(); await browser.close(); console.log('done2');
