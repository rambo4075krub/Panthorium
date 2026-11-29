(function () {
  'use strict';
  const ID = 'billing';
  const catalog = window.PanthoriumBillingCatalog;
  if (!catalog) return;
  const tabs = [['membership', 'สมาชิก'], ['ai', 'เครดิต Sentinel AI เพิ่ม'], ['storage', 'พื้นที่ / ดาวน์โหลด'], ['organizations', 'องค์กร']];
  const os = () => typeof OS !== 'undefined' ? OS : null;
  const price = value => value.toLocaleString('th-TH') + ' บาท';
  const nativeAndroid = () => window.Capacitor?.isNativePlatform?.() === true || /\bPanthoriumAndroid\b/i.test(navigator.userAgent);
  const playPlugin = () => window.Capacitor?.Plugins?.PanthoriumBilling;
  const pausedLabel = 'ปิดขายชั่วคราว';

  function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text != null) element.textContent = text;
    if (className) element.className = className;
    return element;
  }
  function button(text, action, className) {
    const result = node('button', text, className);
    result.type = 'button';
    result.addEventListener('click', action);
    return result;
  }
  function serviceInfo() {
    const info = node('section', null, 'pb-conditions'); info.dataset.aiService = '';
    info.append(node('h3', 'บริการที่คุณได้รับ'), node('p', catalog.serviceDescription), node('p', 'Sentinel AI รองรับข้อความและเสียง โดยใช้เครดิตตามสิทธิ์ของบัญชี เมื่อเครดิตไม่เพียงพอ กรุณารอรอบสิทธิ์ใหม่หรือเพิ่มเครดิตก่อนใช้งานต่อ'));
    const details = document.createElement('details'); const title = node('summary', 'ความหมายข้อความเข้า/ออก วิธีใช้ และอัตราโควต้า');
    details.append(title, node('p', catalog.usageExplanation), node('p', 'วิธีใช้: สมัครและเข้าสู่บัญชี → เปิดผู้ช่วย AI → พิมพ์คำถามหรือเปิดไมโครโฟนและอนุญาตเมื่อใช้เสียง → รับคำตอบในระบบ เมื่อซื้อแพ็กเกจ สิทธิ์จะเพิ่มในบัญชีหลังยืนยันการชำระสำเร็จ'));
    const list = node('ul'); catalog.conversionDetails.forEach(text => list.append(node('li', text)));
    details.append(list, node('p', 'ตัวอย่าง Sentinel AI: ส่งข้อความ 1,000 โทเคน รับคำตอบ 200 โทเคน และใช้การคิด 100 โทเคน ใช้ 2,500 เครดิต การใช้งานผสมคิดรวมจากยอดเดียวกัน'), node('p', 'ข้อความบริบทและข้อความถอดเสียงที่ส่งให้ AI ประมวลผลอาจนับเป็นโทเคนเพิ่มเติม นับตามข้อมูลการใช้บริการ รวมการคิดและบริบทที่ประมวลผลซ้ำ อาจกันเครดิตก่อนเริ่มและคืนส่วนที่ไม่ได้ใช้เมื่อยืนยันยอดได้ เครดิตเป็นหน่วยบริการ ไม่ใช่เงินและโอนหรือแลกเงินสดไม่ได้'));
    info.append(details); return info;
  }
  function open() {
    if (!os() || typeof createWindow !== 'function') return false;
    if (os().windows.has(ID)) { window.PanthoriumWindowManager?.restore?.(ID); return true; }
    createWindow(ID, '💳 แพ็กเกจและชำระเงิน', markup(), { width: 1040, height: 720 });
    const root = document.querySelector('.window[data-id="billing"] [data-billing-root]');
    if (!root) return false;
    let category = 'membership';
    const nav = root.querySelector('[data-tabs]');
    const main = root.querySelector('[data-content]');
    const announce = root.querySelector('[data-status]');
    let playReady = false; let playOffers = new Map();
    async function loadPlay() {
      if (!nativeAndroid() || !playPlugin()) return;
      const owner = os()?.state?.user?.id || os()?.state?.user?.sub;
      const same = () => root.isConnected && (os()?.state?.user?.id || os()?.state?.user?.sub) === owner;
      const backend = String(window.PanthoriumAuth?.getBackendUrl?.() || os()?.config?.backendUrl || '').replace(/\/$/,'');
      try {
        const response = await fetch(backend+'/api/billing/play/status',{signal:AbortSignal.timeout(15000)}); const status = await response.json();
        if(!same() || !response.ok || !status.checkoutEnabled)return;
        const details = await playPlugin().getProducts({productIds:status.products.map(p=>p.storeProductId)});
        if(!same())return;
        playOffers = new Map(status.products.map(product=>[product.productId,details.products.find(offer=>offer.storeProductId===product.storeProductId && offer.currency===product.currency && offer.amountMicros===product.amountMicros)]).filter(([,offer])=>offer));
        playReady = playOffers.size>0;render();
        await restorePlay(owner);
      } catch (_) { if(same())announce.textContent='ยังเชื่อม Google Play ไม่ได้ กรุณาเปิดหน้าแพ็กเกจใหม่'; }
    }
    async function restorePlay(owner) {
      if(!playReady || !owner)return;
      const same = () => root.isConnected && (os()?.state?.user?.id || os()?.state?.user?.sub)===owner;
      const restored=await playPlugin().restorePurchases();
      for(const purchase of restored.purchases||[]){
        if(!same())return;
        if(!purchase.orderId||!purchase.purchaseToken)continue;
        const token=window.PanthoriumAuth?.getAccessToken?.() || os()?.config?.accessToken;
        if(!token)return;
        const backend=String(window.PanthoriumAuth?.getBackendUrl?.() || os()?.config?.backendUrl || '').replace(/\/$/,'');
        await fetch(backend+'/api/billing/play/verify',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({orderId:purchase.orderId,purchaseToken:purchase.purchaseToken}),signal:AbortSignal.timeout(30000)});
      }
    }
    function switchTab(next) { category = next; render(); }
    function render() {
      nav.hidden = false;
      nav.replaceChildren();
      tabs.forEach(([key, title]) => {
        const tab = button(title, () => switchTab(key), 'pb-tab');
        tab.setAttribute('aria-pressed', String(key === category));
        nav.appendChild(tab);
      });
      main.replaceChildren();
      if (category === 'organizations') { renderOrganizations(); return; }
      const intro = node('div', null, 'pb-intro');
      intro.append(node('p', 'PANTHORIUM / PLANS', 'pb-eyebrow'), node('h2', category === 'membership' ? 'เลือกแพ็กเกจที่เหมาะกับคุณ' : tabs.find(tab => tab[0] === category)[1]), node('p', 'Sentinel AI ใช้เครดิตร่วมทั้งเสียงและข้อความ', 'pb-muted'));
      main.appendChild(intro);
      main.appendChild(serviceInfo());
      const balance = node('p', 'เข้าสู่ระบบเพื่อดูเครดิต Sentinel AI คงเหลือ', 'pb-notice'); balance.dataset.aiBalance = ''; main.appendChild(balance);
      const balanceUser = os()?.state?.user;
      const balanceId = balanceUser?.id || balanceUser?.sub;
      const token = window.PanthoriumAuth?.getAccessToken?.() || os()?.config?.accessToken;
      if (balanceId && token && !(balanceUser.roles || []).includes('guest')) {
        balance.textContent = 'กำลังตรวจเครดิต Sentinel AI คงเหลือ…';
        (async () => { try {
          const backend = String(window.PanthoriumAuth?.getBackendUrl?.() || os()?.config?.backendUrl || '').replace(/\/$/, '');
          const response = await fetch(backend+'/api/billing/entitlements', {headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)});
          const value = await response.json(); if (!response.ok || !value.ok) throw new Error('unavailable');
          if (!balance.isConnected || (os()?.state?.user?.id || os()?.state?.user?.sub)!==balanceId) return;
          const available = Math.max(0, Number(value.remaining?.aiCredits || 0));
          const pending = Math.max(0, Number(value.pendingCredits || 0));
          balance.textContent = value.unlimited?.includes('aiCredits') ? 'Sentinel AI: ไม่จำกัดในช่วงโปรโมชัน' : 'โควต้าพร้อมใช้: ข้อความขาเข้าอย่างเดียวสูงสุด '+available.toLocaleString('th-TH')+' โทเคน หรือขาออกและการคิดอย่างเดียวสูงสุด '+Math.floor(available/5).toLocaleString('th-TH')+' โทเคน · ใช้ร่วมจากยอดเดียวกัน'+(pending ? ' · อีก '+pending.toLocaleString('th-TH')+' หน่วยกำลังกันไว้สำหรับงานหรือรอยืนยันยอด' : '');
        } catch (_) { if (balance.isConnected && (os()?.state?.user?.id || os()?.state?.user?.sub)===balanceId) balance.textContent = 'ยังโหลดโควต้าคงเหลือไม่ได้ กรุณาเปิดหน้านี้ใหม่'; } })();
      }
      if (nativeAndroid()) {
        main.append(node('p', playReady ? 'ชำระผ่าน Google Play · ใช้สิทธิ์ร่วมกับบัญชีเดิมทุกอุปกรณ์' : 'การซื้อภายในแอปยังไม่เปิดให้บริการ หรือแอปรุ่นนี้ยังไม่รองรับ', 'pb-notice'));
        if(playReady)main.append(button('ตรวจและกู้คืนรายการซื้อ Google Play',async()=>{try{await restorePlay(os()?.state?.user?.id || os()?.state?.user?.sub);render();announce.textContent='ตรวจรายการแล้ว สิทธิ์ที่ยืนยันจะแสดงในบัญชีเดิม';}catch(_){announce.textContent='ยังตรวจรายการไม่ได้ กรุณาลองอีกครั้ง';}},'pb-back'));
      }
      const grid = node('div', null, 'pb-grid');
      catalog.products.filter(item => item.category === category).sort((a,b) => a.price-b.price).forEach(product => {
        const card = node('article', null, 'pb-card' + (product.id === 'work' ? ' pb-featured' : ''));
        card.append(node('p', product.kind === 'subscription' ? 'รายเดือน' : product.kind === 'free' ? 'เริ่มใช้งาน' : 'ซื้อครั้งเดียว', 'pb-eyebrow'), node('h3', product.name), node('p', price(product.price), 'pb-price'), node('p', product.kind==='subscription' ? 'รอบ 1 เดือน · ต่ออายุด้วยการชำระใหม่' : product.term, 'pb-muted'));
        const list = node('ul');
        catalog.displayDetails(product).forEach(detail => list.appendChild(node('li', detail)));
        card.appendChild(list);
        const brief = window.PanthoriumBrief;
        if (brief && Object.hasOwn(brief.plans, product.id)) {
          const example = node('details', null, 'pb-example');
          example.append(node('summary', 'ดูตัวอย่างงานของ ' + product.name));
          const examples = {
            free: 'ลูกค้าขอเพิ่มคลิปแนวตั้ง 3 ชิ้น เทียบกับบรีฟวิดีโอแนวนอนเดิม ตรวจหลักฐานแล้วเตรียมคำตอบได้',
            life: 'ก่อนส่งเวร รวมข้อตกลง กำหนดส่ง ผู้รับผิดชอบ และข้อที่ยังรอคำตอบไว้ในข้อความเดียว',
            work: 'เสนอทางเลือกเดิม หรือเพิ่ม 3 คลิป ราคาตัวอย่างคลิปละ 600 บาท รวมงานเพิ่ม 1,800 บาท',
            'work-pro': 'ดูว่าแฟ้มไหนรอลูกค้าตอบและยอดที่ตกลงแล้วเท่าไร กดกลับไปดูข้อเสนอและบรีฟต้นทางได้'
          };
          if (product.id === 'free') {
            const preview = node('div', null), show = button('ลองเทียบตัวอย่าง', () => {
              preview.replaceChildren(node('p', 'ข้อตกลงตัวอย่าง'), node('pre', brief.sample.baseline));
              const list = node('ol', null);
              for (const row of brief.suggest(brief.sample.baseline, brief.sample.request)) {
                list.append(node('li', row.text + ' · ' + brief.categories[row.category]));
              }
              preview.append(node('p', 'ผลเบื้องต้นสำหรับเจ้าของงานตรวจ'), list); show.disabled = true;
            }, 'pb-back');
            preview.setAttribute('aria-live', 'polite'); example.append(show, preview);
          }
          example.append(node('p', examples[product.id]), button('เปิดในผู้ช่วยงาน', () => window.PanthoriumWorkAssistant?.open?.({ brief: product.id }), 'pb-back'));
          card.append(node('p', brief.plans[product.id].title), example);
        }
        if (product.kind === 'free') card.appendChild(node('p', 'ไม่ต้องชำระเงิน · สิทธิ์จริงขึ้นกับบัญชี', 'pb-muted'));
        else {
          const select = button(product.purchasePaused ? pausedLabel : 'ดูรายละเอียดและยอดชำระ', () => checkout(product), 'pb-primary');
          select.disabled = product.purchasePaused || (nativeAndroid() && (!playReady || !playOffers.has(product.id)));
          select.dataset.productId = product.id;
          card.appendChild(select);
        }
        grid.appendChild(card);
      });
      main.appendChild(grid);
      const conditions = node('section', null, 'pb-conditions');
      conditions.append(node('h3', 'เงื่อนไขการใช้งาน'), node('p', 'เสียงและข้อความใช้เครดิต AI จากยอดเดียวกัน เมื่อหมดให้ซื้อเพิ่มหรือรอรอบใหม่ งานอัตโนมัติและการลองใหม่ที่เกิดการประมวลผลใช้โควต้าร่วมด้วย โควต้าสมาชิกไม่ทบยอด'), node('p', 'โควต้า AI เสริมไม่ต่ออายุและไม่เติมอัตโนมัติ ใช้แพ็กที่หมดอายุก่อน บัญชี Free ต้องยืนยันบัญชีก่อนซื้อ และยังดาวน์โหลดไม่ได้ สิทธิ์เดิมที่ยังไม่หมดอายุแปลงยอดคงเหลือเป็นเครดิตโดยคงวันหมดอายุ'), node('p', 'พื้นที่และดาวน์โหลดเสริมสำหรับ Life ขึ้นไป การยกเลิกพื้นที่มีผลเมื่อสิ้นรอบ หากเกินโควต้าจะหยุดอัปโหลดและแจ้งให้ลดไฟล์ภายใน 30 วันก่อนดำเนินการตามนโยบายที่ยอมรับไว้'), node('p', catalog.refundSummary), node('p', 'ราคาสุทธิสำหรับผู้ขายบุคคลธรรมดาที่ยังไม่จด VAT', 'pb-muted'));
      main.appendChild(conditions);
      announce.textContent = 'เลือกแพ็กเกจเพื่อดูยอดและโหมดชำระก่อนยืนยัน';
    }
    function renderOrganizations() {
      const profiles = window.PanthoriumOrganizationCatalog?.profiles || [];
      const intro = node('div', null, 'pb-intro');
      intro.append(node('p', 'PANTHORIUM / ORGANIZATIONS', 'pb-eyebrow'), node('h2', 'พื้นที่องค์กรและทีม'), node('p', nativeAndroid() ? 'เลือกโปรไฟล์เพื่อทดลองพื้นที่องค์กร สอบถามข้อมูลการใช้งานองค์กรได้ที่ account@panthorium.net' : 'เลือกโปรไฟล์การทำงาน แล้วติดต่อเพื่อกำหนดขอบเขตและเงื่อนไขสัญญา', 'pb-muted'));
      main.appendChild(intro);
      const grid = node('div', null, 'pb-grid'); grid.dataset.organizationProfiles = '';
      for (const profile of profiles) {
        const card = node('article', null, 'pb-card'); card.dataset.organizationProfile = profile.id;
        card.append(node('p', profile.label, 'pb-eyebrow'), node('h3', profile.name), node('p', profile.description));
        const list = node('ul'); profile.features.forEach(text => list.append(node('li', text))); card.append(list);
        card.append(button('เปิดพื้นที่องค์กร', () => window.PanthoriumOrganizations?.open?.({ profile: profile.id }), 'pb-back'));
        if (nativeAndroid()) card.append(node('p', 'สอบถามข้อมูลการใช้งานองค์กร: account@panthorium.net', 'pb-muted'));
        else { const contact = node('a', 'สอบถามสัญญาองค์กร', 'pb-back'); contact.href = window.PanthoriumOrganizationCatalog.contactUrl(profile.id); contact.style.cssText = 'display:block;margin-top:10px;text-align:center;color:inherit;text-decoration:none'; card.append(contact); }
        grid.append(card);
      }
      if (!profiles.length) main.append(node('p', 'ข้อมูลโปรไฟล์องค์กรยังโหลดไม่สำเร็จ กรุณาเปิดหน้าต่างใหม่', 'pb-notice'));
      main.appendChild(grid);
      const note = node('section', null, 'pb-conditions');
      note.append(node('h3', 'สิ่งที่ควรทราบ'), node('p', 'โปรไฟล์องค์กรแยกจากแพ็กสมาชิกส่วนตัว ยังไม่มีราคาหรือรายการชำระจากหน้านี้ การสร้างพื้นที่ไม่ได้เปิดสิทธิ์สัญญาหรือโควต้าการใช้งานเพิ่มเติม'), node('p', 'ทั้งห้าโปรไฟล์ใช้ชุดความสามารถทดลองเดียวกันภายใต้ขีดจำกัดปัจจุบัน ต่างกันที่การจัดวางการใช้งานและนโยบาย Security ไม่ใช่การเปิดระบบขนาดใหญ่พร้อมใช้งาน'), node('p', 'SSO, SCIM และการส่งต่อ SIEM ยังไม่เชื่อมต่อ โปรไฟล์ Security ไม่ใช่ใบรับรองมาตรฐานหรือการรับรองให้ใช้ข้อมูลลับ'), node('p', nativeAndroid() ? 'สอบถามข้อมูลการใช้งานองค์กร: account@panthorium.net' : 'ติดต่อ account@panthorium.net เพื่อหารือขอบเขตบริการ การเปิดลิงก์อีเมลยังไม่ส่งข้อความ', 'pb-muted'));
      main.append(note); announce.textContent = nativeAndroid() ? 'โปรไฟล์องค์กร • รุ่นทดลอง • สอบถามข้อมูลการใช้งานองค์กร' : 'โปรไฟล์องค์กร • กำหนดเงื่อนไขตามสัญญา • ไม่มีการเรียกเก็บเงินจากหน้านี้';
    }
    function checkout(product) {
      if (product.purchasePaused || (nativeAndroid() && (!playReady || !playOffers.has(product.id)))) return;
      nav.hidden = true;
      main.replaceChildren();
      main.appendChild(button('← กลับไปเลือกแพ็กเกจ', render, 'pb-back'));
      const summary = node('section', null, 'pb-summary');
      summary.append(node('p', 'CHECKOUT / สรุปรายการ', 'pb-eyebrow'), node('h2', product.name), node('p', product.kind==='subscription' ? 'รอบ 1 เดือน · ต่ออายุด้วยการชำระใหม่' : product.term, 'pb-muted'));
      const list = node('ul');
      catalog.displayDetails(product).forEach(detail => list.appendChild(node('li', detail)));
      summary.appendChild(list);
      summary.appendChild(serviceInfo());
      const total = node('div', null, 'pb-total');
      total.append(node('strong', 'ยอดชำระ'), node('strong', price(product.price)));
      summary.appendChild(total);
      summary.append(node('p', 'ราคาสุทธิ ไม่บวก VAT ขายเพิ่มในสถานะผู้ขายปัจจุบัน', 'pb-muted'));
      const user = os()?.state?.user;
      const registered = !!user && !(user.roles || []).includes('guest');
      summary.append(node('p', registered ? 'รายการซื้อจะผูกกับบัญชีที่คุณเข้าสู่ระบบ' : 'ต้องเข้าสู่ระบบและยืนยันบัญชีก่อนซื้อแพ็กเกจ', 'pb-notice'));
      if (product.paidMembershipRequired) summary.append(node('p', 'ต้องมีสมาชิก Life ขึ้นไป ระบบจะตรวจสอบสิทธิ์ก่อนรับชำระ'));
      if (product.kind === 'subscription') summary.append(node('p', 'รอบใช้งาน 1 เดือนนับจากชำระ ต่ออายุด้วยการชำระใหม่ ไม่มีหักเงินอัตโนมัติ ไม่มีการคิดยอดเฉลี่ยกลางรอบ'));
      else summary.append(node('p', 'อายุ 30 วันนับจากชำระ · ไม่มีต่ออายุหรือเติมอัตโนมัติ'));
      const policy = button('ดู Privacy/Policy และเงื่อนไขบริการ', () => window.PanthoriumPrivacyPolicy?.open?.('terms-of-use'), 'pb-back');
      summary.appendChild(policy);
      const refund = node('section', null, 'pb-notice'); refund.dataset.refundPolicy = '';
      refund.append(node('strong', 'เงื่อนไขการซื้อและการไม่รับคืนเงิน'), node('p', catalog.refundSummary)); summary.appendChild(refund);
      const pay = button('กำลังตรวจช่องทางชำระเงิน', startPayment, 'pb-primary');
      let busy = false;
      let mode='test';let provider=nativeAndroid()?'google_play':'omise';let pollTimer=null;let qrObjectUrl=null;
      const providerName = () => provider === 'google_play' ? 'Google Play' : provider === 'stripe' ? 'Stripe' : 'Omise';
      const prefix = () => provider === 'google_play' ? '/play' : provider === 'stripe' ? '/stripe' : '';
      const consentText=document.createTextNode('');
      const userId = user?.id || user?.sub;
      const sameAccount = () => root.isConnected && (os()?.state?.user?.id || os()?.state?.user?.sub) === userId && summary.isConnected;
      const result = node('div'); result.dataset.paymentResult = '1';
      const acknowledgement = node('label'); acknowledgement.hidden = true;
      const consent = document.createElement('input'); consent.type = 'checkbox';
      acknowledgement.append(consent, consentText);
      summary.append(acknowledgement, result);
      const backend = String(window.PanthoriumAuth?.getBackendUrl?.() || os()?.config?.backendUrl || '').replace(/\/$/, '');
      async function api(path, body) {
        const token = window.PanthoriumAuth?.getAccessToken?.() || os()?.config?.accessToken;
        const response = await fetch(backend + '/api/billing' + path, {method: body ? 'POST' : 'GET', headers: { ...(token ? {Authorization: 'Bearer ' + token} : {}), ...(body ? {'Content-Type': 'application/json'} : {}) }, ...(body ? {body:JSON.stringify(body)} : {}), signal:AbortSignal.timeout(30000)});
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error(data.error || 'billing_unavailable');
        return data;
      }
      const cacheKey = () => 'panthorium-'+provider+'-'+mode+'-order:' + userId + ':' + product.id;
      function requestKey() {
        let key; try { key = sessionStorage.getItem(cacheKey()); } catch (_) {}
        if (!key) { key = crypto.randomUUID(); try { sessionStorage.setItem(cacheKey(), key); } catch (_) {} }
        return key;
      }
      function display(order) {
        if (!sameAccount()) return;
        result.replaceChildren();
        clearTimeout(pollTimer);if(qrObjectUrl){URL.revokeObjectURL(qrObjectUrl);qrObjectUrl=null;}
        result.append(node('p', (mode==='live' ? 'ชำระเงินจริง' : 'โหมด Test')+' · คำสั่งซื้อ ' + order.id));
        const names = {creating:'กำลังสร้างรายการ',verification_required:'รอตรวจสอบรายการ ห้ามสร้างรายการซ้ำ',pending:'รอยืนยันจาก '+providerName(),paid:mode==='live' ? 'ชำระสำเร็จ · เปิดสิทธิ์แพ็กเกจแล้ว' : 'ชำระสำเร็จในโหมดทดสอบ',failed:'รายการไม่สำเร็จ',expired:'รายการหมดอายุ',refunded:'คืนเงิน / ยกเลิกรายการ',disputed:'พักสิทธิ์ระหว่างตรวจสอบข้อโต้แย้งการชำระเงิน',paid_conflict:'ได้รับเงินแล้ว แต่มีสมาชิกที่ยังใช้งานอยู่ กรุณาติดต่อ account@panthorium.net พร้อมเลขคำสั่งซื้อ'};
        result.append(node('p', names[order.status] || 'รอตรวจสอบ'));
        if (provider === 'stripe' && order.status === 'pending' && order.checkoutUrl) {
          let url;
          try { const parsed = new URL(order.checkoutUrl); if (parsed.origin === 'https://checkout.stripe.com' && !parsed.username && !parsed.password && !parsed.port && /^\/[cg]\/pay\//.test(parsed.pathname)) url = parsed.href; } catch (_) {}
          if (url) {
            if (window.panthoriumDesktop?.isElectron) {
              const launch = button('เปิดหน้าชำระเงิน Stripe', async () => {
                if (!sameAccount()) return;
                if (!window.panthoriumDesktop.openPaymentCheckout) { announce.textContent='กรุณาอัปเดต Panthorium Browser เพื่อเปิดหน้าชำระเงิน'; return; }
                try { const opened = await window.panthoriumDesktop.openPaymentCheckout(url); if (!opened?.ok && sameAccount()) announce.textContent='เปิดหน้าชำระเงินไม่ได้ กรุณาลองอีกครั้ง'; } catch (_) { if (sameAccount()) announce.textContent='เปิดหน้าชำระเงินไม่ได้ กรุณาลองอีกครั้ง'; }
              }, 'pb-primary'); result.append(launch);
            } else {
              const launch = node('a','เปิดหน้าชำระเงิน Stripe','pb-checkout-link'); launch.href=url; launch.target='_blank'; launch.rel='noopener noreferrer';
              launch.addEventListener('click', event => { if (!sameAccount()) event.preventDefault(); }); result.append(launch);
            }
            result.append(node('p','ชำระเสร็จแล้วกลับมายังหน้านี้ ระบบจะตรวจสถานะและเปิดสิทธิ์ให้อัตโนมัติ'));
          } else result.append(node('p','ยังเปิดหน้าชำระเงินไม่ได้ กรุณาตรวจสถานะอีกครั้ง'));
          const cancel = button('ยกเลิกรายการที่ยังไม่ชำระ', async () => {
            if (!sameAccount()) return; cancel.disabled=true;
            try { display((await api(prefix()+'/orders/'+encodeURIComponent(order.id)+'/cancel',{})).order); } catch (_) { if(sameAccount())announce.textContent='ยังยกเลิกไม่ได้ กรุณาตรวจสถานะก่อน'; } finally {cancel.disabled=false;}
          },'pb-back'); result.append(cancel);
        }
        if (order.qrUrl && order.status === 'pending') {
          const qr = document.createElement('img'); qr.alt = 'QR PromptPay'; qr.style.cssText = 'display:block;width:240px;max-width:100%;margin:16px auto;background:white'; result.append(qr);
          const qrNote=node('p','กำลังโหลด QR…');result.append(qrNote);
          (async()=>{try{
            const token=window.PanthoriumAuth?.getAccessToken?.() || os()?.config?.accessToken;
            const response=await fetch(backend+'/api/billing/orders/'+encodeURIComponent(order.id)+'/qr',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(30000)});
            if(!response.ok)throw new Error('qr_unavailable');const blob=await response.blob();
            if(!sameAccount() || !qr.isConnected)return;qrObjectUrl=URL.createObjectURL(blob);qr.src=qrObjectUrl;qrNote.textContent='';
          }catch(_){if(sameAccount() && qr.isConnected){qr.remove();qrNote.textContent='โหลด QR ไม่สำเร็จ กดตรวจสถานะเพื่อลองโหลดอีกครั้ง';}}})();
          result.append(node('p',mode==='live' ? 'สแกน QR ด้วยแอปธนาคาร ยอด '+price(product.price)+' ระบบจะยืนยันการชำระและเปิดสิทธิ์ให้โดยอัตโนมัติ' : 'ไม่ต้องสแกนด้วยแอปธนาคาร ใน Omise Test Dashboard เปิดรายการนี้ → Actions → Successful หรือ Failed แล้วกดตรวจสถานะ'));

        }
        if (order.chargeId) result.append(node('p', 'Omise: ' + order.chargeId, 'pb-muted'));
        const refresh = button('ตรวจสถานะจาก '+providerName(), async () => {
          refresh.disabled = true;
          try { display((await api(prefix()+'/orders/' + encodeURIComponent(order.id))).order); }
          catch (_) { if (sameAccount()) announce.textContent = 'ตรวจสถานะไม่ได้ กรุณาลองอีกครั้ง'; }
          finally { refresh.disabled = false; }
        }, 'pb-back'); result.append(refresh);
        pay.disabled = true;
        if (['paid','failed','expired','refunded'].includes(order.status)) {
          result.append(button(mode==='live' ? 'เลือกรายการอื่น' : 'เริ่มรายการทดสอบใหม่', () => {try {sessionStorage.removeItem(cacheKey());} catch (_) {} result.replaceChildren(); consent.checked = false; if(mode==='live')render();else pay.disabled = false;}, 'pb-back'));
        }
        if(['pending','creating','verification_required'].includes(order.status))pollTimer=setTimeout(async()=>{if(!sameAccount())return;try{display((await api(prefix()+'/orders/'+encodeURIComponent(order.id))).order);}catch(_){if(sameAccount())announce.textContent='ตรวจสถานะอัตโนมัติไม่ได้ กดตรวจสถานะอีกครั้ง';}},10000);
        if(mode==='live' && order.status==='paid')(async()=>{try{const e=await api('/entitlements');if(sameAccount() && result.isConnected)result.append(node('p','แพ็กเกจ '+e.plan+' · ใช้ได้ถึง '+new Date(e.expiresAt || e.grants[e.grants.length-1]?.expiresAt).toLocaleString('th-TH')));}catch(_){if(sameAccount())announce.textContent='ชำระสำเร็จแล้ว แต่โหลดรายละเอียดสิทธิ์ไม่ได้ กรุณาตรวจสถานะอีกครั้ง';}})();
      }
      async function startPayment() {
        if (busy || !sameAccount()) return;
        if (!consent.checked) {announce.textContent = mode==='live' ? 'กรุณายอมรับยอดและเงื่อนไขก่อนชำระ' : 'กรุณายืนยันว่าเป็นรายการทดสอบก่อน';return;}
        busy = true; pay.disabled = true; announce.textContent = 'กำลังสร้างรายการกับ '+providerName()+'…';
        try {
          const data = await api(prefix()+(provider==='google_play'?'/prepare':'/checkout'), {productId:product.id,requestKey:requestKey(),testAcknowledged:mode==='test',liveAcknowledged:mode==='live',policyVersion:window.PanthoriumPrivacyNotice?.version});
          if(!sameAccount())return;
          display(data.order);
          if(provider==='google_play' && data.order.status==='creating') {
            const purchased=await playPlugin().purchase({...playOffers.get(product.id),orderId:data.order.id,accountId:data.order.accountId});
            if(!sameAccount())return;
            if(purchased.cancelled)display((await api('/play/orders/'+encodeURIComponent(data.order.id)+'/cancel',{})).order);
            else for(const purchase of purchased.purchases||[])if(purchase.orderId===data.order.id)display((await api('/play/verify',{orderId:data.order.id,purchaseToken:purchase.purchaseToken})).order);
          }
          if(sameAccount()) announce.textContent = mode==='live' ? 'รายการเงินจริง · กรุณาตรวจยอดและสถานะก่อนเริ่มรายการใหม่' : 'รายการนี้อยู่ในโหมด Test ไม่มีการเพิ่มสิทธิ์ใช้งานจริง';
        }
        catch (error) {
          if (!sameAccount()) return;
          if (error.message === 'product_sales_paused') {
            pay.textContent = pausedLabel;
            announce.textContent = product.name + ' ' + pausedLabel;
            return;
          }
          announce.textContent = ({paid_membership_required:'ต้องมีสมาชิก Life ขึ้นไปก่อนซื้อรายการนี้',membership_already_active:'มีสมาชิกที่ยังใช้งานได้อยู่ ต่ออายุได้เมื่อสิ้นรอบ',pending_membership_exists:'มีรายการสมาชิกที่รอชำระอยู่ กรุณาตรวจรายการเดิม'})[error.message] || 'ยังสร้างรายการไม่ได้ ลองรายการเดิมอีกครั้ง ระบบใช้รหัสเดิมเพื่อป้องกันรายการซ้ำ';
          pay.disabled = false;
        }
        finally {busy = false;}
      }
      (async () => {try { const status = await api(nativeAndroid()?'/play/status':'/status');if(!sameAccount())return;provider=nativeAndroid()?'google_play':status.provider==='stripe'?'stripe':'omise';
        if(provider!=='omise' && status.policyVersion!==window.PanthoriumPrivacyNotice?.version){pay.textContent='กรุณาโหลดหน้าใหม่เพื่ออ่านเงื่อนไขล่าสุด';return;}
        if(status.checkoutEnabled && ['test','live'].includes(status.mode) && registered) {mode=status.mode;acknowledgement.hidden = false;
          consentText.textContent=mode==='live' ? ' ฉันยอมรับยอด '+price(product.price)+' วิธีคิดโควต้าตามรายการและเงื่อนไขการไม่รับคืนเงินและข้อยกเว้นที่แสดง อายุ '+(product.kind==='subscription' ? '1 เดือน':'30 วัน')+' นับจากจ่าย ไม่ทบยอด ไม่มีการหักเงินต่ออายุอัตโนมัติ' : ' ฉันเข้าใจว่านี่คือรายการทดสอบ ไม่ตัดเงินจริง ไม่ต่ออายุอัตโนมัติ และไม่เพิ่มสิทธิ์ใช้งานจริง';
          pay.textContent=mode==='live' ? 'ชำระ '+price(product.price)+' ผ่าน '+(provider==='omise'?'PromptPay':providerName()) : 'สร้างรายการ '+providerName()+' — โหมด Test';pay.disabled = false;announce.textContent=mode==='live' ? 'พร้อมรับชำระเงินจริงผ่าน '+providerName() : 'เชื่อม '+providerName()+' Test พร้อมแล้ว · ไม่ตัดเงินจริงและไม่เพิ่มสิทธิ์จริง';
          if(provider!=='omise') {
            pay.disabled=true;
            try { const data=await api(prefix()+'/orders'); if(!sameAccount())return; const pending=data.orders.find(order=>order.productId===product.id && ['pending','creating','verification_required'].includes(order.status)); if(pending){if(pending.requestKey)try{sessionStorage.setItem(cacheKey(),pending.requestKey);}catch(_){}display(pending);if(provider==='google_play'&&pending.status==='creating')pay.disabled=false;}else {try{sessionStorage.removeItem(cacheKey());}catch(_){}pay.disabled=false;} }
            catch (_) { if(sameAccount())announce.textContent='ตรวจรายการเดิมไม่ได้ กรุณาเปิดหน้าชำระเงินใหม่'; }
          }
        }
        else {pay.textContent = registered ? 'ระบบชำระเงินยังไม่พร้อม' : 'เข้าสู่ระบบก่อนชำระเงิน';}
      } catch (_) {if(sameAccount())pay.textContent = 'ระบบชำระเงินยังไม่พร้อม';} })();
      pay.disabled = true;
      summary.appendChild(pay);
      summary.append(node('p', 'สิทธิ์เปิดเมื่อเซิร์ฟเวอร์ยืนยันการชำระแล้ว และใช้ได้ในบัญชีเดียวกันทั้งเว็บและแอป', 'pb-muted'));
      main.appendChild(summary);
      announce.textContent = 'นี่คือหน้าสรุปก่อนชำระ ยังไม่มีคำสั่งซื้อและยังไม่มีการตัดเงิน';
      main.scrollTop = 0;
      main.focus();
    }
    root.addEventListener('panthorium:promotion-ended', render);
    root.addEventListener('panthorium:billing-reset', () => {playReady=false;playOffers=new Map();render();loadPlay();});
    render();
    loadPlay();
    return true;
  }
  function markup() {
    return `<section data-billing-root>
      <style>
      [data-billing-root]{height:100%;display:flex;flex-direction:column;background:#0d1622;color:#eef4ff;font:14px/1.65 system-ui,sans-serif;min-width:0}
      [data-billing-root] *{box-sizing:border-box}[data-billing-root] button{font:inherit;color:inherit;cursor:pointer;min-height:44px;border-radius:10px;touch-action:manipulation}
      [data-billing-root] button:focus-visible{outline:3px solid #a4efff;outline-offset:3px}[data-billing-root] button:disabled{opacity:.6;cursor:not-allowed}
      [data-billing-root] h2{font-size:clamp(23px,3vw,34px);line-height:1.3;margin:8px 0 12px}[data-billing-root] h3{font-size:21px;margin:8px 0}
      [data-billing-root] p{margin:8px 0}[data-billing-root] ul{padding-left:20px}[data-billing-root] li{margin:8px 0}
      [data-billing-root] [data-tabs]{display:flex;gap:8px;padding:14px 20px;border-bottom:1px solid #26364a;flex-wrap:wrap;flex-shrink:0}
      [data-billing-root] .pb-tab,[data-billing-root] .pb-back{padding:9px 16px;background:transparent;border:1px solid #38506b}
      [data-billing-root] .pb-tab[aria-pressed=true]{background:#193947;border-color:#58d5d0;color:#8ff4e7}
      [data-billing-root] [data-content]{flex:1;min-height:0;overflow:auto;padding:clamp(16px,3vw,32px);overscroll-behavior:contain}
      [data-billing-root] .pb-intro{margin-bottom:24px}[data-billing-root] .pb-eyebrow{font-size:11px;letter-spacing:.14em;color:#82e3db}
      [data-billing-root] .pb-muted{color:#adbed3;font-size:13px}[data-billing-root] .pb-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:16px}
      [data-billing-root] .pb-card{padding:22px 18px;border:1px solid #30445d;border-radius:18px;background:linear-gradient(150deg,#18273b,#111e2e);display:flex;flex-direction:column}
      [data-billing-root] .pb-featured{border-color:#65dacf;box-shadow:0 0 0 1px #65dacf}[data-billing-root] .pb-price{font-size:30px;font-weight:700;letter-spacing:-.04em}
      [data-billing-root] .pb-card ul{flex:1;font-size:13px}[data-billing-root] .pb-primary{width:100%;padding:12px;background:#83e8da;color:#082c2b;border:0;font-weight:700}
      [data-billing-root] .pb-checkout-link{display:block;text-align:center;margin:16px 0;padding:12px;background:#83e8da;color:#082c2b;border-radius:10px;font-weight:700;text-decoration:none}
      [data-billing-root] .pb-conditions{margin-top:24px;padding:20px;border:1px solid #30445d;border-radius:14px;color:#c7d4e5;font-size:13px}
      [data-billing-root] .pb-notice{background:#1e3445;border-left:3px solid #8ddad7;padding:12px 14px;border-radius:6px}
      [data-billing-root] .pb-summary{max-width:620px;margin:22px auto;padding:clamp(18px,4vw,32px);border:1px solid #35536c;border-radius:18px;background:#142336}
      [data-billing-root] .pb-summary .pb-primary{margin-top:18px}[data-billing-root] .pb-total{display:flex;gap:20px;justify-content:space-between;padding:18px 0;margin-top:18px;border-top:1px solid #38506b;font-size:21px}
      [data-billing-root] [data-status]{padding:12px 20px;background:#142332;color:#b9d9ec;font-size:12px;border-top:1px solid #30445d;flex-shrink:0}
      @media(max-width:480px){[data-billing-root] [data-tabs]{padding:10px;gap:6px}[data-billing-root] .pb-tab{flex:1 1 40%;padding:7px}[data-billing-root] .pb-grid{grid-template-columns:1fr}[data-billing-root] [data-status]{padding:10px 14px}}
      </style>
      <nav data-tabs aria-label="ประเภทแพ็กเกจ"></nav>
      <main data-content tabindex="-1"></main>
      <div data-status role="status" aria-live="polite"></div>
    </section>`;
  }
  // Refresh open plan cards and the balance at the cutoff without interrupting checkout.
  const promotion = catalog.promotionAt();
  if (promotion) {
    const refreshAtEnd = () => {
      const delay = Date.parse(promotion.endsAt) - Date.now();
      if (delay > 0) {
        window.setTimeout(refreshAtEnd, Math.min(delay, 2147483647));
        return;
      }
      const root = document.querySelector('[data-billing-root]');
      if (root?.querySelector('[data-tabs]:not([hidden])')) root.dispatchEvent(new Event('panthorium:promotion-ended'));
    };
    refreshAtEnd();
  }
  window.PanthoriumBilling = Object.freeze({ open });
  window.addEventListener('panthorium:auth-changed', () => {
    document.querySelector('[data-billing-root]')?.dispatchEvent(new Event('panthorium:billing-reset'));
  });
})();
