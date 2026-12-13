import { chromium } from '@playwright/test';
const BASE='https://assessoriavant.com.br'; const OUT='sheets3-2026-12-13';
const browser=await chromium.launch();
async function login(page){await page.goto(`${BASE}/login`,{waitUntil:'domcontentloaded'});await page.fill('input[name="email"]','limawebvision@gmail.com');await page.fill('input[name="password"]','12345678');await page.click('button[type="submit"]');await page.waitForURL(u=>!u.pathname.startsWith('/login'),{timeout:20000});}
async function measure(page,label){
  const m=await page.evaluate(()=>{
    const d=document.querySelector('.drawer, [role="dialog"]');
    if(!d) return null;
    const r=d.getBoundingClientRect(); const cs=getComputedStyle(d);
    return {x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom,right:r.right,vw:innerWidth,vh:innerHeight,top:cs.top,bottomCss:cs.bottom,cls:d.className};
  });
  console.log(label, JSON.stringify(m));
}
// Desktop legacy: /funnel -> Configurar funis (Drawer 1240px)
const page=await browser.newPage({viewport:{width:1440,height:900}});
await login(page);
await page.goto(`${BASE}/funnel`,{waitUntil:'domcontentloaded'});
await page.waitForTimeout(2500);
const cfg=page.getByRole('button',{name:/Configurar funis/}).first();
console.log('cfg count', await cfg.count().catch(()=>-1));
if(await cfg.count().catch(()=>0)>0){
  await cfg.click();
  await page.locator('.drawer').waitFor({state:'visible',timeout:10000}).catch(()=>undefined);
  await page.waitForTimeout(800);
  await measure(page,'desktop-funnel-config');
  await page.screenshot({path:`${OUT}/desktop-drawer-legado-funil.png`});
  await page.keyboard.press('Escape'); await page.waitForTimeout(700);
}
// Tasks legacy drawer if funnel failed
await page.goto(`${BASE}/tasks`,{waitUntil:'domcontentloaded'});
await page.waitForTimeout(2500);
await page.screenshot({path:`${OUT}/desktop-tasks.png`}).catch(()=>undefined);
await page.close();
// Mobile legacy: /funnel config
const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const mp=await ctx.newPage();
await login(mp);
await mp.goto(`${BASE}/funnel`,{waitUntil:'domcontentloaded'});
await mp.waitForTimeout(2500);
const cfg2=mp.getByRole('button',{name:/Configurar funis/}).first();
console.log('cfg mobile', await cfg2.count().catch(()=>-1));
if(await cfg2.count().catch(()=>0)>0){
  await cfg2.click();
  await mp.locator('.drawer').waitFor({state:'visible',timeout:10000}).catch(()=>undefined);
  await mp.waitForTimeout(800);
  await measure(mp,'mobile-funnel-config-390');
  await mp.screenshot({path:`${OUT}/mobile-drawer-legado-funil.png`});
}
await mp.close(); await ctx.close();
await browser.close(); console.log('done');
