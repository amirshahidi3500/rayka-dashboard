// ============================================================================
//  app-share.js — v2.5 (فقط سمت کلاینت)
//   «اشتراک‌گذاری اپ و داشبورد»: کشوی چندمرحله‌ای با انیمیشن برای هر مرحله
//     ۱) میزبان / مهمان   ۲) آنلاین / آفلاین   ۳) (آفلاین) نزدیک بویه / دور   ۴) (دور) اتصال به گوشی دریافت‌کننده / خودش دریافت‌کننده
//     پایان: QR مخصوص همان مسیر + دکمهٔ کپی. اپ هرگز شماره‌ای را خودکار اضافه نمی‌کند؛ فقط پیام راهنما می‌دهد.
//   __raykaJoin(params): ورودی لینک‌های عمیق rayka://join و https://sayra-buoy.amirsh00.ir (از Kotlin صدا زده می‌شود)
// ============================================================================
(function () {
    'use strict';
    var N = window.RaykaNative || null;
    var RC = window.RAYKA_CFG || {};
    var SITE = String(RC.SITE_URL || 'https://sayra-buoy.amirsh00.ir').replace(/\/+$/, '');
    var LOCAL = window.SAYRA_LOCAL || { ssid: 'SAYRA-Buoy', pass: '', ip: '192.168.4.1' };
    function $(id) { return document.getElementById(id); }
    function lang() { try { return currentLang(); } catch (e) { return 'fa'; } }
    function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function toast(m, k) { try { sxToast(m, k || 'ok'); } catch (e) {} }
    function copy(t) { try { if (navigator.clipboard) { navigator.clipboard.writeText(t); return; } } catch (e) {} var a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (e) {} a.remove(); }
    function user() { try { return currentUser || {}; } catch (e) { return {}; } }

    var TX = {
        fa: {
            title: 'اشتراک‌گذاری اپ و داشبورد', s1: 'برای چه کسی؟', s2: 'اینترنت دارد؟', s3: 'کجاست؟', s4: 'پیامک بویه را چگونه می‌گیرد؟',
            host: 'میزبان', hostS: 'مدیریت کامل بویه', guest: 'مهمان', guestS: 'فقط مشاهده',
            online: 'آنلاین', onlineS: 'از راه اینترنت و سرور', offline: 'آفلاین', offlineS: 'بدون اینترنت',
            near: 'نزدیک بویه', nearS: 'وصل به وای‌فای خود بویه', far: 'دور از بویه', farS: 'پیامک',
            fphone: 'اتصال به گوشی دریافت‌کننده', fphoneS: 'وای‌فای/هات‌اسپات گوشی‌ای که پیامک را می‌گیرد', fself: 'خودش دریافت‌کننده است', fselfS: 'سیم‌کارت خودش در لیست بویه',
            back: 'بازگشت', close: 'بستن', copy: 'کپی', copied: 'کپی شد', next: 'ادامه',
            qrHint: 'این QR را با دوربین گوشی اسکن کنید.',
            onlineN: 'آیفون: در PWA باز می‌شود. اندروید: اگر اپ نصب باشد همان اپ، وگرنه سایت.',
            nearN: 'اول QR وای‌فای بویه را اسکن کنید و وصل شوید، بعد QR دوم (اپ) را. دسترسی نزدیک بویه فقط با اپ اندروید ممکن است؛ آیفون نمی‌تواند مستقیم به بویه وصل شود.',
            wifiQ: 'وای‌فای بویه', appQ: 'اپ / داشبورد',
            hostPhoneN: 'اول شخص باید به وای‌فای یا هات‌اسپات «گوشی دریافت‌کننده» وصل شود، بعد این QR را اسکن کند.',
            hostOff: 'اشتراک میزبان روی این گوشی روشن نیست. اگر می‌خواهید او به گوشی شما وصل شود، اول «اشتراک میزبان» را روشن کنید تا لینک ساخته شود.',
            selfN: 'اپ هرگز شماره‌ای را خودکار اضافه نمی‌کند. شمارهٔ او باید در لیست شماره‌های واسط بویه ثبت شود (توسط میزبانی که کنار بویه است یا میزبان اصلی). متن زیر را برای او بفرستید:',
            guide: 'برای دیدن داده‌های بویه به صورت آفلاین، شمارهٔ موبایل خود را به میزبان بدهید تا در «لیست شماره‌های واسط» بویه ثبت شود (میزبان اصلی یا میزبانی که کنار بویه است). بعد از ثبت، بویه پیامک را برای شما هم می‌فرستد. اگر از میزبان و از بویه دور هستید، فقط همین مسیر ممکن است.',
            farBoth: 'اگر از من و از بویه دور هستید و اینترنت هم ندارید، راهی جز ثبت شمارهٔ شما در لیست واسط نیست؛ همین متن را برای میزبان بفرستید.',
            fnone: 'از همه دور است', fnoneS: 'نه به بویه و نه به گوشی گیرنده دسترسی دارد',
            s5: 'کدام گوشی پیامک بویه را می‌گیرد؟', wthis: 'همین گوشی', wthisS: 'لینک از اشتراک میزبان همین گوشی ساخته می‌شود', wother: 'گوشی دیگر', wotherS: 'گوشی‌ای که الان دست من نیست',
            stepsT: 'مراحل', hmOn: 'روشن کردن اشتراک میزبان', noRef: 'کد معرف شما هنوز ساخته نشده؛ لینک مهمان بدون کد کار نمی‌کند.',
            ios: 'آیفون: فقط لینک آنلاین یا لینک داشبورد گوشی دریافت‌کننده (در Safari/PWA) کار می‌کند؛ وصل شدن مستقیم به بویه یا گرفتن پیامک روی آیفون ممکن نیست.',
            onS1: 'QR را اسکن کنید', onS2: 'اپ/سایت باز می‌شود', onS3: 'وارد شوید یا ثبت‌نام کنید',
            nrS1: 'QR وای‌فای بویه را اسکن و وصل شوید', nrS2: 'QR دوم (اپ) را اسکن کنید', nrS3: 'نام کاربری و رمز داشبورد بویه را وارد کنید (در config.h بویه)',
            hpS1: 'گوشی دریافت‌کننده: «اشتراک میزبان» را روشن کنید', hpS2: 'گوشی مقابل: به وای‌فای/هات‌اسپات آن گوشی وصل شود', hpS3: 'QR را اسکن کند تا داشبورد باز شود',
            hoS1: 'روی گوشی دریافت‌کننده، همین «اشتراک‌گذاری» را باز کنید', hoS2: 'همان مسیر را تا QR نهایی بروید (گوشی دیگر / همین گوشی)', hoS3: 'QR یا لینک را برای او بفرستید',
            hoN: 'لینک گوشی دیگر از اینجا ساخته نمی‌شود، چون آدرس محلی آن گوشی فقط روی خودش معلوم است. اشتراک میزبان باید روی همان گوشی روشن باشد.',
            sfS1: 'شمارهٔ موبایل شخص را بگیرید', sfS2: 'میزبان اصلی یا میزبانِ کنار بویه آن را در «لیست شماره‌های واسط» ثبت کند', sfS3: 'بویه از این به بعد پیامک را برای او هم می‌فرستد',
            sfSim: 'سیم‌کارت باید روی همان گوشی باشد و اپ مجوز پیامک داشته باشد.',
            nnN: 'در این وضعیت راهی برای دیدن داده نیست مگر اینکه شماره‌اش ثبت شود. این پیام را برای میزبان بفرستید تا شمارهٔ او را در لیست واسط ثبت کند (اپ خودش هیچ شماره‌ای اضافه نمی‌کند).',
            joinOnline: 'کد معرف دریافت شد؛ وارد شوید.', joinNear: 'وای‌فای بویه را وصل کنید.', joinSms: 'حالت آفلاین (پیامک) را انتخاب کنید.'
        },
        en: {
            title: 'Share the app and dashboard', s1: 'Who is it for?', s2: 'Does it have internet?', s3: 'Where is it?', s4: 'How does it get the buoy SMS?',
            host: 'Host', hostS: 'Full buoy control', guest: 'Guest', guestS: 'View only',
            online: 'Online', onlineS: 'Internet and server', offline: 'Offline', offlineS: 'No internet',
            near: 'Near the buoy', nearS: 'Join the buoy Wi-Fi', far: 'Far from the buoy', farS: 'SMS',
            fphone: 'Connect to the receiving phone', fphoneS: 'Wi-Fi/hotspot of the phone receiving the SMS', fself: 'Receives the SMS itself', fselfS: 'Own SIM is in the buoy list',
            back: 'Back', close: 'Close', copy: 'Copy', copied: 'Copied', next: 'Next',
            qrHint: 'Scan this QR with the phone camera.',
            onlineN: 'iPhone opens the PWA. Android opens the installed app, otherwise the website.',
            nearN: 'Scan the buoy Wi-Fi QR first, then the app QR. Near-buoy access works only with the Android app; an iPhone cannot connect to the buoy directly.',
            wifiQ: 'Buoy Wi-Fi', appQ: 'App / dashboard',
            hostPhoneN: 'The person must first join the Wi-Fi or hotspot of the "receiving phone", then scan this QR.',
            hostOff: 'Host sharing is off on this phone. To let them connect to your phone, turn "Host sharing" on first so the link is created.',
            selfN: 'The app never adds numbers automatically. Their number must be added to the buoy relay-number list (by a host near the buoy or the main host). Send them this text:',
            guide: 'To see the buoy data offline, give your mobile number to the host so it is added to the buoy relay-number list (main host or a host near the buoy). After that the buoy also sends the SMS to you. If you are far from the host and the buoy, this is the only way.',
            farBoth: 'If you are far from me and from the buoy with no internet, the only way is adding your number to the relay list; send this text to the host.',
            fnone: 'Far from everything', fnoneS: 'No access to the buoy or to a receiving phone',
            s5: 'Which phone receives the buoy SMS?', wthis: 'This phone', wthisS: 'The link is built from this phone host sharing', wother: 'Another phone', wotherS: 'A phone I do not have right now',
            stepsT: 'Steps', hmOn: 'Turn on host sharing', noRef: 'Your referral code is not created yet; the guest link will not work without it.',
            ios: 'iPhone: only the online link or the receiving phone dashboard link (Safari/PWA) works; direct buoy access and receiving SMS are not possible on iPhone.',
            onS1: 'Scan the QR', onS2: 'The app/site opens', onS3: 'Sign in or sign up',
            nrS1: 'Scan the buoy Wi-Fi QR and join', nrS2: 'Scan the second (app) QR', nrS3: 'Enter the buoy dashboard user name and password (in the buoy config.h)',
            hpS1: 'Receiving phone: turn "Host sharing" on', hpS2: 'Other phone: join that phone Wi-Fi/hotspot', hpS3: 'Scan the QR to open the dashboard',
            hoS1: 'On the receiving phone, open this same "Share" wizard', hoS2: 'Follow it to the final QR (other phone / this phone)', hoS3: 'Send the QR or link to the person',
            hoN: 'The other phone link cannot be built here, because its local address is only known on that phone. Host sharing must be on there.',
            sfS1: 'Get the person mobile number', sfS2: 'The main host or a host near the buoy adds it to the relay-number list', sfS3: 'From then on the buoy sends the SMS to them too',
            sfSim: 'The SIM must be in that phone and the app needs SMS permission.',
            nnN: 'In this situation there is no way to see data unless their number is registered. Send this message to the host so they add the number to the relay list (the app never adds numbers itself).',
            joinOnline: 'Referral code received; sign in.', joinNear: 'Join the buoy Wi-Fi.', joinSms: 'Choose offline mode (SMS).'
        },
        ar: {
            title: 'مشاركة التطبيق ولوحة التحكم', s1: 'لمن؟', s2: 'هل لديه إنترنت؟', s3: 'أين هو؟', s4: 'كيف يستلم رسائل العوامة؟',
            host: 'مضيف', hostS: 'تحكم كامل', guest: 'ضيف', guestS: 'عرض فقط',
            online: 'متصل', onlineS: 'عبر الإنترنت والخادم', offline: 'دون اتصال', offlineS: 'بلا إنترنت',
            near: 'قرب العوامة', nearS: 'واي فاي العوامة', far: 'بعيداً عن العوامة', farS: 'رسائل SMS',
            fphone: 'الاتصال بهاتف الاستقبال', fphoneS: 'واي فاي/نقطة اتصال هاتف الاستقبال', fself: 'يستقبل الرسائل بنفسه', fselfS: 'شريحته ضمن قائمة العوامة',
            back: 'رجوع', close: 'إغلاق', copy: 'نسخ', copied: 'تم النسخ', next: 'التالي',
            qrHint: 'امسح هذا الرمز بكاميرا الهاتف.',
            onlineN: 'الآيفون يفتح PWA. أندرويد يفتح التطبيق المثبّت وإلا الموقع.',
            nearN: 'امسح رمز واي فاي العوامة أولاً ثم رمز التطبيق. الوصول القريب يعمل مع تطبيق أندرويد فقط.',
            wifiQ: 'واي فاي العوامة', appQ: 'التطبيق / اللوحة',
            hostPhoneN: 'على الشخص أن يتصل أولاً بواي فاي أو نقطة اتصال «هاتف الاستقبال» ثم يمسح هذا الرمز.',
            hostOff: '«مشاركة المضيف» غير مفعّلة على هذا الهاتف. فعّلها أولاً لإنشاء الرابط.',
            selfN: 'التطبيق لا يضيف أي رقم تلقائياً. يجب إضافة رقمه إلى قائمة أرقام العوامة (بواسطة مضيف قرب العوامة أو المضيف الرئيسي). أرسل له هذا النص:',
            guide: 'لعرض بيانات العوامة دون اتصال، أعطِ رقم هاتفك للمضيف ليُضاف إلى قائمة أرقام العوامة. بعدها ترسل العوامة الرسائل إليك أيضاً.',
            farBoth: 'إن كنت بعيداً عني وعن العوامة ولا إنترنت لديك فالحل الوحيد إضافة رقمك إلى القائمة؛ أرسل هذا النص للمضيف.',
            fnone: 'بعيد عن الجميع', fnoneS: 'لا وصول إلى العوامة ولا إلى هاتف الاستقبال',
            s5: 'أي هاتف يستقبل رسائل العوامة؟', wthis: 'هذا الهاتف', wthisS: 'يُبنى الرابط من مشاركة المضيف في هذا الهاتف', wother: 'هاتف آخر', wotherS: 'هاتف ليس معي الآن',
            stepsT: 'الخطوات', hmOn: 'تفعيل مشاركة المضيف', noRef: 'لم يُنشأ رمز الدعوة بعد؛ لن يعمل رابط الضيف بدونه.',
            ios: 'آيفون: يعمل فقط الرابط الإلكتروني أو رابط لوحة هاتف الاستقبال؛ لا يمكن الاتصال المباشر بالعوامة ولا استقبال الرسائل.',
            onS1: 'امسح الرمز', onS2: 'يُفتح التطبيق/الموقع', onS3: 'سجّل الدخول أو أنشئ حساباً',
            nrS1: 'امسح رمز واي فاي العوامة واتصل', nrS2: 'امسح الرمز الثاني (التطبيق)', nrS3: 'أدخل اسم المستخدم وكلمة مرور لوحة العوامة (في config.h)',
            hpS1: 'هاتف الاستقبال: فعّل «مشاركة المضيف»', hpS2: 'الهاتف الآخر: يتصل بواي فاي/نقطة اتصال ذلك الهاتف', hpS3: 'يمسح الرمز لفتح اللوحة',
            hoS1: 'على هاتف الاستقبال افتح معالج «المشاركة» نفسه', hoS2: 'أكمله حتى الرمز النهائي', hoS3: 'أرسل الرمز أو الرابط للشخص',
            hoN: 'لا يمكن بناء رابط الهاتف الآخر هنا لأن عنوانه المحلي معروف على ذلك الهاتف فقط.',
            sfS1: 'احصل على رقم جوال الشخص', sfS2: 'يضيفه المضيف الرئيسي أو مضيف قرب العوامة إلى قائمة الأرقام', sfS3: 'ترسل العوامة الرسائل إليه أيضاً',
            sfSim: 'يجب أن تكون الشريحة في ذلك الهاتف وأن يملك التطبيق إذن الرسائل.',
            nnN: 'لا توجد طريقة لرؤية البيانات إلا بتسجيل رقمه. أرسل هذه الرسالة للمضيف (التطبيق لا يضيف أرقاماً بنفسه).',
            joinOnline: 'تم استلام رمز الدعوة؛ سجّل الدخول.', joinNear: 'اتصل بواي فاي العوامة.', joinSms: 'اختر وضع عدم الاتصال (SMS).'
        }
    };
    function tx(k) { var t = TX[lang()] || TX.fa; return t[k] !== undefined ? t[k] : TX.fa[k]; }

    var css = document.createElement('style');
    css.textContent = [
        '#sxsh{position:fixed;inset:0;z-index:10040;display:none}#sxsh.show{display:block}',
        '#sxsh .bk{position:absolute;inset:0;background:rgba(2,6,23,.62);opacity:0;transition:opacity .3s}#sxsh.open .bk{opacity:1}',
        '#sxsh .pn{position:absolute;left:0;right:0;bottom:0;max-height:92vh;overflow:auto;padding:10px 14px calc(env(safe-area-inset-bottom,0px) + 16px);border-radius:26px 26px 0 0;background:linear-gradient(180deg,rgba(30,41,59,.97),rgba(15,23,42,.99));border:1px solid rgba(148,163,184,.25);border-bottom:0;box-shadow:0 -18px 50px rgba(0,0,0,.55);transform:translateY(105%);transition:transform .42s cubic-bezier(.2,1.1,.3,1);color:#e2e8f0;max-width:560px;margin:0 auto}',
        '#sxsh.open .pn{transform:none}html[data-bs-theme=light] #sxsh .pn{background:linear-gradient(180deg,#fff,#eef3f9);color:#1e293b;border-color:#b4c2d6}',
        '#sxsh .gr{width:44px;height:5px;border-radius:5px;background:rgba(148,163,184,.5);margin:2px auto 10px}',
        '#sxsh h5{font-weight:800;font-size:1.02rem;margin:0 0 2px}#sxsh .sub{font-size:.76rem;opacity:.75;margin-bottom:10px}',
        '#sxsh .dots{display:flex;gap:5px;justify-content:center;margin-bottom:8px}#sxsh .dots i{width:20px;height:4px;border-radius:4px;background:rgba(148,163,184,.3);transition:background .35s,width .35s}#sxsh .dots i.on{background:#38bdf8;width:30px}',
        '#sxsh .vw{animation:sxshIn .45s cubic-bezier(.22,1,.36,1)}@keyframes sxshIn{from{opacity:0;transform:translateX(-22px)}to{opacity:1;transform:none}}',
        '#sxsh .gd{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
        '#sxsh .cd{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 8px 12px;border-radius:20px;border:1px solid rgba(148,163,184,.28);cursor:pointer;color:inherit;text-align:center;background:linear-gradient(160deg,rgba(56,189,248,.12),rgba(15,23,42,.35));box-shadow:0 8px 22px rgba(2,6,23,.35);transition:transform .25s cubic-bezier(.22,1,.36,1)}',
        '#sxsh .cd:active{transform:scale(.96)}#sxsh .cd b{font-size:.9rem}#sxsh .cd small{font-size:.66rem;opacity:.72;line-height:1.5}',
        '#sxsh .an{position:relative;width:100%;height:76px;display:flex;align-items:center;justify-content:space-around;font-size:1.5rem;direction:ltr;overflow:hidden;border-radius:14px;background:rgba(2,6,23,.35)}',
        '#sxsh .an i{animation:sxshBob 3s ease-in-out infinite}#sxsh .an i:nth-child(2){animation-delay:.5s}#sxsh .an i:nth-child(3){animation-delay:1s}',
        '#sxsh .an .c1{color:#38bdf8}#sxsh .an .c2{color:#34d399}#sxsh .an .c3{color:#fbbf24}#sxsh .an .c4{color:#a78bfa}',
        '#sxsh .an .fl{animation:sxshFly 2.2s ease-in-out infinite;font-size:1.1rem}',
        '@keyframes sxshBob{50%{transform:translateY(-5px)}}@keyframes sxshFly{0%,100%{opacity:.2;transform:translateX(-8px)}50%{opacity:1;transform:translateX(8px)}}',
        '#sxsh .qrs{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin:6px 0}#sxsh .qb{text-align:center;font-size:.72rem}',
        '#sxsh .qb .q{width:176px;height:176px;background:#fff;border-radius:14px;padding:8px;margin:0 auto 4px;animation:sxshPop .55s cubic-bezier(.22,1,.36,1)}#sxsh .qb .q svg{width:100%;height:100%;display:block}',
        '@keyframes sxshPop{from{opacity:0;transform:scale(.7) rotate(-4deg)}to{opacity:1;transform:none}}',
        '#sxsh .st{margin-top:10px;font-size:.76rem;line-height:1.75;border-radius:14px;padding:9px 12px;background:rgba(14,165,233,.1);border:1px solid rgba(14,165,233,.35)}#sxsh .st.warn{background:rgba(245,158,11,.1);border-color:rgba(245,158,11,.5)}',
        '#sxsh .lk{direction:ltr;word-break:break-all;font-size:.7rem;background:rgba(148,163,184,.15);border-radius:10px;padding:6px 8px;margin-top:6px;user-select:all}',
        '#sxsh .rw{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}',
        '#sxsh .bt{border:0;border-radius:999px;padding:7px 16px;font-weight:700;font-size:.78rem;cursor:pointer;color:#fff;background:linear-gradient(180deg,#38bdf8,#0284c7)}#sxsh .bt.gh{background:rgba(148,163,184,.18);color:inherit;border:1px solid rgba(148,163,184,.4)}',
        '#sxsh .ft{display:flex;justify-content:space-between;margin-top:14px}',
        '@media (prefers-reduced-motion:reduce){#sxsh *{animation:none!important}}'
    ].join('');
    document.head.appendChild(css);

    var hist = [], root = null, S = { step: 1, role: '', net: '', where: '', far: '', who: '' };
    function ensure() {
        if (root) return root;
        root = document.createElement('div'); root.id = 'sxsh';
        root.innerHTML = '<div class="bk"></div><div class="pn" role="dialog"></div>';
        document.body.appendChild(root);
        root.querySelector('.bk').addEventListener('click', close);
        root.querySelector('.pn').addEventListener('click', onClick);
        return root;
    }
    function close() { if (!root) return; root.classList.remove('open'); setTimeout(function () { root.classList.remove('show'); }, 420); }
    function open() {
        S = { step: 1, role: '', net: '', where: '', far: '', who: '' }; hist = [];
        ensure(); render(); root.classList.add('show'); requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.add('open'); }); });
    }
    function card(a, icons, t, s) { return '<button type="button" class="cd" data-a="' + a + '"><div class="an">' + icons + '</div><b>' + esc(t) + '</b><small>' + esc(s) + '</small></button>'; }
    function ico(c, i, extra) { return '<i class="fa-solid ' + i + ' ' + c + (extra ? ' ' + extra : '') + '"></i>'; }
    function totalSteps() { return S.net === 'online' ? 2 : (S.where === 'far' ? (S.far === 'phone' ? 5 : 4) : 3); }

    function hostUrl() {
        var el = $(S.role === 'host' ? 'hm-host-url' : 'hm-guest-url');
        return el && el.value ? el.value : '';
    }
    function onlineLink() {
        var u = user(), q = [];
        if (S.role === 'guest') { if (u.mobile) q.push('hm=' + encodeURIComponent(u.mobile)); if (u.referralCode) q.push('ref=' + encodeURIComponent(u.referralCode)); }
        q.push('role=' + S.role);
        return SITE + '/?' + q.join('&');
    }
    function deepLink(m) {
        var u = user(), q = ['m=' + m, 'role=' + S.role];
        if (S.role === 'guest' && u.referralCode) q.push('ref=' + encodeURIComponent(u.referralCode));
        return 'rayka://join?' + q.join('&');
    }
    function qr(t) { try { return window.sayraQR ? window.sayraQR(t, 176) : ''; } catch (e) { return ''; } }
    function qbox(t, label, link) { return '<div class="qb"><div class="q">' + qr(t) + '</div>' + (label ? '<b>' + esc(label) + '</b>' : '') + (link ? '<div class="lk">' + esc(link) + '</div><div class="rw" style="justify-content:center"><button type="button" class="bt gh" data-a="copy" data-t="' + esc(link) + '"><i class="fa-regular fa-copy me-1"></i>' + esc(tx('copy')) + '</button></div>' : '') + '</div>'; }

    function render() {
        var pn = ensure().querySelector('.pn'), n = totalSteps(), h = '<div class="gr"></div><h5>' + esc(tx('title')) + '</h5>';
        h += '<div class="dots">'; for (var i = 1; i <= n; i++) h += '<i class="' + (i <= S.step ? 'on' : '') + '"></i>'; h += '</div><div class="vw" id="sxsh-v">';
        if (S.step === 1) {
            h += '<div class="sub">' + esc(tx('s1')) + '</div><div class="gd">' +
                card('role:host', ico('c3', 'fa-user-shield') + ico('c1', 'fa-life-ring'), tx('host'), tx('hostS')) +
                card('role:guest', ico('c2', 'fa-user') + ico('c1', 'fa-eye'), tx('guest'), tx('guestS')) + '</div>';
        } else if (S.step === 2) {
            h += '<div class="sub">' + esc(tx('s2')) + '</div><div class="gd">' +
                card('net:online', ico('c1', 'fa-mobile-screen-button') + ico('c1', 'fa-wifi fl') + ico('c2', 'fa-cloud'), tx('online'), tx('onlineS')) +
                card('net:offline', ico('c3', 'fa-mobile-screen-button') + ico('c4', 'fa-plane-up') + ico('c3', 'fa-ban'), tx('offline'), tx('offlineS')) + '</div>';
        } else if (S.step === 3 && S.net === 'offline') {
            h += '<div class="sub">' + esc(tx('s3')) + '</div><div class="gd">' +
                card('where:near', ico('c3', 'fa-life-ring') + ico('c1', 'fa-wifi fl') + ico('c1', 'fa-mobile-screen-button'), tx('near'), tx('nearS')) +
                card('where:far', ico('c4', 'fa-tower-cell') + ico('c3', 'fa-envelope fl') + ico('c2', 'fa-mobile-screen-button'), tx('far'), tx('farS')) + '</div>';
        } else if (S.step === 4 && S.net === 'offline' && S.where === 'far') {
            h += '<div class="sub">' + esc(tx('s4')) + '</div><div class="gd">' +
                card('far:phone', ico('c1', 'fa-mobile-screen-button') + ico('c1', 'fa-wifi fl') + ico('c2', 'fa-mobile-screen-button'), tx('fphone'), tx('fphoneS')) +
                card('far:self', ico('c4', 'fa-tower-cell') + ico('c3', 'fa-envelope fl') + ico('c2', 'fa-sim-card'), tx('fself'), tx('fselfS')) +
                card('far:none', ico('c4', 'fa-tower-cell') + ico('c3', 'fa-link-slash fl') + ico('c2', 'fa-mobile-screen-button'), tx('fnone'), tx('fnoneS')) + '</div>';
        } else if (S.step === 5 && S.far === 'phone' && !S.who) {
            h += '<div class="sub">' + esc(tx('s5')) + '</div><div class="gd">' +
                card('who:this', ico('c2', 'fa-mobile-screen-button') + ico('c1', 'fa-wifi fl') + ico('c1', 'fa-user'), tx('wthis'), tx('wthisS')) +
                card('who:other', ico('c3', 'fa-mobile-screen-button') + ico('c4', 'fa-question fl') + ico('c1', 'fa-user'), tx('wother'), tx('wotherS')) + '</div>';
        } else h += final();
        h += '</div><div class="ft">' + (S.step > 1 ? '<button type="button" class="bt gh" data-a="back">' + esc(tx('back')) + '</button>' : '<span></span>') + '<button type="button" class="bt gh" data-a="close">' + esc(tx('close')) + '</button></div>';
        pn.innerHTML = h;
    }
    function steps(l) { var h = '<div class="st"><b>' + esc(tx('stepsT')) + '</b><ol style="margin:4px 0 0;padding-inline-start:18px">'; l.forEach(function (k) { h += '<li>' + esc(tx(k)) + '</li>'; }); return h + '</ol></div>'; }
    function scene(a) { return '<div class="an" style="height:84px;margin-bottom:6px">' + a + '</div>'; }
    function isIos() { return /iPhone|iPad|iPod/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
    function final() {
        var h = '', warnIos = isIos() ? '<div class="st warn">' + esc(tx('ios')) + '</div>' : '';
        if (S.net === 'online') {
            var l = onlineLink(), nr = S.role === 'guest' && !user().referralCode ? '<div class="st warn">' + esc(tx('noRef')) + '</div>' : '';
            return scene(ico('c1', 'fa-mobile-screen-button') + ico('c1', 'fa-wifi fl') + ico('c2', 'fa-cloud') + ico('c3', 'fa-life-ring')) + '<div class="sub">' + esc(tx('qrHint')) + '</div>' +
                '<div class="qrs">' + qbox(l, '', l) + '</div>' + nr + steps(['onS1', 'onS2', 'onS3']) + '<div class="st">' + esc(tx('onlineN')) + '</div>';
        }
        if (S.where === 'near') {
            var w = 'WIFI:T:WPA;S:' + LOCAL.ssid + ';P:' + (LOCAL.pass || '') + ';;', a = deepLink('near');
            return scene(ico('c3', 'fa-life-ring') + ico('c1', 'fa-wifi fl') + ico('c1', 'fa-mobile-screen-button')) + '<div class="sub">' + esc(tx('qrHint')) + '</div>' +
                '<div class="qrs">' + qbox(w, tx('wifiQ'), LOCAL.ssid + (LOCAL.pass ? ' / ' + LOCAL.pass : '')) + qbox(a, tx('appQ'), a) + '</div>' + steps(['nrS1', 'nrS2', 'nrS3']) + '<div class="st warn">' + esc(tx('nearN')) + '</div>' + warnIos;
        }
        if (S.far === 'phone' && S.who === 'other') {
            return scene(ico('c3', 'fa-mobile-screen-button') + ico('c4', 'fa-share-nodes fl') + ico('c2', 'fa-mobile-screen-button')) + steps(['hoS1', 'hoS2', 'hoS3']) + '<div class="st warn">' + esc(tx('hoN')) + '</div>' + warnIos;
        }
        if (S.far === 'phone') {
            var u = hostUrl(), sc = scene(ico('c2', 'fa-mobile-screen-button') + ico('c1', 'fa-wifi fl') + ico('c1', 'fa-mobile-screen-button'));
            if (!u) return sc + '<div class="st warn">' + esc(tx('hostOff')) + '<div class="rw"><button type="button" class="bt" data-a="hmon"><i class="fa-solid fa-power-off me-1"></i>' + esc(tx('hmOn')) + '</button></div></div>' + steps(['hpS1', 'hpS2', 'hpS3']);
            return sc + '<div class="sub">' + esc(tx('qrHint')) + '</div><div class="qrs">' + qbox(u, '', u) + '</div>' + steps(['hpS1', 'hpS2', 'hpS3']) + '<div class="st">' + esc(tx('hostPhoneN')) + '</div>' + warnIos;
        }
        var g = tx('guide');
        if (S.far === 'none') {
            return scene(ico('c4', 'fa-tower-cell') + ico('c3', 'fa-link-slash fl') + ico('c2', 'fa-mobile-screen-button')) + '<div class="st warn">' + esc(tx('nnN')) + '<div class="lk" style="direction:inherit">' + esc(g) + '</div>' +
                '<div class="rw"><button type="button" class="bt gh" data-a="copy" data-t="' + esc(g) + '"><i class="fa-regular fa-copy me-1"></i>' + esc(tx('copy')) + '</button></div></div>' + steps(['sfS1', 'sfS2', 'sfS3']);
        }
        var d = deepLink('sms');
        return scene(ico('c4', 'fa-tower-cell') + ico('c3', 'fa-envelope fl') + ico('c2', 'fa-sim-card')) + '<div class="sub">' + esc(tx('qrHint')) + '</div><div class="qrs">' + qbox(d, tx('appQ'), d) + '</div>' +
            steps(['sfS1', 'sfS2', 'sfS3']) + '<div class="st warn">' + esc(tx('selfN')) + '<div class="lk" style="direction:inherit">' + esc(g) + '</div>' +
            '<div class="rw"><button type="button" class="bt gh" data-a="copy" data-t="' + esc(g) + '"><i class="fa-regular fa-copy me-1"></i>' + esc(tx('copy')) + '</button></div></div>' +
            '<div class="st">' + esc(tx('sfSim')) + '</div>' + warnIos;
    }
    function onClick(ev) {
        var b = ev.target.closest('[data-a]'); if (!b) return;
        var a = b.getAttribute('data-a'), p = a.split(':');
        try { window.triggerHaptic && window.triggerHaptic(15); } catch (e) {}
        if (/^(role|net|where|far|who):/.test(a)) hist.push(JSON.stringify(S));
        if (a === 'close') close();
        else if (a === 'copy') { copy(b.getAttribute('data-t') || ''); toast(tx('copied'), 'ok'); }
        else if (a === 'back') { if (hist.length) { S = JSON.parse(hist.pop()); render(); } }
        else if (p[0] === 'role') { S.role = p[1]; S.step = 2; render(); }
        else if (p[0] === 'net') { S.net = p[1]; S.step = 3; render(); }   // آنلاین: همین مرحله خروجی است
        else if (p[0] === 'where') { S.where = p[1]; S.step = p[1] === 'far' ? 4 : 5; render(); }
        else if (p[0] === 'far') { S.far = p[1]; S.who = ''; S.step = 5; render(); }
        else if (p[0] === 'who') { S.who = p[1]; S.step = 6; render(); }
        else if (a === 'hmon') { var sw = $('host-mode-switch'); try { if (sw && !sw.checked) sw.click(); } catch (e) {} setTimeout(function () { if (root && root.classList.contains('open')) render(); }, 1800); }
    }
    window.__raykaShare = { open: open, close: close };

    // ------------------------------------------------------------------ ورود از لینک (QR)
    window.__raykaJoin = function (o) {
        o = o || {};
        try { if (o.ref) localStorage.setItem('sx_join_ref', String(o.ref)); } catch (e) {}
        var m = o.m || 'online';
        if (m === 'near' && window.__raykaOpenModeSheet) { toast(tx('joinNear'), 'ok'); window.__raykaOpenModeSheet({ source: 'join', pick: 'near' }); }
        else if (m === 'sms' && window.__raykaOpenModeSheet) { toast(tx('joinSms'), 'ok'); window.__raykaOpenModeSheet({ source: 'join', pick: 'far' }); }
        else if (o.ref) toast(tx('joinOnline'), 'ok');
    };
    if (window.__raykaPendingJoin) { try { window.__raykaJoin(window.__raykaPendingJoin); } catch (e) {} }
})();
