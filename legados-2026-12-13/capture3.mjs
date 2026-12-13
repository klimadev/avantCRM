import { chromium } from '@playwright/test';
const BASE='https://assessoriavant.com.br'; const OUT='legados-2026-12-13';
const browser=await chromium.launch();
async function login(page){await page.goto(`${BASE}/login`,{waitUntil:'domcontentloaded'});await page.fill('input[name="email"]','limawebvision@gmail.com');await page.fill('input[name="password"]','12345678');await page.click('button[type="submit"]');await page.waitForURL(u=>!u.pathname.startsWith('/login'),{timeout:20000});}
async function measure(page,label){
  const m=await page.evaluate(()=>{
    const d=document.querySelector('[role="dialog"]'); if(!d) return null;
    const r=d.getBoundingClientRect(); const h=document.querySelector('[data-testid="sheet-handle"]'); const hr=h?h.getBoundingClientRect():null;
    const hdr=d.querySelector('.sheet-header'); const hdrR=hdr?hdr.getBoundingClientRect():null;
    const f=d.querySelector('.sheet-footer'); const fr=f?f.getBoundingClientRect():null;
    return {x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom,right:r.right,vw:innerWidth,vh:innerHeight,snap:d.getAttribute('data-snap'),handleBelow: hr&&hdrR? hdrR.y>=hr.bottom-1:null,footerAtBottom: fr? Math.abs(r.bottom-fr.bottom)<2:null,cls:d.className};
  }); console.log(label, JSON.stringify(m)); return m;
}
// desktop funnel again (1240 check)
const page=await browser.newPage({viewport:{width:1440,height:900}});
await login(page);
await page.goto(`${BASE}/funnel`,{waitUntil:'domcontentloaded'}); await page.waitForTimeout(2600);
try{ await page.getByRole('button',{name:/Configurar funis/}).first().click({timeout:5000}); await page.locator('[data-testid="funnel-config-drawer"]').waitFor({state:'visible',timeout:8000}); await page.waitForTimeout(900); await page.screenshot({path:`${OUT}/desktop-funnel-config.png`}); await measure(page,'desktop-funnel-config'); await page.keyboard.press('Escape'); }catch(e){ console.log('desktop funnel fail',String(e).split('\n')[0]); }
await page.close();
// mobile 390 + 360 funnel
for(const w of [390,360]){
  const ctx=await browser.newContext({viewport:{width:w,height:844},isMobile:true,hasTouch:true});
  const mp=await ctx.newPage(); await login(mp);
  await mp.goto(`${BASE}/funnel`,{waitUntil:'domcontentloaded'}); await mp.waitForTimeout(2600);
  try{ await mp.getByRole('button',{name:/Configurar funis/}).first().click({timeout:5000}); await mp.locator('[data-testid="funnel-config-drawer"]').waitFor({state:'visible',timeout:8000}); await mp.waitForTimeout(900); await mp.screenshot({path:`${OUT}/mobile-funnel-config-${w}.png`}); await measure(mp,`mobile-funnel-${w}`); }catch(e){ console.log('mobile fail',w,String(e).split('\n')[0]); }
  await mp.close(); await ctx.close();
}
await browser.close(); console.log('done3');
