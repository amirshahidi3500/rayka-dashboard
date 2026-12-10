(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  window.$ = $;

  var S = window.SayraSync || {};
  var lang = 'fa', theme = 'dark', sound = true, vibe = true, lite = false;
  var role = 'host', connMode = 'online', smsReceiver = 'self'; // 'online' | 'sms' | 'esp'; 'self' | 'proxy'
  var currentUser = null, pendingSignup = null, pendingReset = null, guestSessionId = null, guestPingTimer = null, gsTimer = null;
  var curSection = 'recent-data', activeBuoyId = null, pendingBuoyId = null, detailBuoyId = null;
  var leakActive = false, bsUnlocked = false, guestsUnlocked = false, smsSecretsUnlocked = false, smsHistoryUnlocked = false;
  var sysTabIdx = 0, smsTabIdx = 0, calOpen = false, calPick = 'start', calOffset = 0;
  var calFrom = new Date(Date.now() - 2 * 864e5), calTo = new Date();
  var detailMode = 'live', detailOpen = new Set(), detailCharts = {}, detailSelIdx = null, detailRowsCache = [];
  var liveMap = null, liveTile = null, liveMarkers = {}, detMap = null, detLayers = [];
  var au = null, sir = null, oct = null, oceanWantOn = true;
  var qrStream = null, qrRaf = 0, qrBusy = false;
  var seriesCache = { key: '', rows: [] };
  var lastClkSec = -1, lastNxTxt = '', lastNowTxt = '';
  var onlinePollTimer = null, localPollTimer = null, alertPollTimer = null, pairPollTimer = null, alertRows = [];
  var localServerUrl = (function () { try { return localStorage.getItem('rayka_local_server_url') || 'http://192.168.43.1:8080'; } catch (e) { return 'http://192.168.43.1:8080'; } })();
  var relayKeyValue = (S.getRelayKeyCached ? S.getRelayKeyCached() : '') || '';

  /* ---------------- Full Multilingual Dictionary (fa / en / ar) ---------------- */
  var I18N = {
    fa: {
      pageTitle: 'SAYRA | سامانه پایش و کنترل شناور و بویه دریایی',
      appTitle: 'سامانه سایرا',
      authSubtitle: 'برای ورود، نقش خودتان را انتخاب کنید',
      langShort: 'زبان',
      themeLightBtn: 'حالت روشن', themeDarkBtn: 'حالت تاریک',
      soundOnBtn: 'صدا روشن', soundOffBtn: 'صدا خاموش',
      roleHostLabel: 'میزبان', roleGuestLabel: 'مهمان',
      roleHostSub: 'مدیریت و فرمان کامل', roleGuestSub: 'مشاهده ناوگان و داده',
      hostModeLogin: 'ورود', hostModeSignup: 'ثبت‌نام میزبان جدید',
      phHostEmail: 'ایمیل میزبان', phPassword: 'رمز عبور',
      phEmail: 'ایمیل', phResetCode: 'کد بازیابی', phNewPass: 'رمز عبور جدید',
      phUsername: 'نام کاربری', phPassMin: 'رمز عبور (حداقل ۶ کاراکتر)', phMobile: '09xxxxxxxxx', phActivationCode: 'کد فعال‌سازی',
      phYourUser: 'نام کاربری شما', phHostMobile: 'شماره موبایل میزبان (09...)', phHostRef: 'کد معرف میزبان',
      btnHostLogin: 'ورود به عنوان میزبان', linkForgot: 'فراموشی رمز عبور',
      forgotHint: 'ایمیل حساب خود را وارد کنید تا کد بازیابی ارسال شود.', btnSendResetCode: 'ارسال کد بازیابی',
      resetHint: 'کد بازیابی به ایمیل شما ارسال شد.', btnResetPassword: 'تغییر رمز عبور',
      btnResendCode: 'ارسال مجدد کد', btnBackEditEmail: 'ویرایش ایمیل', btnBackToLogin: 'بازگشت به ورود',
      btnSendCode: 'ارسال کد فعال‌سازی', activationHint: 'کد فعال‌سازی به ایمیل شما ارسال شد.', btnActivate: 'فعال‌سازی و ورود',
      guestDesc: 'اطلاعات میزبان اصلی را برای ورود مهمان وارد کنید.',
      btnScanQr: 'اسکن QR میزبان با دوربین', btnGuestLogin: 'ورود به عنوان مهمان',
      scanTitle: 'اسکن QR میزبان', scanSearching: 'دوربین را روی QR میزبان بگیرید...', scanNoCam: 'دسترسی به دوربین ممکن نشد؛ تصویر QR را از گالری انتخاب کنید.', scanBadQr: 'این تصویر مربوط به کد QR سایرا نیست.', scanOk: 'کد QR میزبان با موفقیت خوانده شد', scanPickImg: 'انتخاب تصویر QR از گالری', closeBtn: 'بستن',
      menuTitle: 'منوی ناوبری',
      navRecent: '۱. داشبورد و تله‌متری', navFleetParent: '۲. بویه‌های من (ناوگان)',
      navFleet: 'تعداد بویه‌ها (افزودن / ویرایش / حذف)', navDetail: 'اطلاعات جامع هر بویه',
      navSettingsParent: '۳. تنظیمات', navSys: 'تنظیمات سیستم', navBuoySet: 'تنظیمات بویه‌ها',
      navRelay: 'ارسال و شورت‌کات SMS آیفون', navSupport: '۴. پشتیبانی',
      drawerConnMode: 'حالت اتصال', oceanTitle: 'صدای موج آب (روشن / خاموش)', fabRead: 'خواندن',
      buoyPrefix: 'بویه', online: 'آنلاین', offline: 'آفلاین',
      connOnlineChip: 'اتصال: آنلاین', connEspChip: 'اتصال: آفلاین · نزدیک بویه', connSmsChip: 'اتصال: آفلاین · پیامک آیفون',
      subEsp: ' · بویه', subSms: ' · SMS',
      leakBanner: 'هشدار! نشتی آب تشخیص داده شد. خاموشی اضطراری بویه توصیه می‌شود.', openAlert: 'باز کردن هشدار',
      mapTitle: 'نقشه زنده', mapHint: 'روی هر بویه روی نقشه کلیک کنید تا اطلاعاتش لود شود', quickSwitch: 'سوییچ سریع:', coordsLbl: 'موقعیت دقیق GPS',
      batTitle: 'وضعیت باتری', stConnected: 'متصل', stDisconnected: 'قطع',
      missionTitle: 'وضعیت ماموریت', of14Days: 'از ۱۴ روز', misRunning: 'در حال انجام', misStopped: 'متوقف', misDone: 'پایان یافته',
      misStartShort: 'شروع ماموریت', misEndShort: 'پایان ماموریت', misLeftHrsShort: 'تا پایان (ساعت)', nextSendShort: 'ارسال بعدی', hourUnit: 'ساعت',
      gsmTitle: 'وضعیت GSM', rssiLbl: 'قدرت سیگنال', gpsTitle: 'وضعیت GPS', satsLbl: 'ماهواره‌های متصل', spdLbl: 'سرعت بویه',
      tempInTitle: 'دما و رطوبت داخل', tempInLbl: 'دمای داخل:', rhInLbl: 'رطوبت داخل:', last24h: '۲۴ ساعت اخیر',
      tempOutTitle: 'دما و رطوبت بیرون', tempOutLbl: 'دمای بیرون:', rhOutLbl: 'رطوبت بیرون:',
      fanTitle: 'فن', fanAuto: 'خودکار', fanManual: 'دستی', fanAutoSpd: 'انتخاب خودکار سرعت توسط بویه',
      fanAutoNote: 'خودکار: فن فقط از شروع ارسال پیامک تله‌متری تا پایانش کار می‌کند. اگر «انتخاب خودکار» روشن باشد، سرعت از دمای داخلی بویه تعیین می‌شود: تا ۳۵°C حدود ۴۰٪ و از ۶۰°C به بعد ۱۰۰٪.',
      fanLow: 'کم', fanMed: 'متوسط', fanHigh: 'زیاد', fanManNote: 'در حالت دستی فن دائم روشن می‌ماند تا خاموشش کنید.',
      fanOff: 'خاموش', fanOnLbl: 'روشن · {pct}٪', fanTelemOnly: 'فقط هنگام ارسال تله‌متری', fanBtnOn: 'روشن کردن فن', fanBtnOff: 'خاموش کردن فن', helpBtn: 'ⓘ راهنما',
      controlTitle: 'کنترل بویه', hostOnlyTag: 'فقط میزبان', waitAck: 'منتظر تأیید…',
      ctlPower: 'روشن / خاموش بویه', ctlPowerSub: 'قطع و وصل برق اصلی',
      ctlRs485: 'سوکت RS485', ctlRs485Sub: 'سنسورها و ماژول‌های جانبی',
      ctlDisp: 'نمایشگر بویه', ctlDispSub: 'صفحه‌ی نمایش روی بدنه',
      ctlWifi: 'بخش آفلاین / وای‌فای', ctlWifiSub: 'داشبورد محلی بدون اینترنت',
      ctlTelem: 'ارسال آنی تلمتری', ctlTelemSub: 'همین الان یک تلمتری ذخیره و پیامک شود',
      sendBtn: 'ارسال', sendingBtn: 'در حال ارسال…',
      fleetHeading: 'بویه‌های کاربر', btnAddBuoy: '+ افزودن بویه', fleetSub: 'مجموعه بویه‌های فعال شما در این حساب کاربری. جهت مشاهده یا فعال‌سازی هر بویه، آن را انتخاب کنید.', btnSaveFleet: 'ذخیره انتخاب بویه',
      fleetGuestLock: 'افزودن/حذف بویه فقط برای میزبان ممکن است.',
      fleetOffLock: 'در حالت آفلاین فقط با بویه‌های ثبت‌شده کار می‌کنید؛ افزودن یا حذف بویه فقط در حالت آنلاین ممکن است.',
      stHasData: 'دارای داده', stPendingBuoy: 'در انتظار پیامک جفت‌سازی', stPendingHost: 'در انتظار تأیید ایمیل',
      voltageLbl: 'ولتاژ:', menuPairPass: 'رمز بویه (ارسال مجدد پیامک)', menuVerify: 'تأیید ایمیل بویه', menuEdit: 'ویرایش اطلاعات بویه', menuDelete: 'حذف بویه',
      dSelectBuoy: 'انتخاب بویه', dCalendar: 'بازه تاریخ', dTimeFrom: 'از ساعت', dTimeTo: 'تا ساعت',
      detMisTitle: 'وضعیت ماموریت (۱۴ روزه)', pwTitle: 'توان مصرفی باتری', pwCapPrompt: 'ظرفیت باتری بویه (mAh) را یک‌بار وارد کنید', pwSave: 'ذخیرهٔ پارامترها',
      xlAllTitle: 'خروجی اکسل جامع همهٔ نمودارها', xlAllScope: 'مطابق بازهٔ تاریخ و ساعت انتخاب‌شده در بالا ({from} تا {to})', xlDownloadAll: 'دانلود اکسل جامع (.xlsx)', xlDownload: 'دانلود اکسل این نمودار',
      dLocTitle: 'موقعیت جغرافیایی بویه', dClearSel: 'پاک کردن انتخاب', dLocNote: 'مسیر نقاط ثبت‌شده و محدودهٔ لنگر روی نقشه نمایش داده می‌شود.',
      dSelSampleAt: 'نمونه انتخابی · {dt}', dLastSample: 'آخرین نمونه ثبت‌شده', dDaysLeft: '{n} روز تا پایان',
      pwEnough: 'تا روز آخر کافی است', pwNotEnough: 'تا روز آخر نمی‌رسد',
      dSoon: 'به‌زودی', dSoonNote: 'این سنسور در نسخهٔ بعدی فعال می‌شود.',
      sysHeading: 'تنظیمات سیستم و تم', sysTab0: 'ظاهر و سیستم', sysTab1: 'اتصال و اشتراک', sysTab2: 'ورود و خروج مهمان‌ها',
      themeHeading: 'تم ظاهری داشبورد', btnDark: 'حالت تاریک (Dark)', btnLight: 'حالت روشن (Light)',
      perfHeading: 'بهینه‌سازی مصرف', perfNormal: 'مصرف عادی (بهینه‌سازی‌شده)', perfLite: 'مصرف بهینه (سبک)', perfNote: 'مصرف بهینه همهٔ انیمیشن‌ها و سایه‌ها را خاموش می‌کند تا حداکثر صرفه‌جویی انجام شود.',
      langHeading: 'زبان داشبورد (Language)', fxTitle: 'صدا و ویبره', fxSound: 'صدای کلیدها و اعلان‌ها', fxVibe: 'ویبره لمسی', saveBtn: 'ذخیره',
      connHeading: 'حالت اتصال داده (آنلاین / آفلاین)', offlineShort: 'آفلاین', onlineServer: 'آنلاین (سرور)', connDesc: 'آنلاین: اطلاعات از سرور. آفلاین: نزدیک بویه (وای‌فای مستقیم) یا دور از بویه (پیامک آیفون).',
      shareBtn: 'اشتراک‌گذاری اپ و داشبورد', refHeading: 'کد معرف شما برای دعوت مهمان', copyBtn: 'کپی',
      llHeading: 'لینک سرور محلی (آفلاین)', llNote: 'وای‌فای بویه را با پیامک زیر روشن کنید، به آن وصل شوید و در اپ «آفلاین ← نزدیک بویه» را بزنید.',
      llWifiJoin: 'اتصال به وای‌فای بویه', wifiSsid: 'نام وای‌فای:', wifiPass: 'رمز:', llSmsToggle: 'روشن کردن وای‌فای بویه با پیامک',
      llSimLbl: 'شماره سیم‌کارت', llCodeLbl: 'کد فعال‌ساز', llMinLbl: 'مدت (دقیقه)', llSendOn: 'ارسال پیامک فعال‌سازی', llSendOff: 'پیامک خاموش‌کردن وای‌فای',
      pushTitle: 'اعلان هشدار (حتی وقتی برنامه بسته است)', pushStat: 'وضعیت: آماده برای فعال‌سازی در PWA آیفون', pushEnable: 'فعال‌سازی اعلان', pushTest: 'ارسال اعلان آزمایشی',
      secTitle: 'امنیت و رمز حفاظتی', secNote: 'برای تغییر رمز ورود به «تنظیمات بویه‌ها» با تأیید ایمیل اقدام کنید.', secChangeBtn: 'تغییر رمز با تأیید ایمیل',
      cloudTitle: 'وضعیت اتصال به سرور ابری', cloudOk: 'متصل به سرور ابری (همگام‌سازی خودکار فعال)',
      guestsLogTitle: 'گزارش ورود و خروج مهمان‌ها', refreshBtn: 'به‌روزرسانی', xlDownloadSimple: 'دانلود اکسل',
      gsName: 'نام مهمان', gsIn: 'ورود', gsOut: 'خروج', gsDur: 'مدت',
      bsHeading: 'تنظیمات بویه‌ها', relockBtn: 'قفل مجدد بخش تنظیمات', ancTitle: 'نصب و راه‌اندازی لنگرها', ancSub: 'ثبت و تنظیم لنگرهای بویه',
      bsSpecsTitle: 'مشخصات بویه', bsBuoy: 'بویه', bsRobotW: 'وزن ربات (کیلوگرم)', bsAnchorLen: 'طول لنگر (متر)', bsAnchorW: 'وزن لنگر (کیلوگرم)',
      pwCapacity: 'ظرفیت باتری (mAh)', editBtn: 'ویرایش', bsCapNote: 'فقط از همین‌جا قابل ویرایش است.',
      msTitle: 'ماموریت', msToggle: 'انجام ماموریت', msStart: 'تاریخ و ساعت شروع', msEnd: 'تاریخ و ساعت پایان',
      intTitle: 'بازه ارسال پیامک دوره‌ای به ساحل', intH: 'ساعت', intM: 'دقیقه', intS: 'ثانیه',
      phonesTitle: 'شماره‌های گیرنده گزارش پیامکی از بویه', phonesNote: 'بویه برای همه شماره‌های ثبت‌شده پیامک می‌فرستد؛ شماره ستاره‌دار «واسط اصلی» است.', addPhoneBtn: '+ افزودن شماره',
      lockTitle: 'بخش قفل‌شده با رمز امنیتی', lockSub: 'هر بار با ورود به این صفحه، برای مشاهده و تغییر تنظیمات رمز امنیتی را وارد کنید (تست: 1234)',
      backBtn: 'بازگشت', ancSoonNote: 'این بخش در به‌روزرسانی بعدی کامل می‌شود.',
      smsHeading: 'پیامک و شورت‌کات آیفون (PWA)', smsTab0: 'شورت‌کات و اتصال پیامک', smsTab1: 'تاریخچهٔ پیامک‌ها',
      smsScTitle: 'ساخت / نصب خودکار شورت‌کات در آیفون', smsScDesc: 'با یک شورت‌کات، آیفون پیامک همهٔ بویه‌ها (۱ تا ۱۰۰+ بویه با سیم‌کارت‌های مختلف) را هم در حالت آفلاین و هم آنلاین تشخیص می‌دهد و مستقیم وارد داشبورد می‌کند.',
      smsScInstallBtn: '۱) نصب شورت‌کات SAYRA-SMS در اپ Shortcuts', smsWizBtn: 'باز کردن فیلم راهنمای تمام‌صفحه آیفون', smsOpenAutoBtn: '۲) کپی RAYKA: و باز کردن اپ Shortcuts آیفون', smsCopyKeyBtn: 'کپی RAYKA: و Shortcuts',
      smsClipBtn: 'ثبت پیامک از کلیپ‌بورد', smsFileBtn: 'خواندن فایل پیامک (inbox.txt)',
      smsIcloudLbl: 'لینک iCloud شورت‌کات آماده (اختیاری)', smsScNameLbl: 'نام شورت‌کات در آیفون',
      smsOnceTitle: 'راه‌اندازی یک‌باره برای ۱ تا ۱۰۰+ بویه (آنلاین و آفلاین)', smsCopySrvBtn: 'کپی آدرس سرور',
      smsOutTitle: 'پیامک‌های ارسالی به بویه', smsInTitle: 'پیامک‌های دریافتی از بویه', smsClearBtn: 'پاک کردن تاریخچه',
      supHeading: 'پشتیبانی', confirmTitle: 'تایید عملیات', ackBtn: 'دیدم؛ توقف هشدار',
      nbTitle: 'افزودن بویه', nbName: 'نام بویه', nbSim: 'شماره موبایل بویه', nbRelay: 'شماره موبایل واسط', nbRelayNew: 'شماره جدید…', nbPass: 'رمز بویه',
      nbPassHint: 'رمزی که شرکت همراه بویه به شما داده است (۴ تا ۱۶ کاراکتر).',
      nbLocHint: 'محل بویه به‌صورت خودکار از اولین موقعیتی که ارسال می‌کند مشخص می‌شود.',
      nbSave: 'ذخیره بویه', nbErrPass: 'رمز بویه معتبر نیست (۴ تا ۱۶ کاراکتر).', nbErrSame: 'شماره بویه و شماره واسط نباید یکی باشند.',
      copied: 'کپی شد', saved: 'ذخیره شد', sysSaved: 'تنظیمات سیستم ذخیره شد', codeResent: 'کد مجدداً ارسال شد',
      liteOn: 'حالت مصرف بهینه فعال شد', liteOff: 'حالت عادی بهینه‌سازی‌شده فعال شد',
      hostOnlyErr: 'این بخش فقط برای میزبان فعال است', scInstalled: 'لینک ساخت شورت‌کات SAYRA-SMS آماده شد',
      pushOk: 'اعلان‌ها فعال شد', pushTestSent: 'اعلان آزمایشی ارسال شد', guestsRefreshed: 'لیست مهمان‌ها به‌روزرسانی شد',
      xlReady: 'فایل اکسل آماده و دانلود شد', xlCsvFallback: 'فایل CSV (سازگار با اکسل) دانلود شد', xlNoData: 'داده‌ای در این بازه برای دانلود یافت نشد',
      smsNoValid: 'پیامک معتبر سایرا (RAYKA:...) پیدا نشد', smsImported: '{n} پیامک خوانده شد و داشبورد به‌روز گردید', smsAllDup: 'همه پیامک‌های فایل قبلاً ثبت شده‌اند',
      yesBtn: 'بله', noBtn: 'خیر', cancelBtn: 'لغو', moreInfo: 'اطلاعات بیشتر',
      leakTitle: 'هشدار نشتی آب!', leakMsg: 'نشتی آب در بدنه بویه تشخیص داده شد!',
      batAlertTitle: 'هشدار باتری کم!', batAlertMsg: 'ولتاژ باتری به محدوده هشدار (۵.۸ تا ۶.۰ ولت) رسید! زیر ۵.۸ ولت ESP32 خاموش می‌شود.',
      batWarnLow: 'هشدار کمبود باتری (۵.۸ تا ۶.۰ ولت) · ESP32 روشن',
      batWarnCutoff: 'بحران باتری (< ۵.۸ ولت) · خاموشی محافظتی ESP32',
      llNoteWifiFirst: 'برای استفاده از سرور محلی، دکمهٔ «بخش آفلاین / وای‌فای» را از صفحهٔ اصلی بزنید تا پیامک روشن‌شدن وای‌فای به بویه ارسال شود، سپس به شبکهٔ زیر وصل شوید:',
      loginLockTitle: 'بخش محافظت‌شده با رمز امنیتی',
      loginLockSub: 'برای مشاهدهٔ سابقه ورود و خروج مهمان‌ها، رمز امنیتی را وارد کنید.',
      smsPart2Note: 'توجه: با زدن دکمهٔ نصب بالا فقط خود شورت‌کات SAYRA-SMS ساخته می‌شود؛ بخش دوم یعنی اتصال خودکار پیامک (Automation) به دلیل محدودیت سیستم‌عامل iOS توسط اپل با کلید اضافه نمی‌شود و باید یک‌بار طبق مراحل زیر در آیفون تنظیم گردد:',
      smsSecTitle: 'آدرس سرور و کلید خصوصی شورت‌کات (محرمانه)',
      smsSecDesc: 'این دو مقدار اختصاصی حساب شماست و باید داخل شورت‌کات آیفون قرار بگیرد تا فقط پیامک‌های حساب شما پذیرفته شود:',
      smsUrlLbl: 'آدرس گیرنده سرور (Webhook URL)',
      smsKeyLbl: 'کلید خصوصی کاربر (هدر X-Relay-Key)',
      rkRotate: 'ساخت کلید جدید',
      smsSecLockSub: 'برای مشاهده و کپی آدرس URL سرور و کلید خصوصی شورت‌کات، رمز امنیتی را وارد کنید.',
      guestsLockSub: 'برای مشاهدهٔ سابقه ورود و خروج مهمان‌ها، رمز امنیتی را وارد کنید.',
      smsHistLockSub: 'برای مشاهدهٔ تاریخچهٔ پیامک‌های ارسالی و دریافتی بویه، رمز امنیتی را وارد کنید.',
      pinCreateTitle: 'ساخت رمز امنیتی جدید',
      pinCreateSub: 'یک رمز امنیتی (۴ تا ۱۶ کاراکتر) برای قفل تنظیمات بویه، کلید شورت‌کات و تاریخچه تعیین کنید:',
      pinForgotBtn: 'فراموشی / تغییر با کد ایمیل',
      errFillAllFields: 'لطفاً تمام فیلدهای ضروری را تکمیل کنید.',
      errBadEmail: 'لطفاً یک ایمیل معتبر وارد کنید.',
      errWeakPassword: 'رمز عبور باید حداقل ۶ کاراکتر باشد.',
      errBadCreds: 'ایمیل یا رمز عبور اشتباه است.',
      errHostNotFound: 'میزبان با این شماره موبایل و کد معرف یافت نشد.',
      errRateLimit: 'لطفاً کمی صبر کنید و دوباره کد را درخواست کنید.',
      errWrongCode: 'کد تأیید نامعتبر یا منقضی است.',
      errNet: 'اتصال اینترنت برقرار نشد؛ لطفاً اینترنت را بررسی کنید.',
      buoyOffLockNote: 'بویه خاموش است — فقط مشاهده داده‌ها و روشن کردن مجدد بویه فعال است.',
      netOffT: 'اینترنت در دسترس نیست', netOffQ: 'مایل به انتقال به حالت آفلاین هستید؟',
      netBackT: 'اینترنت برگشت', netBackQ: 'به حالت آنلاین برگردیم؟', backOnline: 'اینترنت برگشت؛ داده‌های آفلاین همگام‌سازی شدند.',
      cloudOffline: 'آفلاین / عدم دسترسی به اینترنت',
      sheetNoNet: 'اینترنت در دسترس نیست؛ نوع اتصال آفلاین را انتخاب کنید',
      calToday: 'امروز',
      pushNote: 'در صورت فعال‌بودن، هنگام نشتی آب یا باتری ۵.۸ تا ۶.۰ ولت (و زیر ۵.۸ ولت) یا دریافت پیامک جدید، گوشی حتی خارج از برنامه اعلان و زنگ می‌دهد. در آیفون ابتدا سایت را با Add to Home Screen نصب کنید.',
      pushStatOk: 'وضعیت: فعال ✓ (این دستگاه اعلان‌های هشدار و پیامک را دریافت می‌کند)',
      pushStatDenied: 'وضعیت: اعلان در مرورگر مسدود شده است (از تنظیمات سافاری/گوشی مجوز بدهید).',
      pushStatDefault: 'وضعیت: غیرفعال — دکمهٔ «فعال‌سازی اعلان» را بزنید.',
      pushStatUnsup: 'وضعیت: نیاز به نصب PWA آیفون (Add to Home Screen) یا مرورگر پشتیبان.',
      smsPushTitle: 'سایرا · پیامک جدید بویه',
      smsPushBody: '{n} پیامک جدید دریافت شد؛ داشبورد به‌روزرسانی شد.',
      cmdSendConfirm: 'آیا پیامک دستور «{lbl}» به بویه ارسال و اعمال شود؟',
      cmdSentOk: 'فرمان «{lbl}» ثبت و پیامک دستور برای بویه ارسال شد.',
      supWork: 'محل کار', supLeadElec: 'مسئول برق (سرپرست تیم)', supElec: 'مسئول برق', supMech: 'مسئول مکانیک',
      supDev: 'مسئول برنامه‌نویسی و کدنویسی', supPhone: 'شماره تماس', supGithub: 'لینک گیت‌هاب'
    },
    en: {
      pageTitle: 'SAYRA System | New UI Preview (iPhone PWA & Desktop)',
      appTitle: 'SAYRA System',
      authSubtitle: 'Choose your role to sign in',
      langShort: 'Lang',
      themeLightBtn: 'Light', themeDarkBtn: 'Dark',
      soundOnBtn: 'Sound On', soundOffBtn: 'Sound Off',
      roleHostLabel: 'Host', roleGuestLabel: 'Guest',
      roleHostSub: 'Full buoy control', roleGuestSub: 'View-only fleet & telemetry',
      hostModeLogin: 'Sign in', hostModeSignup: 'New Host Sign up',
      phHostEmail: 'Email (leave empty for preview)', phPassword: 'Password',
      phEmail: 'Email', phResetCode: 'Reset code', phNewPass: 'New password',
      phUsername: 'Username', phPassMin: 'Password (min 6 chars)', phMobile: '09xxxxxxxxx', phActivationCode: 'Activation code',
      phYourUser: 'Your username', phHostMobile: 'Host mobile (09...)', phHostRef: 'Host referral code',
      btnHostLogin: 'Sign in as Host', linkForgot: 'Forgot password',
      forgotHint: 'Enter your account email to receive a reset code.', btnSendResetCode: 'Send reset code',
      resetHint: 'Reset code sent to your email.', btnResetPassword: 'Reset password',
      btnResendCode: 'Resend code', btnBackEditEmail: 'Edit email', btnBackToLogin: 'Back to login',
      btnSendCode: 'Send activation code', activationHint: 'Activation code sent to your email.', btnActivate: 'Activate & Sign in',
      guestDesc: 'Enter the main host details to sign in as a Guest viewer.',
      btnScanQr: 'Scan Host QR with Camera', btnGuestLogin: 'Sign in as Guest',
      scanTitle: 'Scan Host QR', scanSearching: 'Point camera at host QR code...', scanNoCam: 'Camera unavailable; pick QR image from gallery.', scanBadQr: 'This image is not a valid SAYRA QR code.', scanOk: 'Host QR code scanned successfully', scanPickImg: 'Choose QR Image', closeBtn: 'Close',
      menuTitle: 'Navigation Menu',
      navRecent: '1. Dashboard & Telemetry', navFleetParent: '2. My Buoys (Fleet)',
      navFleet: 'Buoy List (Add / Edit / Delete)', navDetail: 'Comprehensive Buoy Info',
      navSettingsParent: '3. Settings', navSys: 'System Settings', navBuoySet: 'Buoy Settings',
      navRelay: 'iPhone SMS & Shortcut', navSupport: '4. Support',
      drawerConnMode: 'Connection Mode', oceanTitle: 'Ocean wave sound (on / off)', fabRead: 'Read',
      buoyPrefix: 'Buoy', online: 'Online', offline: 'Offline',
      connOnlineChip: 'Conn: Online', connEspChip: 'Conn: Offline · Near Buoy', connSmsChip: 'Conn: Offline · iPhone SMS',
      subEsp: ' · Wi-Fi', subSms: ' · SMS',
      leakBanner: 'Warning! Water leak detected. Immediate shutdown recommended.', openAlert: 'Open Alert',
      mapTitle: 'Live Map', mapHint: 'Tap any buoy marker on the map to load its live data', quickSwitch: 'Quick Switch:', coordsLbl: 'Exact GPS Position',
      batTitle: 'Battery Status', stConnected: 'Connected', stDisconnected: 'Disconnected',
      missionTitle: 'Mission Status', of14Days: 'of 14 days', misRunning: 'Active', misStopped: 'Paused', misDone: 'Finished',
      misStartShort: 'Mission Start', misEndShort: 'Mission End', misLeftHrsShort: 'Remaining (hrs)', nextSendShort: 'Next Send', hourUnit: 'hrs',
      gsmTitle: 'GSM Status', rssiLbl: 'Signal Strength', gpsTitle: 'GPS Status', satsLbl: 'Connected Sats', spdLbl: 'Buoy Speed',
      tempInTitle: 'Inside Temp & RH', tempInLbl: 'Inside Temp:', rhInLbl: 'Inside RH:', last24h: 'Last 24h',
      tempOutTitle: 'Outside Temp & RH', tempOutLbl: 'Sea / Air Temp:', rhOutLbl: 'Outside RH:',
      fanTitle: 'Cooling Fan', fanAuto: 'Auto', fanManual: 'Manual', fanAutoSpd: 'Auto speed by internal temp',
      fanAutoNote: 'Auto: Fan runs only during SMS telemetry window. If Auto speed is on, curve maps inside temp (40% up to 35°C, 100% from 60°C).',
      fanLow: 'Low', fanMed: 'Med', fanHigh: 'High', fanManNote: 'Manual: Fan stays continuously ON until turned off.',
      fanOff: 'OFF', fanOnLbl: 'ON · {pct}%', fanTelemOnly: 'Telemetry window only', fanBtnOn: 'Turn Fan ON', fanBtnOff: 'Turn Fan OFF', helpBtn: 'ⓘ Help',
      controlTitle: 'Buoy Controls', hostOnlyTag: 'Host only', waitAck: 'Awaiting ACK…',
      ctlPower: 'Main Buoy Power', ctlPowerSub: 'Toggle main power relay',
      ctlRs485: 'RS485 Socket', ctlRs485Sub: 'External sensors & modules',
      ctlDisp: 'Buoy Display', ctlDispSub: 'Onboard status screen',
      ctlWifi: 'Offline / Wi-Fi AP', ctlWifiSub: 'Local direct dashboard',
      ctlTelem: 'Instant Telemetry', ctlTelemSub: 'Capture & send telemetry right now',
      sendBtn: 'Send', sendingBtn: 'Sending…',
      fleetHeading: 'My Buoys', btnAddBuoy: '+ Add Buoy', fleetSub: 'Active buoys registered on your account. Select any card to activate on dashboard.', btnSaveFleet: 'Apply Selected Buoy',
      fleetGuestLock: 'Adding or removing buoys is available for Host only.',
      fleetOffLock: 'In offline mode you manage pre-synced buoys; adding/deleting requires online mode.',
      stHasData: 'Has data', stPendingBuoy: 'Awaiting pairing SMS', stPendingHost: 'Awaiting email confirmation',
      voltageLbl: 'Voltage:', menuPairPass: 'Buoy Password (Resend SMS)', menuVerify: 'Confirm Buoy Email', menuEdit: 'Edit Buoy Details', menuDelete: 'Delete Buoy',
      dSelectBuoy: 'Select Buoy', dCalendar: 'Date Range', dTimeFrom: 'From Time', dTimeTo: 'To Time',
      detMisTitle: 'Mission Status (14-Day)', pwTitle: 'Battery Power Consumption', pwCapPrompt: 'Enter buoy battery capacity (mAh)', pwSave: 'Save Parameters',
      xlAllTitle: 'Full Excel Export (All Charts)', xlAllScope: 'Filtered by selected date & time range ({from} to {to})', xlDownloadAll: 'Download All Excel (.xlsx)', xlDownload: 'Download Chart Excel',
      dLocTitle: 'Buoy GPS Location', dClearSel: 'Clear selection', dLocNote: 'Track polyline and anchor swing circle are shown on the map.',
      dSelSampleAt: 'Selected · {dt}', dLastSample: 'Latest recorded sample', dDaysLeft: '{n} days left',
      pwEnough: 'Enough until mission end', pwNotEnough: 'Insufficient battery',
      dSoon: 'Coming Soon', dSoonNote: 'This sensor activates in the next hardware revision.',
      sysHeading: 'System & Theme Settings', sysTab0: 'Appearance', sysTab1: 'Connection & Share', sysTab2: 'Guest Access Log',
      themeHeading: 'Dashboard Theme', btnDark: 'Dark Mode', btnLight: 'Light Mode',
      perfHeading: 'Power Optimization', perfNormal: 'Normal (Optimized)', perfLite: 'Power Saving (Lite)', perfNote: 'Power Saving disables all visual blurs & animations for maximum battery life.',
      langHeading: 'Dashboard Language', fxTitle: 'Sound & Haptics', fxSound: 'Button & alert tones', fxVibe: 'Touch vibration', saveBtn: 'Save',
      connHeading: 'Data Connection Mode (Online / Offline)', offlineShort: 'Offline', onlineServer: 'Online (Server)', connDesc: 'Online: cloud sync. Offline: direct buoy Wi-Fi or iPhone SMS relay.',
      shareBtn: 'Share App & Dashboard', refHeading: 'Host Referral Code for Guests', copyBtn: 'Copy',
      llHeading: 'Local Server Link (Offline)', llNote: 'Turn on buoy Wi-Fi via SMS below, connect to it, then choose Offline -> Near Buoy.',
      llWifiJoin: 'Connect to Buoy Wi-Fi', wifiSsid: 'SSID:', wifiPass: 'Password:', llSmsToggle: 'Enable Buoy Wi-Fi via SMS',
      llSimLbl: 'Buoy SIM', llCodeLbl: 'Activation Code', llMinLbl: 'Duration (min)', llSendOn: 'Send Wi-Fi ON SMS', llSendOff: 'Send Wi-Fi OFF SMS',
      pushTitle: 'Push Alarm Notifications', pushStat: 'Status: Ready for iOS PWA notifications', pushEnable: 'Enable Notifications', pushTest: 'Send Test Notification',
      secTitle: 'Security & Settings PIN', secNote: 'Update the Buoy Settings unlock PIN via email verification.', secChangeBtn: 'Change PIN via Email',
      cloudTitle: 'Cloud Server Status', cloudOk: 'Connected to Cloud Server (Auto sync active)',
      guestsLogTitle: 'Guest Sign-in / Out History', refreshBtn: 'Refresh', xlDownloadSimple: 'Export Excel',
      gsName: 'Guest', gsIn: 'Signed In', gsOut: 'Signed Out', gsDur: 'Duration',
      bsHeading: 'Buoy Settings', relockBtn: 'Re-lock Settings', ancTitle: 'Anchor Setup & Deployment', ancSub: 'Configure buoy moorings & anchors',
      bsSpecsTitle: 'Buoy Specifications', bsBuoy: 'Buoy', bsRobotW: 'Buoy Mass (kg)', bsAnchorLen: 'Anchor Line (m)', bsAnchorW: 'Anchor Weight (kg)',
      pwCapacity: 'Battery Capacity (mAh)', editBtn: 'Edit', bsCapNote: 'Editable only from here.',
      msTitle: 'Mission', msToggle: 'Enable Mission', msStart: 'Start Date & Time', msEnd: 'End Date & Time',
      intTitle: 'Periodic Shore SMS Interval', intH: 'Hours', intM: 'Minutes', intS: 'Seconds',
      phonesTitle: 'SMS Report Recipient Numbers', phonesNote: 'Buoy sends SMS to all listed numbers; starred number is the Primary Relay.', addPhoneBtn: '+ Add Number',
      lockTitle: 'Security PIN Protected', lockSub: 'PIN is required every time you enter this page (demo PIN: 1234)',
      backBtn: 'Back', ancSoonNote: 'This module will be completed in the next release.',
      smsHeading: 'iPhone SMS & Shortcut (PWA)', smsTab0: 'Shortcut & SMS Link', smsTab1: 'SMS History',
      smsScTitle: 'Auto Install iPhone Shortcut', smsScDesc: 'A single iOS Shortcut routes telemetry SMS for 1 to 100+ buoys directly into the dashboard (online or offline).',
      smsScInstallBtn: '1) Install SAYRA-SMS in iPhone Shortcuts', smsWizBtn: 'Open Full-Screen Video Guide', smsOpenAutoBtn: '2) Copy RAYKA: & Open iPhone Shortcuts', smsCopyKeyBtn: 'Copy RAYKA: Keyword',
      smsClipBtn: 'Import SMS from Clipboard', smsFileBtn: 'Read SMS File (inbox.txt)',
      smsIcloudLbl: 'Ready iCloud Shortcut Link (Optional)', smsScNameLbl: 'iPhone Shortcut Name',
      smsOnceTitle: 'One-Time Setup for 1 to 100+ Buoys', smsCopySrvBtn: 'Copy Server URL',
      smsOutTitle: 'Sent Commands to Buoy', smsInTitle: 'Received Telemetry SMS', smsClearBtn: 'Clear History',
      supHeading: 'Support', confirmTitle: 'Confirm Action', ackBtn: 'Acknowledged · Silence Alarm',
      nbTitle: 'Add Buoy', nbName: 'Buoy Name', nbSim: 'Buoy Mobile SIM', nbRelay: 'Relay Mobile Number', nbRelayNew: 'New number…', nbPass: 'Buoy Password',
      nbPassHint: 'Factory password supplied with the buoy (4-16 characters).',
      nbLocHint: 'Location is set automatically from the buoy’s first telemetry fix.',
      nbSave: 'Save Buoy', nbErrPass: 'Invalid buoy password (4-16 characters).', nbErrSame: 'Buoy SIM and relay number cannot match.',
      copied: 'Copied', saved: 'Saved', sysSaved: 'System settings saved', codeResent: 'Verification code resent',
      liteOn: 'Power saving mode enabled', liteOff: 'Normal optimized mode active',
      hostOnlyErr: 'Host permission required', scInstalled: 'SAYRA-SMS Shortcut installer ready',
      pushOk: 'Notifications enabled', pushTestSent: 'Test alert notification sent', guestsRefreshed: 'Guest list refreshed',
      xlReady: 'Excel workbook downloaded', xlCsvFallback: 'Excel-compatible CSV downloaded', xlNoData: 'No telemetry records in selected range',
      smsNoValid: 'No valid SAYRA SMS (RAYKA:...) found', smsImported: 'Imported {n} SMS message(s) into dashboard', smsAllDup: 'All messages in file were already imported',
      yesBtn: 'Yes', noBtn: 'No', cancelBtn: 'Cancel', moreInfo: 'More Info',
      leakTitle: 'Water Leak Alert!', leakMsg: 'Water leak detected inside the buoy hull!',
      batAlertTitle: 'Low Battery Alert!', batAlertMsg: 'Battery voltage is in the 5.8-6.0 V warning zone (ESP32 shuts down below 5.8 V).',
      batWarnLow: 'Low Battery Alert (5.8-6.0 V) · ESP32 stays ON',
      batWarnCutoff: 'Critical Battery (< 5.8 V) · ESP32 protection cutoff',
      llNoteWifiFirst: 'To use the local server, toggle "Offline / Wi-Fi AP" on the home screen first so the buoy receives the Wi-Fi ON SMS, then join:',
      loginLockTitle: 'Security PIN Protected',
      loginLockSub: 'Enter your Security PIN to inspect guest access history.',
      smsPart2Note: 'Note: Step 1 only installs the SAYRA-SMS Shortcut. Due to iOS restrictions, Part 2 (Message Automation) cannot be added automatically and must be set up once using the exact steps below:',
      smsSecTitle: 'Server URL & Private Relay Key (Confidential)',
      smsSecDesc: 'Keep these credentials private and paste them into your iPhone Shortcut so only your account telemetry is accepted:',
      smsUrlLbl: 'Webhook Endpoint URL',
      smsKeyLbl: 'Private User Key (Header: X-Relay-Key)',
      rkRotate: 'Generate New Key',
      smsSecLockSub: 'Enter your Security PIN to reveal and copy your server URL and private key.',
      guestsLockSub: 'Enter your Security PIN to inspect guest access history.',
      smsHistLockSub: 'Enter your Security PIN to inspect sent & received buoy SMS history.',
      pinCreateTitle: 'Create Security PIN',
      pinCreateSub: 'Set a Security PIN (4-16 characters) to lock buoy settings, relay keys, and SMS history:',
      pinForgotBtn: 'Reset PIN via Email OTP',
      errFillAllFields: 'Please fill in all required fields.',
      errBadEmail: 'Please enter a valid email address.',
      errWeakPassword: 'Password must be at least 6 characters.',
      errBadCreds: 'Invalid email or password.',
      errHostNotFound: 'Host not found with that mobile and referral code.',
      errRateLimit: 'Please wait a moment before requesting another code.',
      errWrongCode: 'Invalid or expired verification code.',
      errNet: 'Unable to reach the server; check your connection.',
      buoyOffLockNote: 'Buoy is powered OFF — telemetry viewing remains active, command changes disabled until powered back ON.',
      netOffT: 'No internet connection', netOffQ: 'Switch to offline mode?',
      netBackT: 'Internet is back', netBackQ: 'Go back to online mode?', backOnline: 'Internet is back; offline data synced.',
      cloudOffline: 'Offline / No internet connection',
      sheetNoNet: 'No internet; choose how to work offline',
      calToday: 'Today',
      pushNote: 'When enabled, leak alerts, low-battery (5.8-6.0 V / <5.8 V) alarms, and incoming buoy SMS notify outside the PWA (Add to Home Screen on iPhone first).',
      pushStatOk: 'Status: Enabled ✓ (receives background alerts & SMS notifications)',
      pushStatDenied: 'Status: Blocked in browser settings.',
      pushStatDefault: 'Status: Not enabled — tap Enable Notifications.',
      pushStatUnsup: 'Status: Add app to Home Screen on iPhone to enable Push notifications.',
      smsPushTitle: 'SAYRA · New Buoy SMS',
      smsPushBody: '{n} new buoy SMS message(s) received and applied.',
      cmdSendConfirm: 'Send command SMS "{lbl}" to the buoy?',
      cmdSentOk: 'Command "{lbl}" queued and SMS dispatched to buoy.',
      supWork: 'Location', supLeadElec: 'Electrical Lead', supElec: 'Electronics Engineer', supMech: 'Mechanical Engineer',
      supDev: 'Software & App Developer', supPhone: 'Phone', supGithub: 'GitHub'
    },
    ar: {
      pageTitle: 'منظومة سايرا | معاينة الواجهة الجديدة (iPhone PWA وسطح المكتب)',
      appTitle: 'منظومة سايرا',
      authSubtitle: 'اختر دورك لتسجيل الدخول',
      langShort: 'اللغة',
      themeLightBtn: 'الوضع الفاتح', themeDarkBtn: 'الوضع الداكن',
      soundOnBtn: 'الصوت مفعل', soundOffBtn: 'الصوت صامت',
      roleHostLabel: 'مضيف', roleGuestLabel: 'ضيف',
      roleHostSub: 'إدارة وتحكم كامل', roleGuestSub: 'عرض الأسطول والبيانات فقط',
      hostModeLogin: 'تسجيل الدخول', hostModeSignup: 'تسجيل مضيف جديد',
      phHostEmail: 'البريد الإلكتروني (أو اتركه فارغاً)', phPassword: 'كلمة المرور',
      phEmail: 'البريد الإلكتروني', phResetCode: 'رمز الاستعادة', phNewPass: 'كلمة المرور الجديدة',
      phUsername: 'اسم المستخدم', phPassMin: 'كلمة المرور (6 أحرف على الأقل)', phMobile: '09xxxxxxxxx', phActivationCode: 'رمز التفعيل',
      phYourUser: 'اسم المستخدم الخاص بك', phHostMobile: 'رقم جوال المضيف (09...)', phHostRef: 'رمز إحالة المضيف',
      btnHostLogin: 'الدخول كمضيف', linkForgot: 'نسيت كلمة المرور',
      forgotHint: 'أدخل بريدك الإلكتروني لإرسال رمز الاستعادة.', btnSendResetCode: 'إرسال رمز الاستعادة',
      resetHint: 'تم إرسال رمز الاستعادة إلى بريدك.', btnResetPassword: 'تغيير كلمة المرور',
      btnResendCode: 'إعادة إرسال الرمز', btnBackEditEmail: 'تعديل البريد', btnBackToLogin: 'العودة للدخول',
      btnSendCode: 'إرسال رمز التفعيل', activationHint: 'تم إرسال رمز التفعيل إلى بريدك.', btnActivate: 'تفعيل والدخول',
      guestDesc: 'أدخل بيانات المضيف الرئيسي للدخول بصفة ضيف (مراقب).',
      btnScanQr: 'مسح QR المضيف بالكاميرا', btnGuestLogin: 'الدخول كضيف',
      scanTitle: 'مسح QR المضيف', scanSearching: 'وجّه الكاميرا نحو رمز QR...', scanNoCam: 'تعذّر فتح الكاميرا؛ اختر صورة QR من المعرض.', scanBadQr: 'هذه الصورة ليست رمز QR صالحاً لسايرا.', scanOk: 'تمت قراءة رمز QR بنجاح', scanPickImg: 'اختيار صورة QR', closeBtn: 'إغلاق',
      menuTitle: 'قائمة التنقل',
      navRecent: '١. لوحة التحكم والقياس', navFleetParent: '٢. عواماتي (الأسطول)',
      navFleet: 'العوامات (إضافة / تعديل / حذف)', navDetail: 'معلومات شاملة لكل عوامة',
      navSettingsParent: '٣. الإعدادات', navSys: 'إعدادات النظام', navBuoySet: 'إعدادات العوامات',
      navRelay: 'الرسائل واختصار آيفون SMS', navSupport: '٤. الدعم الفني',
      drawerConnMode: 'وضع الاتصال', oceanTitle: 'صوت أمواج البحر (تشغيل / إيقاف)', fabRead: 'قراءة',
      buoyPrefix: 'العوامة', online: 'متصل', offline: 'بدون إنترنت',
      connOnlineChip: 'الاتصال: متصل', connEspChip: 'الاتصال: واي فاي العوامة', connSmsChip: 'الاتصال: رسائل SMS آيفون',
      subEsp: ' · واي فاي', subSms: ' · SMS',
      leakBanner: 'تحذير! تم اكتشاف تسرب مياه. يُنصح بإيقاف تشغيل العوامة فوراً.', openAlert: 'فتح التنبيه',
      mapTitle: 'الخريطة المباشرة', mapHint: 'انقر على أي عوامة لعرض بياناتها المباشرة', quickSwitch: 'تبديل سريع:', coordsLbl: 'موقع GPS الدقيق',
      batTitle: 'حالة البطارية', stConnected: 'متصل', stDisconnected: 'مقطوع',
      missionTitle: 'حالة المهمة', of14Days: 'من ١٤ يوماً', misRunning: 'قيد التنفيذ', misStopped: 'متوقفة', misDone: 'منتهية',
      misStartShort: 'بدء المهمة', misEndShort: 'انتهاء المهمة', misLeftHrsShort: 'المتبقي (ساعة)', nextSendShort: 'الإرسال القادم', hourUnit: 'ساعة',
      gsmTitle: 'حالة GSM', rssiLbl: 'قوة الإشارة', gpsTitle: 'حالة GPS', satsLbl: 'الأقمار المتصلة', spdLbl: 'سرعة العوامة',
      tempInTitle: 'الحرارة والرطوبة الداخلية', tempInLbl: 'الحرارة الداخلية:', rhInLbl: 'الرطوبة الداخلية:', last24h: 'آخر ٢٤ ساعة',
      tempOutTitle: 'الحرارة والرطوبة الخارجية', tempOutLbl: 'الحرارة الخارجية:', rhOutLbl: 'الرطوبة الخارجية:',
      fanTitle: 'المروحة', fanAuto: 'تلقائي', fanManual: 'يدوي', fanAutoSpd: 'ضبط السرعة تلقائياً حسب الحرارة',
      fanAutoNote: 'تلقائي: تعمل المروحة أثناء إرسال القياس فقط، وتزداد سرعتها تلقائياً مع ارتفاع الحرارة الداخلية (40% حتى 35°C و100% من 60°C).',
      fanLow: 'منخفض', fanMed: 'متوسط', fanHigh: 'مرتفع', fanManNote: 'يدوي: تبقى المروحة قيد التشغيل حتى إيقافها.',
      fanOff: 'متوقفة', fanOnLbl: 'تعمل · {pct}%', fanTelemOnly: 'أثناء الإرسال فقط', fanBtnOn: 'تشغيل المروحة', fanBtnOff: 'إيقاف المروحة', helpBtn: 'ⓘ مساعدة',
      controlTitle: 'التحكم بالعوامة', hostOnlyTag: 'للمضيف فقط', waitAck: 'بانتظار التأكيد…',
      ctlPower: 'تشغيل / إيقاف العوامة', ctlPowerSub: 'فصل وتوصيل الطاقة الرئيسية',
      ctlRs485: 'مقبس RS485', ctlRs485Sub: 'الحساسات والوحدات الجانبية',
      ctlDisp: 'شاشة العوامة', ctlDispSub: 'شاشة العرض على الهيكل',
      ctlWifi: 'الوضع المحلي / واي فاي', ctlWifiSub: 'لوحة محلية بدون إنترنت',
      ctlTelem: 'إرسال فوري للبيانات', ctlTelemSub: 'حفظ وإرسال قياس فوري الآن',
      sendBtn: 'إرسال', sendingBtn: 'جارٍ الإرسال…',
      fleetHeading: 'عوامات المستخدم', btnAddBuoy: '+ إضافة عوامة', fleetSub: 'قائمة العوامات النشطة في حسابك. اختر أي عوامة لتفعيلها.', btnSaveFleet: 'حفظ اختيار العوامة',
      fleetGuestLock: 'إضافة أو حذف العوامات متاح للمضيف فقط.',
      fleetOffLock: 'في وضع عدم الاتصال تتعامل مع العوامات المسجلة فقط.',
      stHasData: 'يحتوي بيانات', stPendingBuoy: 'بانتظار رسالة الاقتران', stPendingHost: 'بانتظار تأكيد البريد',
      voltageLbl: 'الجهد:', menuPairPass: 'رمز العوامة (إعادة إرسال SMS)', menuVerify: 'تأكيد بريد العوامة', menuEdit: 'تعديل معلومات العوامة', menuDelete: 'حذف العوامة',
      dSelectBuoy: 'اختيار العوامة', dCalendar: 'نطاق التاريخ', dTimeFrom: 'من الساعة', dTimeTo: 'إلى الساعة',
      detMisTitle: 'حالة المهمة (١٤ يوماً)', pwTitle: 'استهلاك طاقة البطارية', pwCapPrompt: 'أدخل سعة البطارية (mAh)', pwSave: 'حفظ المعاملات',
      xlAllTitle: 'تصدير إكسل شامل لجميع الرسوم البيانية', xlAllScope: 'حسب نطاق التاريخ والساعة المحدد أعلاه ({from} إلى {to})', xlDownloadAll: 'تنزيل إكسل شامل (.xlsx)', xlDownload: 'تنزيل إكسل الرسم',
      dLocTitle: 'الموقع الجغرافي للعوامة', dClearSel: 'إلغاء التحديد', dLocNote: 'يتم عرض المسار المسجل ودائرة المرساة على الخريطة.',
      dSelSampleAt: 'العينة المحددة · {dt}', dLastSample: 'آخر عينة مسجلة', dDaysLeft: '{n} يوم للمنتهى',
      pwEnough: 'كافية حتى نهاية المهمة', pwNotEnough: 'غير كافية للنهاية',
      dSoon: 'قريباً', dSoonNote: 'سيتم تفعيل هذا الحساس في الإصدار القادم.',
      sysHeading: 'إعدادات النظام والمظهر', sysTab0: 'المظهر والنظام', sysTab1: 'الاتصال والمشاركة', sysTab2: 'سجل دخول الضيوف',
      themeHeading: 'مظهر لوحة التحكم', btnDark: 'الوضع الداكن (Dark)', btnLight: 'الوضع الفاتح (Light)',
      perfHeading: 'تحسين استهلاك الطاقة', perfNormal: 'الوضع العادي (محسّن)', perfLite: 'توفير الطاقة (خفيف)', perfNote: 'يوقف توفير الطاقة التأثيرات الزجاجية والرسوم المتحركة لأقصى سرعة.',
      langHeading: 'لغة لوحة التحكم', fxTitle: 'الصوت والاهتزاز', fxSound: 'أصوات الأزرار والتنبيهات', fxVibe: 'الاهتزاز اللمسي', saveBtn: 'حفظ',
      connHeading: 'وضع اتصال البيانات', offlineShort: 'بدون إنترنت', onlineServer: 'متصل بالخادم', connDesc: 'متصل: عبر السحابة. بدون إنترنت: واي فاي العوامة أو رسائل SMS.',
      shareBtn: 'مشاركة التطبيق واللوحة', refHeading: 'رمز الإحالة لدعوة الضيوف', copyBtn: 'نسخ',
      llHeading: 'رابط الخادم المحلي', llNote: 'شغّل واي فاي العوامة بالرسالة أدناه ثم اتصل به واختر «قريب من العوامة».',
      llWifiJoin: 'الاتصال بواي فاي العوامة', wifiSsid: 'اسم الشبكة:', wifiPass: 'الرمز:', llSmsToggle: 'تفعيل واي فاي العوامة عبر SMS',
      llSimLbl: 'رقم الشريحة', llCodeLbl: 'رمز التفعيل', llMinLbl: 'المدة (دقيقة)', llSendOn: 'إرسال رسالة التفعيل', llSendOff: 'إرسال رسالة الإيقاف',
      pushTitle: 'إشعارات التنبيه الطارئ', pushStat: 'الحالة: جاهز للتفعيل في iPhone PWA', pushEnable: 'تفعيل الإشعارات', pushTest: 'إرسال إشعار تجريبي',
      secTitle: 'الأمان ورمز الحماية', secNote: 'قم بتغيير رمز حماية إعدادات العوامة عبر البريد الإلكتروني.', secChangeBtn: 'تغيير الرمز عبر البريد',
      cloudTitle: 'حالة الخادم السحابي', cloudOk: 'متصل بالخادم السحابي (المزامنة نشطة)',
      guestsLogTitle: 'سجل دخول وخروج الضيوف', refreshBtn: 'تحديث', xlDownloadSimple: 'تنزيل إكسل',
      gsName: 'الضيف', gsIn: 'الدخول', gsOut: 'الخروج', gsDur: 'المدة',
      bsHeading: 'إعدادات العوامات', relockBtn: 'إعادة قفل الإعدادات', ancTitle: 'إعداد وتثبيت المراسي', ancSub: 'ضبط مراسي العوامة',
      bsSpecsTitle: 'مواصفات العوامة', bsBuoy: 'العوامة', bsRobotW: 'وزن الروبوت (كغ)', bsAnchorLen: 'طول المرساة (م)', bsAnchorW: 'وزن المرساة (كغ)',
      pwCapacity: 'سعة البطارية (mAh)', editBtn: 'تعديل', bsCapNote: 'يمكن التعديل من هنا فقط.',
      msTitle: 'المهمة', msToggle: 'تشغيل المهمة', msStart: 'تاريخ ووقت البدء', msEnd: 'تاريخ ووقت الانتهاء',
      intTitle: 'فترة إرسال الرسائل الدورية للشاطئ', intH: 'ساعة', intM: 'دقيقة', intS: 'ثانية',
      phonesTitle: 'أرقام استلام تقارير SMS', phonesNote: 'ترسل العوامة لكل الأرقام المسجلة؛ الرقم النجمي هو الوسيط الرئيسي.', addPhoneBtn: '+ إضافة رقم',
      lockTitle: 'قسم محمي برمز الأمان', lockSub: 'يُطلب الرمز عند كل دخول لهذه الصفحة (للاختبار: 1234)',
      backBtn: 'رجوع', ancSoonNote: 'سيكتمل هذا القسم في التحديث القادم.',
      smsHeading: 'رسائل واختصار آيفون (PWA)', smsTab0: 'الاختصار وربط الرسائل', smsTab1: 'سجل الرسائل',
      smsScTitle: 'إنشاء / تثبيت اختصار آيفون تلقائياً', smsScDesc: 'باختصار واحد يلتقط آيفون رسائل جميع العوامات (١ إلى ١٠٠+) ويدخلها مباشرة إلى اللوحة.',
      smsScInstallBtn: '١) تثبيت اختصار SAYRA-SMS في Shortcuts', smsWizBtn: 'عرض فيديو الدليل الكامل', smsOpenAutoBtn: '٢) نسخ RAYKA: وفتح تطبيق Shortcuts', smsCopyKeyBtn: 'نسخ كلمة RAYKA:',
      smsClipBtn: 'استيراد من الحافظة', smsFileBtn: 'قراءة ملف الرسائل (inbox.txt)',
      smsIcloudLbl: 'رابط iCloud للاختصار (اختياري)', smsScNameLbl: 'اسم الاختصار في آيفون',
      smsOnceTitle: 'إعداد لمرة واحدة لجميع العوامات', smsCopySrvBtn: 'نسخ رابط الخادم',
      smsOutTitle: 'الرسائل المرسلة للعوامة', smsInTitle: 'الرسائل المستلمة من العوامة', smsClearBtn: 'مسح السجل',
      supHeading: 'الدعم الفني', confirmTitle: 'تأكيد العملية', ackBtn: 'تمت المشاهدة · إيقاف التنبيه',
      nbTitle: 'إضافة عوامة', nbName: 'اسم العوامة', nbSim: 'رقم شريحة العوامة', nbRelay: 'رقم جوال الوسيط', nbRelayNew: 'رقم جديد…', nbPass: 'رمز العوامة',
      nbPassHint: 'الرمز المصنعي المزود مع العوامة (4 إلى 16 حرفاً).',
      nbLocHint: 'يُحدَّد الموقع تلقائياً من أول قراءة ترسلها العوامة.',
      nbSave: 'حفظ العوامة', nbErrPass: 'رمز العوامة غير صالح (4-16 حرفاً).', nbErrSame: 'لا يمكن تطابق رقم العوامة مع رقم الوسيط.',
      copied: 'تم النسخ', saved: 'تم الحفظ', sysSaved: 'تم حفظ إعدادات النظام', codeResent: 'تمت إعادة إرسال الرمز',
      liteOn: 'تم تفعيل وضع توفير الطاقة', liteOff: 'تم تفعيل الوضع العادي المحسّن',
      hostOnlyErr: 'هذا الإجراء متاح للمضيف فقط', scInstalled: 'تم تجهيز رابط تثبيت اختصار SAYRA-SMS',
      pushOk: 'تم تفعيل التنبيهات', pushTestSent: 'تم إرسال إشعار تجريبي', guestsRefreshed: 'تم تحديث قائمة الضيوف',
      xlReady: 'تم تنزيل ملف الإكسل', xlCsvFallback: 'تم تنزيل ملف CSV (متوافق مع إكسل)', xlNoData: 'لا توجد بيانات في النطاق المحدد',
      smsNoValid: 'لم يُعثر على رسالة سايرا صالحة (RAYKA:...)', smsImported: 'تم استيراد {n} رسالة إلى اللوحة', smsAllDup: 'جميع الرسائل في الملف مسجلة مسبقاً',
      yesBtn: 'نعم', noBtn: 'لا', cancelBtn: 'إلغاء', moreInfo: 'مزيد من التفاصيل',
      leakTitle: 'تنبيه تسرب مياه!', leakMsg: 'تم اكتشاف تسرب مياه في هيكل العوامة!',
      batAlertTitle: 'تنبيه انخفاض البطارية!', batAlertMsg: 'وصل جهد البطارية إلى نطاق التحذير (5.8 - 6.0 فولت)! تحت 5.8 فولت يتوقف ESP32.',
      batWarnLow: 'تحذير انخفاض البطارية (5.8 - 6.0 V) · ESP32 يعمل',
      batWarnCutoff: 'حرج (< 5.8 V) · إيقاف حماية ESP32',
      llNoteWifiFirst: 'لاستخدام الخادم المحلي، فعّل «الوضع المحلي / واي فاي» من الشاشة الرئيسية أولاً ليصل للعوامة أمر تشغيل الواي فاي:',
      loginLockTitle: 'قسم محمي برمز الأمان',
      loginLockSub: 'أدخل رمز الأمان لعرض سجل الضيوف.',
      smsPart2Note: 'ملاحظة: الزر أعلاه يثبّت اختصار SAYRA-SMS فقط؛ الجزء الثاني (الربط التلقائي Automation) لا يُضاف تلقائياً في iOS ويجب إعداده مرة واحدة حسب الخطوات التالية:',
      smsSecTitle: 'رابط الخادم والمفتاح الخاص للاختصار (سري)',
      smsSecDesc: 'هاتان القيمتان خاصتان بحسابك وتُوضعان داخل اختصار آيفون لقبول رسائل حسابك فقط:',
      smsUrlLbl: 'رابط الخادم (Webhook URL)',
      smsKeyLbl: 'المفتاح الخاص (الترويسة X-Relay-Key)',
      rkRotate: 'إنشاء مفتاح جديد',
      smsSecLockSub: 'أدخل رمز الأمان لعرض ونسخ رابط الخادم والمفتاح الخاص.',
      guestsLockSub: 'أدخل رمز الأمان لعرض سجل الضيوف.',
      smsHistLockSub: 'أدخل رمز الأمان لعرض سجل الرسائل المرسلة والمستلمة.',
      pinCreateTitle: 'إنشاء رمز أمان جديد',
      pinCreateSub: 'أنشئ رمز أمان (4-16 خانة) لقفل الإعدادات ومفتاح الاختصار:',
      pinForgotBtn: 'إعادة تعيين عبر رمز البريد',
      errFillAllFields: 'يرجى تعبئة جميع الحقول المطلوبة.',
      errBadEmail: 'يرجى إدخال بريد إلكتروني صالح.',
      errWeakPassword: 'يجب أن تكون كلمة المرور 6 أحرف على الأقل.',
      errBadCreds: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
      errHostNotFound: 'لم يتم العثور على المضيف بهذه البيانات.',
      errRateLimit: 'يرجى الانتظار قليلاً قبل طلب رمز جديد.',
      errWrongCode: 'الرمز غير صحيح أو منتهي الصلاحية.',
      errNet: 'تعذر الاتصال بالخادم؛ تحقق من الإنترنت.',
      buoyOffLockNote: 'العوامة متوقفة — العرض متاح فقط، والأوامر معطلة حتى إعادة التشغيل.',
      netOffT: 'لا يوجد اتصال بالإنترنت', netOffQ: 'هل تريد الانتقال إلى وضع عدم الاتصال؟',
      netBackT: 'عاد الإنترنت', netBackQ: 'هل نعود إلى وضع الاتصال؟', backOnline: 'عاد الإنترنت؛ تمت مزامنة بيانات عدم الاتصال.',
      cloudOffline: 'غير متصل / لا يوجد إنترنت',
      sheetNoNet: 'لا يوجد إنترنت؛ اختر طريقة العمل دون اتصال',
      calToday: 'اليوم',
      pushNote: 'عند التفعيل تصلك تنبيهات التسرب وانخفاض البطارية والرسائل الجديدة حتى خارج التطبيق (في آيفون ثبّت التطبيق أولاً عبر الشاشة الرئيسية).',
      pushStatOk: 'الحالة: مفعّل ✓ (يستقبل الإشعارات خارج التطبيق)',
      pushStatDenied: 'الحالة: محظور في إعدادات المتصفح.',
      pushStatDefault: 'الحالة: غير مفعّل — اضغط تفعيل الإشعارات.',
      pushStatUnsup: 'الحالة: أضف التطبيق للشاشة الرئيسية في آيفون لتفعيل الإشعارات.',
      smsPushTitle: 'سايرا · رسالة عوامة جديدة',
      smsPushBody: 'تم استلام {n} رسالة جديدة من العوامة.',
      cmdSendConfirm: 'هل تريد إرسال رسالة الأمر «{lbl}» إلى العوامة؟',
      cmdSentOk: 'تم تنفيذ الأمر «{lbl}» وإرسال رسالة SMS للعوامة.',
      supWork: 'مقر العمل', supLeadElec: 'مشرف الفريق والكهرباء', supElec: 'مهندس الكهرباء', supMech: 'مهندس الميكانيك',
      supDev: 'تطوير الويب والتطبيق', supPhone: 'رقم التواصل', supGithub: 'رابط GitHub'
    }
  };

  function T(k, vars) {
    var d = I18N[lang] || I18N.fa;
    var s = (d[k] !== undefined ? d[k] : (I18N.fa[k] !== undefined ? I18N.fa[k] : k));
    if (vars) Object.keys(vars).forEach(function (v) { s = s.replace(new RegExp('\\{' + v + '\\}', 'g'), String(vars[v])); });
    return s;
  }

  var F = function (n, d) {
    if (n === null || n === undefined || Number.isNaN(Number(n))) return '—';
    var loc = lang === 'en' ? 'en-US' : lang === 'ar' ? 'ar' : 'fa-IR';
    return Number(n).toLocaleString(loc, { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  function dateLocale() { return lang === 'en' ? 'en-GB' : lang === 'ar' ? 'ar-u-ca-gregory' : 'fa-IR'; }

  /* ---------------- SVG Icon Library ---------------- */
  var P = {
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    out: '<path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/>',
    sig: '<path d="M2 20h.01M7 20v-4M12 20v-8M17 20V8M22 20V4"/>',
    gps: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    bat: '<rect x="2" y="7" width="16" height="10" rx="2"/><path d="M22 11v2M6 10v4M10 10v4"/>',
    hg: '<path d="M5 22h14M5 2h14M17 22v-4.2a2 2 0 00-.6-1.4L12 12l-4.4 4.4a2 2 0 00-.6 1.4V22M7 2v4.2a2 2 0 00.6 1.4L12 12l4.4-4.4a2 2 0 00.6-1.4V2"/>',
    pw: '<path d="M12 2v10M18.4 6.6a9 9 0 11-12.8 0"/>',
    plug: '<path d="M12 22v-5M9 8V2M15 8V2M18 8v5a6 6 0 01-12 0V8z"/>',
    disp: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
    wifi: '<path d="M5 12.5a10 10 0 0114 0M8.5 16a5 5 0 017 0M12 20h.01M2 9a15 15 0 0120 0"/>',
    bolt: '<path d="M13 2L3 14h9l-1 8 10-12h-9z"/>',
    map: '<path d="M12 22s7-6 7-12a7 7 0 10-14 0c0 6 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
    exp: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    cop: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>',
    th: '<path d="M14 14.8V4a2 2 0 00-4 0v10.8a4 4 0 104 0z"/>',
    wave: '<path d="M2 8c2.5 0 2.5 2 5 2s2.5-2 5-2 2.5 2 5 2 2.5-2 5-2M2 15c2.5 0 2.5 2 5 2s2.5-2 5-2 2.5 2 5 2 2.5-2 5-2"/>',
    sl: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>',
    chv: '<path d="M6 9l6 6 6-6"/>',
    chvL: '<path d="M15 18l-6-6 6-6"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/>',
    moon: '<path d="M21 13A9 9 0 1111 3a7 7 0 0010 10z"/>',
    on: '<path d="M11 5L6 9H2v6h4l5 4zM15 9a4 4 0 010 6"/>',
    off: '<path d="M11 5L6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6"/>',
    an: '<circle cx="12" cy="5" r="2"/><path d="M12 7v13M6 12h12M5 16c0 3 3 4 7 4s7-1 7-4"/>',
    tri: '<path d="M12 3l10 18H2zM12 10v5M12 18h.01"/>',
    lay: '<path d="M12 2l10 5-10 5L2 7zM2 17l10 5 10-5M2 12l10 5 10-5"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 01-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 010-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 014 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 010 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
    life: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M5.6 5.6l3.5 3.5M14.9 14.9l3.5 3.5M18.4 5.6l-3.5 3.5M9.1 14.9l-3.5 3.5"/>',
    head: '<path d="M3 14v-2a9 9 0 0118 0v2M21 15a2 2 0 01-2 2h-1v-5h3zM3 15a2 2 0 002 2h1v-5H3z"/>',
    cmp: '<circle cx="12" cy="12" r="9"/><path d="M16 8l-2 6-6 2 2-6z"/>',
    chart: '<path d="M3 3v18h18M7 14l4-4 3 3 6-6"/>',
    sms: '<path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>',
    shield: '<path d="M12 2l7 4v6c0 5-3.5 9-7 10-3.5-1-7-5-7-10V6l7-4z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0116 0"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3h-3z"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
    chk: '<path d="M20 6L9 17l-5-5"/>',
    send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
    phone: '<path d="M22 16.9v3a2 2 0 01-2.2 2A19.8 19.8 0 013.1 4.2 2 2 0 015 2h3a2 2 0 012 1.7c.1 1 .4 2 .7 2.8a2 2 0 01-.5 2.1L9 9.9a16 16 0 006 6l1.3-1.2a2 2 0 012.1-.5c.9.3 1.9.6 2.9.7a2 2 0 011.7 2z"/>',
    pin: '<path d="M12 21s-6-5.7-6-11a6 6 0 1112 0c0 5.3-6 11-6 11z"/><circle cx="12" cy="10" r="2.5"/>',
    code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
    github: '<path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 00-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0020 4.77 5.07 5.07 0 0019.91 1S18.73.65 16 2.48a13.38 13.38 0 00-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 005 4.77a5.44 5.44 0 00-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 009 18.13V22"/>',
    tw: '<path d="M12 12v9M8 21h8M12 12a2 2 0 100-4 2 2 0 000 4zM7 7a7 7 0 0110 0M4.5 4.5a10.5 10.5 0 0115 0"/>',
    cloud: '<path d="M18 10h-1.3A8 8 0 109 20h9a5 5 0 000-10z"/>',
    plane: '<path d="M17.8 19.2L16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
    ban: '<circle cx="12" cy="12" r="10"/><path d="M4.93 4.93l14.14 14.14"/>',
    sim: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M9 2v4M15 2v4M9 12h6v6H9z"/>',
    linkOff: '<path d="M9 17H7A5 5 0 017 7h2m6 0h2a5 5 0 014.3 7.5M8 12h4M2 2l20 20"/>'
  };
  var I = function (k, sz) {
    return '<svg class="ic" viewBox="0 0 24 24"' + (sz ? ' style="width:' + sz + 'px;height:' + sz + 'px"' : '') + '>' + (P[k] || P.info) + '</svg>';
  };

  /* ---------------- Live Fleet Model & Persistence ---------------- */
  function makeEmptyBuoy(row) {
    var m = (row && row.meta && typeof row.meta === 'object') ? row.meta : {};
    var id = (row && row.id) ? row.id : 'RAYKA-00';
    var nm = (row && row.name) ? row.name : id;
    var pl = (row && row.location_name && row.location_name !== '—') ? row.location_name : '';
    var ms = m.missionStart || new Date().toISOString().slice(0, 16);
    var me = m.missionEnd || new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 16);
    var recips = Array.isArray(m.recipients) && m.recipients.length ? m.recipients.slice() : ((row && row.relay_phone) ? [row.relay_phone] : []);
    return {
      id: id,
      part: String(id).split('-').pop(),
      ownerId: (row && row.owner_id) || '',
      name: nm,
      place: pl,
      sim: (row && row.sim_number) || m.buoySim || '',
      relay: (row && row.relay_phone) || m.relayPhone || '',
      soc: null,
      vbat: null,
      curr: null,
      ti: null,
      to: null,
      rh: null,
      rssi: null,
      sat: 0,
      spd: '—',
      lat: (row && row.lat && row.lon && (row.lat !== 0 || row.lon !== 0)) ? row.lat : null,
      lon: (row && row.lat && row.lon && (row.lat !== 0 || row.lon !== 0)) ? row.lon : null,
      gsm: 0,
      gps: 0,
      hasData: !!(m.status === 'has_data'),
      lastUpdate: null,
      lastTelTs: 0,
      msStart: ms,
      msEnd: me,
      day: calcMissionDay(ms, me),
      pairStatus: (row && row.pair_status) || 'connected',
      pairError: (row && row.pair_error) || null,
      robotW: m.robotWeightKg != null ? m.robotWeightKg : null,
      ancLen: m.anchorLengthM != null ? m.anchorLengthM : null,
      ancW: m.anchorWeightKg != null ? m.anchorWeightKg : null,
      batCap: m.powerCapacityMah != null ? m.powerCapacityMah : null,
      powerPerSendMah: m.powerPerSendMah != null ? m.powerPerSendMah : 3,
      powerStandbyMa: m.powerStandbyMa != null ? m.powerStandbyMa : 0,
      powerStartAt: m.powerStartAt || null,
      missionOn: m.missionOn !== false,
      intervalSec: m.intervalSeconds || 900,
      recipients: recips,
      mainIdx: m.mainIdx || 0,
      sw: {
        sp: typeof m.robot === 'boolean' ? m.robot : true,
        sr: typeof m.rs485 === 'boolean' ? m.rs485 : true,
        sd: typeof m.display === 'boolean' ? m.display : true,
        swf: typeof m.wifi === 'boolean' ? m.wifi : false
      },
      fan: (m.fan && typeof m.fan === 'object') ? Object.assign({ m: 0, a: 1, p: 60, l: 2, on: 0 }, m.fan) : { m: 0, a: 1, p: 60, l: 2, on: 0 },
      meta: m
    };
  }

  function calcMissionDay(msIso, meIso) {
    var s = msIso ? Date.parse(msIso) : Date.now();
    var e = meIso ? Date.parse(meIso) : (s + 14 * 864e5);
    if (!isFinite(s) || !isFinite(e) || e <= s) return 0;
    var pct = Math.max(0, Math.min(1, (Date.now() - s) / (e - s)));
    return Math.round(pct * 14);
  }

  var buoys = (S.loadOfflineSnapshot && S.loadOfflineSnapshot().buoys && S.loadOfflineSnapshot().buoys.length)
    ? S.loadOfflineSnapshot().buoys.map(function (b) { return Object.assign(makeEmptyBuoy({ id: b.id, name: b.name, location_name: b.place, sim_number: b.sim, relay_phone: b.relay, pair_status: b.pairStatus, meta: b.meta || {} }), b); })
    : [];
  if (buoys.length) {
    activeBuoyId = buoys[0].id; pendingBuoyId = buoys[0].id; detailBuoyId = buoys[0].id;
  }

  function bName(b) { return (b && (b.name || (b.names && (b.names[lang] || b.names.fa)) || b.id)) || '—'; }
  function bPlace(b) { return (b && (b.place || (b.places && (b.places[lang] || b.places.fa)))) || '—'; }

  var guestLog = (S.loadOfflineSnapshot && Array.isArray(S.loadOfflineSnapshot().guests)) ? S.loadOfflineSnapshot().guests : [];

  function fmtSmsTs(ts) {
    if (!ts) return '—';
    if (typeof ts === 'string' && !/^\d+$/.test(ts)) return ts;
    var d = new Date(Number(ts));
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString(dateLocale()) + ' ' + d.toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' });
  }
  var smsOutbox = S.getOutbox ? S.getOutbox() : [];
  var smsInbox = S.getInbox ? S.getInbox() : [];

  function curB() { return buoys.find(function (b) { return b.id === activeBuoyId; }) || buoys[0] || null; }
  function detB() { return buoys.find(function (b) { return b.id === detailBuoyId; }) || curB(); }
  function persistBuoySnapshot() {
    if (!S.saveOfflineSnapshot) return;
    S.saveOfflineSnapshot({ buoys: buoys, guests: guestLog, ownerUid: currentUser ? (currentUser.hostUid || currentUser.uid) : '' });
  }

  /* Battery Color Progression (0%: Black -> Red -> Orange -> Yellow -> Green: 100%) */
  function socToColor(soc) {
    if (soc === null || soc === undefined || Number.isNaN(Number(soc))) return '#64748b';
    var stops = [
      { t: 0, c: [17, 17, 17] },
      { t: 8, c: [120, 24, 24] },
      { t: 20, c: [239, 68, 68] },
      { t: 42, c: [249, 115, 22] },
      { t: 65, c: [234, 179, 8] },
      { t: 82, c: [132, 204, 22] },
      { t: 100, c: [16, 185, 129] }
    ];
    var cl = Math.max(0, Math.min(100, Number(soc)));
    var lo = stops[0], hi = stops[stops.length - 1];
    for (var i = 0; i < stops.length - 1; i++) {
      if (cl >= stops[i].t && cl <= stops[i + 1].t) { lo = stops[i]; hi = stops[i + 1]; break; }
    }
    var ratio = (cl - lo.t) / ((hi.t - lo.t) || 1);
    var rgb = lo.c.map(function (v, idx) { return Math.round(v + (hi.c[idx] - v) * ratio); });
    return 'rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')';
  }

  /* ---------------- Audio, Haptic & Toasts ---------------- */
  function tone(f, d, g, force) {
    if (!sound && !force) return;
    try {
      au = au || new (window.AudioContext || window.webkitAudioContext)();
      if (au.state === 'suspended') au.resume();
      var o = au.createOscillator(), a = au.createGain(), n = au.currentTime;
      o.type = 'sine'; o.frequency.value = f;
      a.gain.setValueAtTime(0, n); a.gain.linearRampToValueAtTime(g || 0.05, n + 0.02);
      a.gain.exponentialRampToValueAtTime(0.0001, n + (d || 0.22));
      o.connect(a); a.connect(au.destination); o.start(n); o.stop(n + (d || 0.22) + 0.04);
    } catch (e) {}
  }
  function isIOS() {
    return /iP(hone|ad|od)/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  var iosHapticLbl = null;
  function iosTap() {
    try {
      if (!iosHapticLbl) {
        iosHapticLbl = document.createElement('label');
        iosHapticLbl.setAttribute('aria-hidden', 'true');
        iosHapticLbl.style.cssText = 'position:fixed;left:-120px;top:-120px;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden';
        var sw = document.createElement('input');
        sw.type = 'checkbox'; sw.setAttribute('switch', ''); sw.tabIndex = -1; sw.setAttribute('aria-hidden', 'true');
        iosHapticLbl.addEventListener('click', function (ev) { ev.stopPropagation(); }, false);
        sw.addEventListener('click', function (ev) { ev.stopPropagation(); }, false);
        iosHapticLbl.appendChild(sw);
        document.body.appendChild(iosHapticLbl);
      }
      iosHapticLbl.click();
      return true;
    } catch (e) { return false; }
  }
  function haptic(pattern) {
    if (!vibe) return false;
    try { if (typeof navigator.vibrate === 'function' && !isIOS()) { navigator.vibrate(pattern || 15); return true; } } catch (e) {}
    if (isIOS()) {
      var n = Array.isArray(pattern) ? Math.min(3, Math.ceil(pattern.length / 2)) : 1;
      iosTap();
      if (n > 1) setTimeout(iosTap, 90);
      if (n > 2) setTimeout(iosTap, 190);
      return true;
    }
    return false;
  }
  window.triggerHaptic = haptic;

  window.toast = function (m, t) {
    var c = $('ts'), e = document.createElement('div');
    e.className = 'nt2 ' + (t || 'ok');
    e.innerHTML = '<div class="hi">' + I(t === 'err' ? 'tri' : t === 'info' ? 'info' : 'chk') + '</div><span>' + esc(m) + '</span>';
    c.prepend(e);
    requestAnimationFrame(function () { e.classList.add('s'); });
    tone(t === 'err' ? 330 : 760, 0.26);
    if (t !== 'err') setTimeout(function () { tone(1140, 0.34); }, 90);
    var rm = function () { e.classList.remove('s'); setTimeout(function () { e.remove(); }, 420); };
    e.onclick = rm; setTimeout(rm, 3200);
    while (c.children.length > 2) c.lastChild.remove();
  };
  window.toastKey = function (k, kind, vars) { toast(T(k, vars), kind); };
  window.copyText = function (txt) { try { if (navigator.clipboard) navigator.clipboard.writeText(txt); } catch (e) {} };

  /* ---------------- Theme, Language & Power Saving ---------------- */
  function syncThemeUI() {
    var isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-bs-theme', theme);
    if ($('authThemeBtn')) $('authThemeBtn').innerHTML = I(isDark ? 'sun' : 'moon', 15) + ' <span>' + T(isDark ? 'themeLightBtn' : 'themeDarkBtn') + '</span>';
    if ($('thm')) $('thm').innerHTML = I(isDark ? 'sun' : 'moon', 15) + ' <span>' + T(isDark ? 'themeLightBtn' : 'themeDarkBtn') + '</span>';
    if ($('snd')) $('snd').innerHTML = I(sound ? 'on' : 'off', 15) + ' <span>' + T(sound ? 'soundOnBtn' : 'soundOffBtn') + '</span>';
    if ($('btnThmDark')) $('btnThmDark').classList.toggle('on', isDark);
    if ($('btnThmLight')) $('btnThmLight').classList.toggle('on', !isDark);
    if ($('liteStateLbl')) $('liteStateLbl').textContent = T(lite ? 'perfLite' : 'perfNormal');
  }
  window.setTheme = function (t) {
    theme = t; syncThemeUI(); tone(t === 'dark' ? 440 : 840, 0.16);
    if (curSection === 'buoy-detail') { seriesCache.key = ''; renderDetailAll(); }
  };
  window.toggleSound = function () { sound = !sound; if ($('swSound')) $('swSound').classList.toggle('on', sound); syncThemeUI(); tone(700, 0.14); };
  window.toggleVibe = function () { vibe = !vibe; if ($('swVibe')) $('swVibe').classList.toggle('on', vibe); haptic(25); };
  window.toggleLite = function () {
    lite = !lite;
    document.body.classList.toggle('sx-lite', lite);
    if ($('swLite')) $('swLite').classList.toggle('on', lite);
    syncThemeUI();
    toastKey(lite ? 'liteOn' : 'liteOff', 'info');
  };

  window.setLang = function (l) {
    lang = I18N[l] ? l : 'fa';
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
    document.title = T('pageTitle');
    if ($('langSelect')) $('langSelect').value = lang;
    [].forEach.call(document.querySelectorAll('[data-i18n]'), function (el) {
      el.textContent = T(el.getAttribute('data-i18n'));
    });
    [].forEach.call(document.querySelectorAll('[data-i18n-ph]'), function (el) {
      el.placeholder = T(el.getAttribute('data-i18n-ph'));
    });
    mountIcons();
    syncThemeUI();
    [].forEach.call(document.querySelectorAll('.fan .hp'), function (b) { b.innerHTML = T('helpBtn'); });
    if ($('oc')) { $('oc').title = T('oceanTitle'); $('oc').setAttribute('aria-label', T('oceanTitle')); }
    if ($('sxReadFab')) $('sxReadFab').setAttribute('aria-label', T('fabRead'));
    if ($('lo')) $('lo').setAttribute('aria-label', lang === 'en' ? 'Logout' : lang === 'ar' ? 'تسجيل الخروج' : 'خروج');
    renderSmsSetupSteps();
    mountIosFilmPlayer('smsInlineFilm');
    if ($('appShell').style.display !== 'none') {
      $('userRoleBadge').textContent = T(role === 'host' ? 'roleHostLabel' : 'roleGuestLabel');
      setConnMode(connMode);
      applyBuoy(activeBuoyId);
      renderFleet();
      renderSupport();
      renderGuestTable();
      renderSmsLists();
      updIntPreview();
      if (curSection === 'buoy-detail') renderDetailPage();
      lastClkSec = -1; tickClk(true);
    }
  };

  function renderSmsSetupSteps() {
    var el = $('smsStepsList'); if (!el) return;
    var items = lang === 'en' ? [
      '1) Open Apple Shortcuts -> switch to the Automation tab at the bottom -> tap + (top or bottom).',
      '2) Choose Create Personal Automation (or tap Automation below Search), scroll to Communication, and select Message (green icon).',
      '3) In "When": tap the blue word Sender and switch it from contact to Message (so any buoy SIM works).',
      '4) Open "where" / Message Contains and type RAYKA: in UPPERCASE letters with the colon (zero spaces).',
      '5) Select Run Immediately (or turn OFF Ask/Confirm Before Run) so messages run automatically without prompts, then tap Next.',
      '6) Tap New Blank Automation -> search for Run -> choose Run Shortcut.',
      '7) Tap the faint blue word Shortcut inside the action and pick SAYRA-SMS from your list.',
      '8) Expand the little arrow next to SAYRA-SMS -> tap Choose Variable next to Input -> select Shortcut Input (or Message).',
      '9) Tap Done and verify the Automation toggle stays ON (green). Now 1 to 100+ buoys forward automatically!'
    ] : lang === 'ar' ? [
      '١) افتح تطبيق Shortcuts في آيفون ← انتقل إلى تبويب Automation أسفل الشاشة ← اضغط علامة +.',
      '٢) اختر Create Personal Automation ← انتقل إلى Communication واختر Message (الأيقونة الخضراء).',
      '٣) في قسم When: اضغط كلمة Sender الزرقاء وحوّلها من جهة اتصال إلى Message (لتستقبل من أي عوامة).',
      '٤) افتح خيار contains واكتب كلمة RAYKA: بحروف إنجليزية كبيرة مع النقطتين وبدون فراغ.',
      '٥) اختر Run Immediately وأوقف Ask Before Run ليعمل تلقائياً بدون تأكيد، ثم اضغط Next.',
      '٦) اضغط New Blank Automation ← ابحث عن Run واختر Run Shortcut.',
      '٧) اضغط كلمة Shortcut في الإجراء واختر SAYRA-SMS من القائمة.',
      '٨) افتح السهم الصغير بجانب SAYRA-SMS ← مقابل Input اضغط Choose Variable واختر Shortcut Input (أو Message).',
      '٩) اضغط Done وتأكد أن Automation مفعّل. بذلك ستصل جميع رسائل العوامات تلقائياً للوحة!'
    ] : [
      '۱) در آیفون وارد اپ Shortcuts شوید ← پایین صفحه تب Automation را بزنید ← علامت + بالا یا پایین را انتخاب کنید.',
      '۲) گزینه Create Personal Automation (یا دکمه Automation زیر نوار جستجو) را بزنید ← اسکرول کرده در بخش Communication گزینه Message (آیکون سبز) را انتخاب کنید.',
      '۳) در ردیف When: روی کلمهٔ آبیِ Sender بزنید و آن را از مخاطب به Message تغییر دهید تا برای هر تعداد سیم‌کارت بویه (۱ تا ۱۰۰+) کار کند.',
      '۴) بخش Message Contains / where را باز کنید و عبارت دقیق RAYKA: را با حروف بزرگ انگلیسی و دونقطه (بدون فاصله) بنویسید.',
      '۵) حتماً گزینه Run Immediately را انتخاب کنید (در iOS قدیمی‌تر تیک Ask / Confirm Before Run را خاموش کنید) تا بدون پرس‌وجو خودکار اجرا شود و سپس Next را بزنید.',
      '۶) در صفحه Actions گزینه New Blank Automation را بزنید، در کادر Search عبارت Run را جستجو کنید و Run Shortcut را انتخاب نمایید.',
      '۷) روی کلمهٔ آبی کمرنگ Shortcut در باکس اضافه‌شده لمس کنید و شورت‌کات نصب‌شده SAYRA-SMS را از لیست برگزینید.',
      '۸) فلش کوچک کنار SAYRA-SMS را باز کنید ← مقابل Input روی Choose Variable بزنید ← گزینهٔ Shortcut Input (یا Message) را انتخاب نمایید.',
      '۹) بالا دکمه Done را بزنید و مطمئن شوید سوئیچ این Automation روشن (سبز) است. تمام! از این پس هر پیامک RAYKA: از هر بویه خودکار به داشبورد منتقل می‌شود.'
    ];
    el.innerHTML = items.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
  }

  /* ---------------- Auth / Login + Real Camera QR Scanner ---------------- */
  window.selectRole = function (r) {
    role = r;
    $('roleBtnHost').classList.toggle('on', r === 'host');
    $('roleBtnGuest').classList.toggle('on', r === 'guest');
    $('hostPanel').style.display = r === 'host' ? 'block' : 'none';
    $('guestPanel').style.display = r === 'guest' ? 'flex' : 'none';
    tone(520, 0.12);
  };
  function showAuthError(msg) {
    var el = $('authErr');
    if (el) el.textContent = msg || '';
  }
  function hideAuthError() { showAuthError(''); }

  window.setHostMode = function (m) {
    $('btnModeLogin').classList.toggle('on', m === 'login');
    $('btnModeSignup').classList.toggle('on', m === 'signup');
    $('hostSubSeg').style.display = m === 'forgot' ? 'none' : 'flex';
    $('hostLoginForm').style.display = m === 'login' ? 'flex' : 'none';
    $('hostSignupForm').style.display = m === 'signup' ? 'flex' : 'none';
    $('hostForgotForm').style.display = m === 'forgot' ? 'flex' : 'none';
    hideAuthError();
    tone(500, 0.1);
  };
  window.backForgot1 = function () { $('forgotStep2').style.display = 'none'; $('forgotStep1').style.display = 'flex'; hideAuthError(); };
  window.backSignup1 = function () { $('signupStep2').style.display = 'none'; $('signupStep1').style.display = 'flex'; hideAuthError(); };
  window.toggleEye = function (inpId) { var inp = $(inpId); if (inp) inp.type = inp.type === 'password' ? 'text' : 'password'; };

  window.hostLoginSubmit = async function () {
    var email = (($('hostEmail') && $('hostEmail').value) || '').trim().toLowerCase();
    var pass = (($('hostPass') && $('hostPass').value) || '');
    hideAuthError();
    if (!email || !pass) { showAuthError(T('errFillAllFields')); return; }

    if (navigator.onLine === false || !S.sb || !S.ready) {
      var off = S.tryOfflineLogin ? S.tryOfflineLogin(email, pass) : { ok: false };
      if (!off.ok) { showAuthError(off.reason === 'bad_creds' ? T('errBadCreds') : T('errNet')); return; }
      currentUser = off.user;
      connMode = connMode === 'online' ? 'sms' : connMode;
      enterApp();
      return;
    }

    var btn = $('btnHostLoginSubmit'); if (btn) btn.disabled = true;
    try {
      var res = await S.sb.auth.signInWithPassword({ email: email, password: pass });
      if (res.error || !res.data || !res.data.user) {
        if (/fetch|network/i.test(res.error && res.error.message || '')) {
          var off2 = S.tryOfflineLogin ? S.tryOfflineLogin(email, pass) : { ok: false };
          if (off2.ok) { currentUser = off2.user; connMode = 'sms'; enterApp(); return; }
        }
        showAuthError(T('errBadCreds'));
        return;
      }
      var uid = res.data.user.id;
      var hr = await S.sb.from('hosts').select('*').eq('id', uid).maybeSingle();
      var row = hr.data;
      if (hr.error || !row) { showAuthError(T('errBadCreds')); return; }
      currentUser = {
        role: 'host', uid: uid, username: row.username,
        email: row.email, mobile: row.mobile, referralCode: row.referral_code || row.host_code || ''
      };
      if (S.saveOfflineLogin) S.saveOfflineLogin(currentUser, pass);
      enterApp();
    } catch (e) {
      showAuthError(T('errNet'));
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  window.sendActivationCode = async function (isResend) {
    hideAuthError();
    var u, em, pw, mob;
    if (isResend && pendingSignup) {
      u = pendingSignup.username; em = pendingSignup.email; pw = pendingSignup.password; mob = pendingSignup.mobile;
    } else {
      u = ($('suUser') && $('suUser').value || '').trim();
      em = ($('suEmail') && $('suEmail').value || '').trim().toLowerCase();
      pw = ($('suPass') && $('suPass').value || '').trim();
      mob = S.cleanPhone ? S.cleanPhone(($('suMobile') && $('suMobile').value) || '') : (($('suMobile') && $('suMobile').value) || '').trim();
    }
    if (!u || !em || !pw || !mob) { showAuthError(T('errFillAllFields')); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { showAuthError(T('errBadEmail')); return; }
    if (pw.length < 6) { showAuthError(T('errWeakPassword')); return; }
    if (!S.sb || !S.ready || navigator.onLine === false) { showAuthError(T('errNet')); return; }

    pendingSignup = { username: u, email: em, password: pw, mobile: mob };
    var btn = $('btnSendSignupCode'); if (btn) btn.disabled = true;
    try {
      var r = await S.sb.auth.signInWithOtp({ email: em, options: { shouldCreateUser: true } });
      if (r.error) {
        var m = String(r.error.message || '').toLowerCase();
        showAuthError((r.error.status === 429 || m.indexOf('rate') >= 0 || m.indexOf('seconds') >= 0) ? T('errRateLimit') : T('errNet'));
        return;
      }
      $('signupStep1').style.display = 'none';
      $('signupStep2').style.display = 'flex';
      toastKey('codeResent', 'info');
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  window.confirmActivation = async function () {
    hideAuthError();
    var code = S.normDigits(($('suCode') && $('suCode').value) || '').trim().replace(/\s+/g, '');
    if (!pendingSignup || !code) { showAuthError(T('errWrongCode')); return; }
    var btn = $('btnConfirmSignup'); if (btn) btn.disabled = true;
    try {
      var v = await S.sb.auth.verifyOtp({ email: pendingSignup.email, token: code, type: 'email' });
      if (v.error || !v.data || !v.data.user) { showAuthError(T('errWrongCode')); return; }
      var uid = v.data.user.id;
      var ex = await S.sb.from('hosts').select('id').eq('id', uid).maybeSingle();
      if (ex.data) {
        await S.sb.auth.signOut();
        pendingSignup = null; backSignup1();
        showAuthError(lang === 'en' ? 'This email is already registered.' : 'این ایمیل قبلاً ثبت‌نام شده است.');
        return;
      }
      var pwRes = await S.sb.auth.updateUser({ password: pendingSignup.password });
      var samePw = pwRes.error && (pwRes.error.code === 'same_password' || /different from the old/i.test(pwRes.error.message || ''));
      if (pwRes.error && !samePw) { showAuthError(T('errWeakPassword')); return; }

      var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', row = null, dbErr = null;
      for (var attempt = 0; attempt < 5; attempt++) {
        var rc = ''; for (var k = 0; k < 6; k++) rc += chars[Math.floor(Math.random() * chars.length)];
        var ur = await S.sb.from('hosts').upsert({
          id: uid, username: pendingSignup.username, email: pendingSignup.email,
          mobile: pendingSignup.mobile, referral_code: rc
        }).select().single();
        row = ur.data; dbErr = ur.error;
        if (!dbErr || dbErr.code !== '23505') break;
      }
      if (dbErr || !row) { showAuthError(T('errNet')); return; }
      if (row.host_code && row.referral_code !== row.host_code) {
        var r2 = await S.sb.from('hosts').update({ referral_code: row.host_code }).eq('id', uid).select().single();
        if (!r2.error && r2.data) row = r2.data;
      }
      currentUser = {
        role: 'host', uid: uid, username: row.username, email: row.email,
        mobile: row.mobile, referralCode: row.referral_code || row.host_code
      };
      if (S.saveOfflineLogin) S.saveOfflineLogin(currentUser, pendingSignup.password);
      pendingSignup = null;
      enterApp();
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  window.sendResetCode = async function (isResend) {
    hideAuthError();
    var em = (isResend && pendingReset) ? pendingReset.email : (($('forgotEmail') && $('forgotEmail').value) || '').trim().toLowerCase();
    if (!em) { showAuthError(T('errFillAllFields')); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { showAuthError(T('errBadEmail')); return; }
    if (!S.sb || !S.ready || navigator.onLine === false) { showAuthError(T('errNet')); return; }
    var btn = $('btnSendResetCode'); if (btn) btn.disabled = true;
    try {
      var r = await S.sb.auth.signInWithOtp({ email: em, options: { shouldCreateUser: false } });
      if (r.error) {
        var m = String(r.error.message || '').toLowerCase();
        showAuthError((r.error.status === 429 || m.indexOf('rate') >= 0) ? T('errRateLimit') : T('errBadCreds'));
        return;
      }
      pendingReset = { email: em };
      $('forgotStep1').style.display = 'none';
      $('forgotStep2').style.display = 'flex';
      toastKey('codeResent', 'info');
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  window.confirmReset = async function () {
    hideAuthError();
    var code = S.normDigits(($('resetCode') && $('resetCode').value) || '').trim().replace(/\s+/g, '');
    var pw = (($('resetPass') && $('resetPass').value) || '').trim();
    if (!pendingReset || !code) { showAuthError(T('errWrongCode')); return; }
    if (pw.length < 6) { showAuthError(T('errWeakPassword')); return; }
    var btn = $('btnConfirmReset'); if (btn) btn.disabled = true;
    try {
      var v = await S.sb.auth.verifyOtp({ email: pendingReset.email, token: code, type: 'email' });
      if (v.error || !v.data || !v.data.user) { showAuthError(T('errWrongCode')); return; }
      var u = await S.sb.auth.updateUser({ password: pw });
      var samePw = u.error && (u.error.code === 'same_password' || /different from the old/i.test(u.error.message || ''));
      if (u.error && !samePw) { showAuthError(T('errNet')); return; }
      await S.sb.auth.signOut();
      var em = pendingReset.email; pendingReset = null;
      setHostMode('login');
      if ($('hostEmail')) $('hostEmail').value = em;
      if ($('hostPass')) $('hostPass').value = '';
      toastKey('saved');
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  window.guestLoginSubmit = async function () {
    hideAuthError();
    var un = (($('guestUser') && $('guestUser').value) || '').trim();
    var mob = S.cleanPhone ? S.cleanPhone(($('guestMobile') && $('guestMobile').value) || '') : (($('guestMobile') && $('guestMobile').value) || '').trim();
    var ref = (($('guestRef') && $('guestRef').value) || '').trim();
    if (!un || !mob || !ref) { showAuthError(T('errFillAllFields')); return; }
    if (!S.sb || !S.ready || navigator.onLine === false) { showAuthError(T('errNet')); return; }
    var btn = $('btnGuestLoginSubmit'); if (btn) btn.disabled = true;
    try {
      var fh = await S.sb.rpc('find_host_by_referral', { p_mobile: mob, p_referral: ref });
      if (fh.error || !fh.data || !fh.data.length) { showAuthError(T('errHostNotFound')); return; }
      var host = fh.data[0];
      var an = await S.sb.auth.signInAnonymously();
      if (an.error || !an.data || !an.data.user) { showAuthError(T('errHostNotFound')); return; }
      currentUser = {
        role: 'guest', uid: an.data.user.id, username: un,
        hostUid: host.id, hostUsername: host.username, email: '', mobile: ''
      };
      startGuestSession(un, mob, ref);
      enterApp();
    } catch (e) {
      showAuthError(T('errHostNotFound'));
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  function applyQrGuestText(text) {
    var s = String(text || '').trim();
    if (!s) return false;
    var ref = '', mob = '';
    try {
      var u = new URL(s.replace(/^rayka:\/\/join/i, 'https://sayra.local/join'));
      ref = u.searchParams.get('ref') || '';
      mob = u.searchParams.get('hm') || u.searchParams.get('mobile') || '';
    } catch (e) {}
    if (!ref) {
      var mRef = s.match(/(SAYRA-[A-Z0-9-]+)/i);
      if (mRef) ref = mRef[1].toUpperCase();
    }
    if (!mob) {
      var mMob = s.match(/(?:\+?98|0)9\d{9}/);
      if (mMob) mob = mMob[0];
    }
    if (!ref && !mob) {
      try { var j = JSON.parse(s); ref = j.ref || j.referralCode || ''; mob = j.hm || j.mobile || ''; } catch (e) {}
    }
    if (!ref && !mob) return false;
    if (mob && $('guestMobile')) $('guestMobile').value = mob;
    if (ref && $('guestRef')) $('guestRef').value = ref;
    stopQrScanner();
    toastKey('scanOk');
    return true;
  }

  window.stopQrScanner = function () {
    if (qrRaf) { cancelAnimationFrame(qrRaf); qrRaf = 0; }
    qrBusy = false;
    if (qrStream) {
      try { qrStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      qrStream = null;
    }
    var v = $('qrScanVideo'); if (v) v.srcObject = null;
    closeMd('qrScanMd');
  };

  window.openQrCameraScanner = function () {
    $('qrScanMd').classList.add('s');
    var v = $('qrScanVideo'), msg = $('qrScanMsg');
    msg.textContent = T('scanSearching');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      msg.textContent = T('scanNoCam');
      return;
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then(function (stream) {
        qrStream = stream;
        v.srcObject = stream;
        return v.play();
      })
      .then(function () {
        var detector = ('BarcodeDetector' in window) ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
        var cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
        var scanFrame = function () {
          if (!qrStream) return;
          if (v.readyState >= 2 && !qrBusy) {
            qrBusy = true;
            var checkText = function (txt) {
              qrBusy = false;
              if (txt && !applyQrGuestText(txt)) msg.textContent = T('scanBadQr');
            };
            if (detector) {
              detector.detect(v).then(function (res) {
                checkText(res && res[0] && res[0].rawValue);
              }).catch(function () { qrBusy = false; });
            } else if (typeof window.jsQR === 'function') {
              var w = 480, h = Math.round(w * (v.videoHeight || 360) / (v.videoWidth || 480)) || 360;
              cv.width = w; cv.height = h; cx.drawImage(v, 0, 0, w, h);
              var img = cx.getImageData(0, 0, w, h);
              var code = window.jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' });
              checkText(code && code.data);
            } else {
              qrBusy = false;
            }
          }
          qrRaf = requestAnimationFrame(scanFrame);
        };
        qrRaf = requestAnimationFrame(scanFrame);
      })
      .catch(function () { msg.textContent = T('scanNoCam'); });
  };

  window.decodeQrFromFile = function (inp) {
    var f = inp && inp.files && inp.files[0]; if (!f) return;
    var url = URL.createObjectURL(f), im = new Image();
    im.onload = function () {
      var cv = document.createElement('canvas');
      cv.width = im.width; cv.height = im.height;
      var cx = cv.getContext('2d', { willReadFrequently: true });
      cx.drawImage(im, 0, 0);
      URL.revokeObjectURL(url);
      if (typeof window.jsQR === 'function') {
        var img = cx.getImageData(0, 0, cv.width, cv.height);
        var code = window.jsQR(img.data, cv.width, cv.height);
        if (!code || !applyQrGuestText(code.data)) $('qrScanMsg').textContent = T('scanBadQr');
      } else {
        $('qrScanMsg').textContent = T('scanBadQr');
      }
      inp.value = '';
    };
    im.onerror = function () { URL.revokeObjectURL(url); inp.value = ''; };
    im.src = url;
  };

  function startOceanAuto() {
    if (!oceanWantOn || oct) return;
    try {
      au = au || new (window.AudioContext || window.webkitAudioContext)();
      if (au.state === 'suspended') au.resume();
      oct = buildOcean(au, au.destination, 0.085);
      if ($('oc')) $('oc').classList.remove('off');
    } catch (e) {}
  }

  var lastWarnedBatTs = {};
  function maybeWarnLowBat(b, vbat, tsMs, notifyUser) {
    if (!b || vbat === null || vbat === undefined || !(Number(vbat) > 0)) return;
    var tier = S.batAlertTier ? S.batAlertTier(vbat) : 'none';
    if (tier !== 'low' && tier !== 'cutoff') return;
    if (!notifyUser) return;
    var stamp = String(b.id) + '@' + String(tsMs || 0);
    if (lastWarnedBatTs[b.id] === stamp) return;
    lastWarnedBatTs[b.id] = stamp;
    toast(T(tier === 'cutoff' ? 'batWarnCutoff' : 'batWarnLow') + ' (' + F(vbat, 2) + ' V)', 'err');
  }

  var locNameTried = new Set();
  async function autoNameLocation(b) {
    if (!b || !isFinite(Number(b.lat)) || !isFinite(Number(b.lon))) return;
    var cur = String(b.place || '').trim();
    var auto = !cur || cur === '—' || /^[\d.\-°NSEW, ]+$/.test(cur);
    if (!auto || locNameTried.has(b.id)) return;
    locNameTried.add(b.id);
    b.place = Math.abs(b.lat).toFixed(2) + '° ' + (b.lat >= 0 ? 'N' : 'S') + ', ' + Math.abs(b.lon).toFixed(2) + '° ' + (b.lon >= 0 ? 'E' : 'W');
    if (navigator.onLine !== false) {
      try {
        var r = await fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=' + lang + '&lat=' + b.lat + '&lon=' + b.lon);
        var j = await r.json(), a = (j && j.address) || {};
        var nm = a.city || a.town || a.village || a.county || a.state || a.state_district;
        if (nm) b.place = a.country ? (nm + '، ' + a.country) : nm;
      } catch (e) {}
    }
    if (S.sb && S.ready && role === 'host' && connMode === 'online' && navigator.onLine !== false) {
      try { await S.sb.from('buoys').update({ location_name: b.place }).eq('id', b.id); } catch (e) {}
    } else if (S.markBuoyDirty && role === 'host') {
      S.markBuoyDirty(b.id, { location_name: b.place }, {});
    }
    persistBuoySnapshot();
    renderFleet();
    if (b.id === activeBuoyId) applyBuoy(b.id);
  }

  function applyTelemetryRecord(t, opts) {
    opts = opts || {};
    if (!t || !t.buoy_id) return false;
    var b = buoys.find(function (x) { return x.id === t.buoy_id; });
    if (!b) return false;
    if (b.pairStatus && b.pairStatus !== 'connected' && b.pairStatus !== 'has_data' && !opts.allowPending) return false;

    var tsMs = t.device_ts ? Date.parse(t.device_ts) : Date.now();
    if (isNaN(tsMs)) tsMs = Date.now();
    if (opts.alreadyOnServer && b.hasData && b.lastTelTs && tsMs < b.lastTelTs) return false;
    var isNewPacket = !b.lastTelTs || tsMs > b.lastTelTs;

    if (t.lat !== null && t.lat !== undefined) b.lat = Number(t.lat);
    if (t.lon !== null && t.lon !== undefined) b.lon = Number(t.lon);
    if (t.battery_voltage !== null && t.battery_voltage !== undefined) {
      b.vbat = Number(t.battery_voltage);
      b.soc = S.estimateSocFromVoltage ? S.estimateSocFromVoltage(b.vbat) : Math.max(0, Math.min(100, Math.round(((b.vbat - 6.0) / 2.0) * 100)));
    }
    if (t.temp_in !== null && t.temp_in !== undefined) b.ti = Number(t.temp_in);
    if (t.temp_ext !== null && t.temp_ext !== undefined) b.to = Number(t.temp_ext);
    if (t.hum_int !== null && t.hum_int !== undefined) b.rh = Number(t.hum_int);
    if (t.current_ma !== null && t.current_ma !== undefined) b.curr = Number(t.current_ma);
    if (t.rssi !== null && t.rssi !== undefined) { b.rssi = Number(t.rssi); b.gsm = 1; }
    if (t.sat !== null && t.sat !== undefined) { b.sat = Number(t.sat); }
    if (t.gps_fix !== null && t.gps_fix !== undefined) { b.gpsFix = t.gps_fix; b.gps = (t.gps_fix && t.gps_fix !== '0') ? 1 : b.gps; }
    else if (t.lat !== null && t.lon !== null) { b.gps = 1; }
    if (t.leak !== null && t.leak !== undefined) { b.leak = t.leak ? 'WET' : 'DRY'; }

    b.lastUpdate = t.device_ts || new Date(tsMs).toISOString();
    b.lastTelTs = Math.max(b.lastTelTs || 0, tsMs);
    b.hasData = true;
    b.meta = b.meta || {};
    if (b.meta.status !== 'has_data') {
      b.meta.status = 'has_data';
      b.pairStatus = 'has_data';
      if (role === 'host') saveBuoyMeta(b);
    }
    if (S.cacheTelemetryLocally) S.cacheTelemetryLocally(t, !!opts.alreadyOnServer);
    if (isNewPacket && t.battery_voltage !== null && t.battery_voltage !== undefined) {
      maybeWarnLowBat(b, t.battery_voltage, tsMs, !opts.silent);
    }
    if (!opts.skipLoc) autoNameLocation(b);
    persistBuoySnapshot();

    if (b.id === activeBuoyId) applyBuoy(b.id);
    if (curSection === 'buoy-detail' && b.id === detailBuoyId) renderDetailAll(false);
    renderFleet();
    return true;
  }

  function applyBuoyRowState(row) {
    if (!row || !row.id) return false;
    var b = buoys.find(function (x) { return x.id === row.id; });
    if (!b) return false;
    var dirty = (S.getDirtyMap && S.getDirtyMap()[b.id]) || null;
    var sMeta = (row.meta && typeof row.meta === 'object') ? row.meta : {};
    var sTs = Number(sMeta._metaTs || (sMeta.updatedAt ? Date.parse(sMeta.updatedAt) : 0) || 0);
    // Keep newer local offline edits until synced
    if (dirty && dirty.updatedAt && dirty.updatedAt > sTs) return false;

    if (row.name) b.name = row.name;
    if (row.location_name && row.location_name !== '—') b.place = row.location_name;
    if (row.pair_status) b.pairStatus = (row.pair_status === 'connected' && b.hasData) ? 'has_data' : row.pair_status;
    if ('pair_error' in row) b.pairError = row.pair_error || null;
    if (row.relay_phone) b.relay = row.relay_phone;
    if (row.sim_number) b.sim = row.sim_number;
    b.meta = Object.assign({}, b.meta || {}, sMeta);
    if (typeof b.meta.rs485 === 'boolean') b.sw.sr = b.meta.rs485;
    if (typeof b.meta.display === 'boolean') b.sw.sd = b.meta.display;
    if (typeof b.meta.robot === 'boolean') b.sw.sp = b.meta.robot;
    if (typeof b.meta.wifi === 'boolean') b.sw.swf = b.meta.wifi;
    if (b.meta.fan && typeof b.meta.fan === 'object') b.fan = Object.assign({}, b.fan, b.meta.fan);
    if (b.meta.intervalSeconds) b.intervalSec = Number(b.meta.intervalSeconds);
    if (b.meta.missionStart) b.msStart = String(b.meta.missionStart).slice(0, 16);
    if (b.meta.missionEnd) b.msEnd = String(b.meta.missionEnd).slice(0, 16);
    if (typeof b.meta.missionOn === 'boolean') b.missionOn = b.meta.missionOn;
    if (Array.isArray(b.meta.recipients)) b.recipients = b.meta.recipients.slice();
    if (typeof b.meta.mainIdx === 'number') b.mainIdx = b.meta.mainIdx;
    if (b.meta.robotWeightKg != null) b.robotW = b.meta.robotWeightKg;
    if (b.meta.anchorLengthM != null) b.ancLen = b.meta.anchorLengthM;
    if (b.meta.anchorWeightKg != null) b.ancW = b.meta.anchorWeightKg;
    if (b.meta.powerCapacityMah != null) b.batCap = b.meta.powerCapacityMah;
    b.day = calcMissionDay(b.msStart, b.msEnd);
    persistBuoySnapshot();
    if (b.id === activeBuoyId) applyBuoy(b.id);
    if (curSection === 'buoy-settings' && $('bsBuoySelect') && $('bsBuoySelect').value === b.id) {
      var ae = document.activeElement;
      if (!(ae && $('sec-buoy-settings').contains(ae) && (ae.tagName === 'INPUT' || ae.tagName === 'SELECT'))) loadBuoySettingsForm();
    }
    renderFleet();
    return true;
  }

  async function loadFleetFromServer() {
    if (!S.sb || !S.ready || !currentUser || navigator.onLine === false) return;
    var ownerId = currentUser.role === 'host' ? currentUser.uid : currentUser.hostUid;
    if (!ownerId) return;
    try {
      var res = await S.sb.from('buoys').select('*').eq('owner_id', ownerId);
      if (res.error || !Array.isArray(res.data)) return;
      var prevById = {};
      buoys.forEach(function (x) { prevById[x.id] = x; });
      var list = res.data;
      if (!list.length && buoys.length && connMode !== 'online') return;

      buoys = list.map(function (row) {
        var old = prevById[row.id];
        var nb = makeEmptyBuoy(row);
        if (old && old.hasData) {
          ['lat', 'lon', 'vbat', 'soc', 'ti', 'to', 'rh', 'curr', 'rssi', 'sat', 'gsm', 'gps', 'leak', 'lastUpdate', 'lastTelTs', 'hasData'].forEach(function (k) {
            if (old[k] !== null && old[k] !== undefined) nb[k] = old[k];
          });
          if (nb.pairStatus === 'connected') nb.pairStatus = 'has_data';
        }
        return nb;
      });
      if (!buoys.some(function (x) { return x.id === activeBuoyId; })) {
        activeBuoyId = buoys[0] ? buoys[0].id : null;
        pendingBuoyId = activeBuoyId;
        detailBuoyId = activeBuoyId;
      }
      persistBuoySnapshot();
      applyBuoy(activeBuoyId);
      renderFleet();
      startPairPoll();
    } catch (e) {}
  }

  async function fetchLatestTelemetryForAllBuoys() {
    if (!S.sb || !S.ready || !buoys.length || navigator.onLine === false) return;
    try {
      var ids = buoys.map(function (b) { return b.id; });
      var res = await S.sb.from('telemetry').select('*').in('buoy_id', ids)
        .order('device_ts', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false }).limit(200);
      if (res.error || !Array.isArray(res.data)) return;
      var seen = {};
      res.data.forEach(function (r) {
        if (seen[r.buoy_id]) return;
        seen[r.buoy_id] = true;
        applyTelemetryRecord(r, { alreadyOnServer: true, silent: true });
      });
    } catch (e) {}
  }

  async function syncBuoyStatesFromBackend() {
    if (!S.sb || !S.ready || !currentUser || !buoys.length || navigator.onLine === false) return;
    try {
      var ownerId = currentUser.role === 'host' ? currentUser.uid : currentUser.hostUid;
      var res = await S.sb.from('buoys').select('id,name,location_name,meta,pair_status,pair_error,relay_phone,sim_number').eq('owner_id', ownerId);
      if (!res.error && Array.isArray(res.data)) res.data.forEach(applyBuoyRowState);
    } catch (e) {}
  }

  async function loadRelayKey() {
    if (role !== 'host' || !S.sb || !S.ready || navigator.onLine === false) return;
    try {
      var res = await S.sb.rpc('get_my_relay_key');
      if (!res.error && typeof res.data === 'string' && res.data) {
        relayKeyValue = res.data;
        if (S.setRelayKeyCached) S.setRelayKeyCached(relayKeyValue);
        if ($('smsRelayKeyTxt')) $('smsRelayKeyTxt').textContent = relayKeyValue;
      }
    } catch (e) {}
  }

  async function startGuestSession(name, mobile, referral) {
    if (!S.sb || !S.ready) return;
    try {
      var r = await S.sb.rpc('guest_session_start', {
        p_mobile: mobile, p_referral: referral, p_name: name, p_user_agent: (navigator.userAgent || '').slice(0, 200)
      });
      if (!r.error && r.data) {
        guestSessionId = r.data;
        clearInterval(guestPingTimer);
        guestPingTimer = setInterval(function () { if (guestSessionId && S.sb) S.sb.rpc('guest_session_ping', { p_id: guestSessionId }); }, 60000);
      }
    } catch (e) {}
  }

  window.loadGuestSessions = async function (showToast) {
    if (role !== 'host' || !S.sb || !S.ready || navigator.onLine === false) return;
    try {
      var res = await S.sb.from('guest_sessions').select('*').order('login_at', { ascending: false }).limit(500);
      if (res.error || !Array.isArray(res.data)) return;
      guestLog = res.data;
      renderGuestTable();
      persistBuoySnapshot();
      if (showToast) toastKey('guestsRefreshed', 'info');
    } catch (e) {}
  };

  async function saveBuoyMeta(b, colPatch) {
    if (!b) return;
    b.meta = b.meta || {};
    b.meta._metaTs = Date.now();
    persistBuoySnapshot();
    if (connMode === 'sms' && smsReceiver === 'proxy' && S.sendReceiverCommand) {
      // Proxy server will also accept buoy updates when supported
    }
    if (S.sb && S.ready && role === 'host' && connMode === 'online' && navigator.onLine !== false) {
      try {
        var upd = Object.assign({ meta: b.meta }, colPatch || {});
        var r = await S.sb.from('buoys').update(upd).eq('id', b.id);
        if (!r.error) return;
      } catch (e) {}
    }
    if (S.markBuoyDirty && role === 'host') S.markBuoyDirty(b.id, colPatch || {}, b.meta);
  }

  function enterApp(r) {
    role = (currentUser && currentUser.role) || r || role || 'host';
    $('authScreen').classList.add('hidden');
    $('appShell').style.display = 'block';
    startOceanAuto();
    var isHost = role === 'host';
    $('userRoleBadge').textContent = T(isHost ? 'roleHostLabel' : 'roleGuestLabel');
    $('userRoleBadge').classList.toggle('guest', !isHost);
    [].forEach.call(document.querySelectorAll('[data-host-only="1"]'), function (el) { el.style.display = isHost ? '' : 'none'; });
    if ($('sysTabGuestsBtn')) $('sysTabGuestsBtn').style.display = isHost ? '' : 'none';
    $('ctlLockBadge').style.display = isHost ? 'none' : '';
    if ($('btnOnlineSmsRead')) $('btnOnlineSmsRead').style.display = isHost ? '' : 'none';
    if ($('refCodeTxt')) $('refCodeTxt').textContent = (currentUser && currentUser.referralCode) || '—';
    if ($('smsRelayKeyTxt')) $('smsRelayKeyTxt').textContent = relayKeyValue || '—';

    showSection('recent-data');
    setConnMode(connMode);
    initLiveMap();
    applyBuoy(activeBuoyId);
    renderFleet();
    renderSupport();
    renderGuestTable();
    renderSmsLists();
    updateFanUI();
    updWifiSms();
    if (liveMap) setTimeout(function () { liveMap.invalidateSize(); focusLiveBuoy(curB()); }, 80);
    lastClkSec = -1; tickClk(true);

    if (S.sb && S.ready && navigator.onLine !== false && !(window.__RAYKA_LOCAL)) {
      if (isHost) {
        loadRelayKey();
        if (S.SecurityService) S.SecurityService.syncFromServer(false, currentUser && currentUser.uid);
        startAlertWatch();
        if ('Notification' in window && Notification.permission === 'granted' && S.ensurePushSubscription) {
          S.ensurePushSubscription(false, role).then(updatePushStatusText);
        }
      }
      Promise.resolve(S.syncAllToCloud ? S.syncAllToCloud({ connMode: connMode, role: role }) : null)
        .then(function () { return loadFleetFromServer(); })
        .then(function () { return fetchLatestTelemetryForAllBuoys(); })
        .then(function () { return isHost ? loadGuestSessions(false) : null; });
    }
    toast(lang === 'en' ? (isHost ? 'Signed in as Host' : 'Signed in as Guest') : lang === 'ar' ? (isHost ? 'تم الدخول كمضيف' : 'تم الدخول كضيف') : (isHost ? 'با دسترسی میزبان وارد شدید' : 'با دسترسی مهمان وارد شدید'), 'info');
  }
  window.demoEnter = enterApp;

  window.appLogout = async function () {
    dr(false);
    lockAllSensitive();
    clearInterval(onlinePollTimer); onlinePollTimer = null;
    clearInterval(localPollTimer); localPollTimer = null;
    clearInterval(alertPollTimer); alertPollTimer = null;
    clearInterval(pairPollTimer); pairPollTimer = null;
    clearInterval(gsTimer); gsTimer = null;
    if (S.unsubscribeRealtime) S.unsubscribeRealtime();
    stopSirenLoop();
    try { if (S.removeThisDevicePush) await Promise.race([S.removeThisDevicePush(), new Promise(function (r) { setTimeout(r, 1200); })]); } catch (e) {}
    if (guestSessionId && S.sb) {
      var sid = guestSessionId; guestSessionId = null; clearInterval(guestPingTimer);
      try { await Promise.race([S.sb.rpc('guest_session_end', { p_id: sid }), new Promise(function (r) { setTimeout(r, 1200); })]); } catch (e) {}
    }
    if (S.sb) try { await S.sb.auth.signOut(); } catch (e) {}
    currentUser = null;
    $('appShell').style.display = 'none';
    $('authScreen').classList.remove('hidden');
    syncSmsFab();
  };
  window.demoLogout = window.appLogout;

  function lockAllSensitive(exceptSec) {
    if (exceptSec !== 'buoy-settings' && exceptSec !== 'buoy') {
      bsUnlocked = false;
      if ($('bsProtected')) $('bsProtected').classList.remove('open');
    }
    if (exceptSec !== 'guests') {
      guestsUnlocked = false;
      if ($('guestsProtected')) $('guestsProtected').classList.remove('open');
    }
    if (exceptSec !== 'relay-settings' && exceptSec !== 'smsSecrets') {
      smsSecretsUnlocked = false;
      if ($('smsSecretsProtected')) $('smsSecretsProtected').classList.remove('open');
    }
    if (exceptSec !== 'smsHistory') {
      smsHistoryUnlocked = false;
      if ($('smsHistoryProtected')) $('smsHistoryProtected').classList.remove('open');
    }
  }

  /* ---------------- Navigation & Drawer + Auto Re-Lock ---------------- */
  window.dr = function (open) { $('dr').classList.toggle('s', open); $('sc').classList.toggle('s', open); tone(open ? 580 : 420, 0.12); };

  window.showSection = function (sec) {
    if (role !== 'host' && sec !== 'recent-data' && sec !== 'buoy-detail') sec = 'recent-data';
    /* Immediate PIN/Password re-lock whenever user leaves ANY section and enters/returns */
    if (curSection !== sec) lockAllSensitive(null);
    curSection = sec;
    var mapSec = {
      'recent-data': 'sec-recent-data', 'fleet': 'sec-fleet', 'buoy-detail': 'sec-buoy-detail',
      'settings': 'sec-settings', 'buoy-settings': 'sec-buoy-settings', 'anchor-setup': 'sec-anchor',
      'relay-settings': 'sec-relay-settings', 'support': 'sec-support'
    };
    Object.keys(mapSec).forEach(function (k) {
      var el = $(mapSec[k]); if (el) el.classList.toggle('on', k === sec);
    });
    [].forEach.call(document.querySelectorAll('.nl[data-sec]'), function (btn) {
      btn.classList.toggle('on', btn.dataset.sec === sec || (sec === 'anchor-setup' && btn.dataset.sec === 'buoy-settings'));
    });
    dr(false);
    if (sec === 'recent-data' && liveMap) setTimeout(function () { liveMap.invalidateSize(); focusLiveBuoy(curB()); }, 160);
    if (sec === 'buoy-detail') renderDetailPage();
    if (sec === 'buoy-settings') loadBuoySettingsForm();
    if (sec === 'settings') updWifiSms();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  function stopOnlinePipeline() {
    clearInterval(onlinePollTimer); onlinePollTimer = null;
    if (S.unsubscribeRealtime) S.unsubscribeRealtime();
  }
  function stopLocalPolling() {
    clearInterval(localPollTimer); localPollTimer = null;
  }

  async function pollLocalNetwork() {
    if (connMode === 'esp' && S.pollNearEsp) {
      var st = await S.pollNearEsp('http://192.168.4.1');
      if (st && st.buoy_id) applyTelemetryRecord(st, { alreadyOnServer: false });
      return;
    }
    if (connMode === 'sms' && smsReceiver === 'proxy' && S.pollReceiverServer) {
      var data = await S.pollReceiverServer(localServerUrl);
      if (!data) return;
      if (Array.isArray(data)) {
        data.forEach(function (it) {
          var raw = typeof it === 'string' ? it : (it && it.sms);
          var p = raw && S.parseRaykaSms ? S.parseRaykaSms(raw, buoys) : null;
          if (p && p.telemetry) applyTelemetryRecord(p.telemetry, { alreadyOnServer: false });
        });
      } else {
        if (Array.isArray(data.buoys)) {
          data.buoys.forEach(function (row) {
            if (!buoys.some(function (x) { return x.id === row.id; })) buoys.push(makeEmptyBuoy(row));
            applyBuoyRowState(row);
          });
        }
        if (Array.isArray(data.telemetry)) {
          data.telemetry.forEach(function (row) { applyTelemetryRecord(row, { alreadyOnServer: false }); });
        }
        if (Array.isArray(data.alerts) && role === 'host') {
          alertRows = data.alerts.filter(function (a) { return !a.acked_at; });
          renderAlertOverlay();
        }
      }
      updateCloudStatusBar(true);
    }
  }

  function startTelemetryPipeline() {
    stopOnlinePipeline();
    stopLocalPolling();
    if (connMode === 'online') {
      if (S.subscribeRealtime && S.ready && navigator.onLine !== false && !(window.__RAYKA_LOCAL)) {
        S.subscribeRealtime(currentUser && currentUser.uid, {
          isHost: role === 'host',
          onTelemetry: function (row) { applyTelemetryRecord(row, { alreadyOnServer: true }); },
          onBuoy: function (row) { applyBuoyRowState(row); },
          onAlert: function () { fetchAlerts(); }
        });
      }
      onlinePollTimer = setInterval(function () {
        if (connMode !== 'online' || document.hidden || navigator.onLine === false) return;
        syncBuoyStatesFromBackend();
        fetchLatestTelemetryForAllBuoys();
        if (role === 'host' && S.syncAllToCloud) S.syncAllToCloud({ connMode: connMode, role: role });
      }, 20000);
    } else if (connMode === 'esp' || (connMode === 'sms' && smsReceiver === 'proxy')) {
      pollLocalNetwork();
      localPollTimer = setInterval(pollLocalNetwork, connMode === 'esp' ? 5000 : 2500);
    }
  }

  /* ---------------- Connection Mode & Offline SMS Read FAB ---------------- */
  function syncSmsFab() {
    var fab = $('sxReadFab'); if (!fab) return;
    var show = $('authScreen').classList.contains('hidden') && connMode === 'sms' && smsReceiver === 'self' && role === 'host';
    fab.classList.toggle('show', !!show);
  }
  window.setConnMode = function (m, rec) {
    var prevMode = connMode;
    connMode = m;
    if (rec) smsReceiver = rec;
    else if (m === 'sms' && !smsReceiver) smsReceiver = 'self';
    document.body.classList.toggle('sx-map-online', m === 'online');
    document.body.classList.toggle('sx-map-offline', m !== 'online');
    var tag = $('connTag'), txt = $('connTagTxt'), sub = $('connTagSub');
    tag.className = 'conn-tag' + (m === 'sms' ? ' sms' : m === 'esp' ? ' esp' : '');
    txt.textContent = T(m === 'online' ? 'online' : 'offline');
    sub.textContent = m === 'esp' ? T('subEsp') : m === 'sms' ? (smsReceiver === 'proxy' ? ' · Hotspot' : T('subSms')) : '';
    if ($('hdrChipTxt')) $('hdrChipTxt').textContent = T(m === 'online' ? 'connOnlineChip' : (m === 'esp' ? 'connEspChip' : 'connSmsChip'));
    if ($('hdrLed')) $('hdrLed').style.setProperty('--c', m === 'online' ? 'var(--gr)' : (m === 'esp' ? 'var(--bl)' : 'var(--am)'));
    if ($('btnModeOn')) $('btnModeOn').classList.toggle('on', m === 'online');
    if ($('btnModeOff')) $('btnModeOff').classList.toggle('on', m !== 'online');
    updateCloudStatusBar();
    syncSmsFab();
    startTelemetryPipeline();
    if (m === 'online' && prevMode !== 'online' && currentUser && navigator.onLine !== false && S.syncAllToCloud) {
      S.syncAllToCloud({ connMode: 'online', role: role, force: true }).then(function () {
        return loadFleetFromServer();
      }).then(function () {
        return fetchLatestTelemetryForAllBuoys();
      }).then(function () {
        if (role === 'host') fetchAlerts();
      });
    }
    if (liveMap) setTimeout(function () { liveMap.invalidateSize(); }, 80);
    if (detMap) setTimeout(function () { detMap.invalidateSize(); }, 80);
  };

  function updateCloudStatusBar(proxyActive) {
    var row = $('cloudSyncRow'), led = $('cloudSyncLed'), txt = $('cloudSyncTxt');
    if (!row || !txt) return;
    if (proxyActive && connMode === 'sms' && smsReceiver === 'proxy') {
      row.style.color = 'var(--bl)';
      if (led) led.style.setProperty('--c', 'var(--bl)');
      txt.textContent = lang === 'en' ? 'Offline · Connected to receiver hotspot' : 'آفلاین · متصل به هات‌اسپات گوشی گیرنده';
      return;
    }
    var ok = navigator.onLine !== false && connMode === 'online';
    row.style.color = ok ? 'var(--gr)' : 'var(--am)';
    if (led) led.style.setProperty('--c', ok ? 'var(--gr)' : 'var(--am)');
    txt.textContent = ok ? T('cloudOk') : T('cloudOffline');
  }
  window.dismissNetOffer = function () {
    var el = $('sxNetOffer');
    if (el) el.setAttribute('hidden', '');
  };
  window.showNetOffer = function (kind) {
    var el = $('sxNetOffer'); if (!el) return;
    var isOff = kind === 'offline';
    el.innerHTML =
      '<div class="no-tx"><b>' + esc(T(isOff ? 'netOffT' : 'netBackT')) + '</b>' + esc(T(isOff ? 'netOffQ' : 'netBackQ')) + '</div>' +
      '<div class="no-ac">' +
        '<button type="button" class="btn btn-sm btn-pri" id="netOfferYes">' + esc(T('yesBtn')) + '</button>' +
        '<button type="button" class="btn btn-sm" onclick="dismissNetOffer()">' + esc(T('noBtn')) + '</button>' +
      '</div>';
    el.removeAttribute('hidden');
    $('netOfferYes').onclick = function () {
      dismissNetOffer();
      if (isOff) openModeSheet({ reason: 'nonet' });
      else { setConnMode('online'); toastKey('backOnline'); }
    };
  };
  window.__raykaOffer = {
    offline: function () { showNetOffer('offline'); },
    online: function () { showNetOffer('online'); }
  };
  window.addEventListener('offline', function () {
    updateCloudStatusBar();
    if (connMode === 'online') showNetOffer('offline');
  });
  window.addEventListener('online', function () {
    updateCloudStatusBar();
    if (connMode !== 'online' && currentUser) showNetOffer('online');
    else {
      dismissNetOffer();
      if (currentUser && S.syncAllToCloud) {
        S.syncAllToCloud({ connMode: 'online', role: role, force: true }).then(function () {
          loadFleetFromServer();
          fetchLatestTelemetryForAllBuoys();
          if (role === 'host') fetchAlerts();
        });
      }
    }
  });
  function onResumeForeground() {
    if (document.hidden || !currentUser) return;
    if (connMode === 'online' && navigator.onLine !== false) {
      syncBuoyStatesFromBackend();
      fetchLatestTelemetryForAllBuoys();
      if (role === 'host') fetchAlerts();
      if (S.syncAllToCloud) S.syncAllToCloud({ connMode: 'online', role: role });
    } else if (connMode !== 'online') {
      pollLocalNetwork();
    }
  }
  document.addEventListener('visibilitychange', onResumeForeground);
  window.addEventListener('focus', onResumeForeground);
  window.addEventListener('pageshow', onResumeForeground);

  /* ---------------- Home Dashboard Rendering ---------------- */
  function setPill(id, ok, val, barsN) {
    var e = $(id); if (!e) return;
    e.dataset.st = ok ? 'ok' : 'wait';
    var v = e.querySelector('.val'); if (v) v.textContent = val || '';
    if (barsN !== undefined) {
      [].forEach.call(e.querySelectorAll('.bars i'), function (b, idx) { b.classList.toggle('on', idx < barsN); });
    }
  }
  function spark(id, seed, col) {
    var el = $(id); if (!el) return;
    if (el.dataset.seed === String(seed)) return;
    el.dataset.seed = String(seed);
    var p = [], y = 15;
    for (var i = 0; i <= 24; i++) {
      y += Math.sin(i * 0.7 + seed) * 3.2 + Math.cos(i * 1.5 + seed * 2) * 2;
      y = Math.max(4, Math.min(26, y));
      p.push((i * 5) + ' ' + y.toFixed(1));
    }
    el.innerHTML = '<path d="M' + p.join(' L') + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linecap="round"/>';
  }
  function fmtIsoDate(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
    return d.toLocaleDateString(dateLocale());
  }

  window.applyBuoy = function (id) {
    if (id) { activeBuoyId = id; pendingBuoyId = id; detailBuoyId = id; }
    var b = curB();
    if (!b) {
      $('cb').textContent = T('buoyPrefix') + ': —';
      $('ibn').textContent = '—'; $('ibf').style.width = '0%'; $('ib').title = '—';
      setPill('bgsm', 0, '—', 0); setPill('bgps', 0, '—'); setPill('bcore', 0, '');
      $('valBat').textContent = '—';
      if ($('valBatPct')) $('valBatPct').textContent = '—';
      if ($('batWarnPill')) $('batWarnPill').style.display = 'none';
      $('valBatStatus').textContent = T('stDisconnected');
      $('qb').innerHTML = I('an', 15) + '<span>—</span>';
      $('mn2').innerHTML = '';
      syncCommandLockState();
      return;
    }
    var hasBat = b.vbat !== null && b.vbat !== undefined && isFinite(Number(b.vbat));
    var soc = hasBat ? (b.soc != null ? b.soc : S.estimateSocFromVoltage(b.vbat)) : null;
    $('cb').textContent = T('buoyPrefix') + ': ' + b.id + ' (' + bName(b) + ')';
    // Island Battery (%)
    $('ibn').textContent = soc != null ? (F(soc) + (lang === 'en' ? '%' : '٪')) : '—';
    $('ibf').style.width = (soc != null ? soc : 0) + '%';
    $('ib').title = hasBat ? (F(b.vbat, 2) + ' V') : '—';
    // Top Pills
    var hasRssi = b.rssi !== null && b.rssi !== undefined && isFinite(Number(b.rssi));
    var bars = !hasRssi ? 0 : (b.rssi > -75 ? 4 : b.rssi > -88 ? 3 : b.rssi > -98 ? 2 : 1);
    setPill('bgsm', b.gsm, hasRssi ? (b.rssi + '') : '—', b.gsm ? bars : 0);
    setPill('bgps', b.gps, b.gps && b.sat ? F(b.sat) : '—');
    setPill('bcore', b.hasData ? 1 : 0, '');
    // Battery Card (6.0-8.0V scale + 5.8-6.0V alert + <5.8V ESP32 cutoff)
    $('valBat').textContent = hasBat ? F(b.vbat, 2) : '—';
    var bCol = soc != null ? socToColor(soc) : '#64748b';
    var bTailCol = soc != null ? socToColor(Math.max(0, soc - 22)) : '#64748b';
    var bGrad = $('batGrad');
    if (bGrad && bGrad.children.length >= 2 && soc != null) {
      bGrad.children[0].setAttribute('stop-color', bTailCol);
      for (var gs = 1; gs < bGrad.children.length - 1; gs++) {
        bGrad.children[gs].setAttribute('stop-color', socToColor(Math.max(0, soc - (bGrad.children.length - 1 - gs) * 6)));
      }
      bGrad.children[bGrad.children.length - 1].setAttribute('stop-color', bCol);
    }
    var vPct = soc != null ? Math.max(0.02, Math.min(1, soc / 100)) : 0.01;
    var bArc = $('batArc');
    bArc.style.strokeDashoffset = (188.5 * (1 - vPct)).toFixed(1);
    bArc.setAttribute('stroke', (soc != null && soc <= 12) ? bCol : 'url(#batGrad)');
    bArc.style.filter = 'drop-shadow(0 0 6px ' + bCol + ')';
    $('valBatStatus').textContent = T((hasBat && b.vbat > 0) ? 'stConnected' : 'stDisconnected');
    $('valBatStatus').style.color = bCol;
    if ($('valBatPct')) $('valBatPct').textContent = soc != null ? (F(soc) + (lang === 'en' ? '%' : '٪')) : '—';
    bArc.closest('.c').style.setProperty('--c', bCol);

    var warnPill = $('batWarnPill');
    if (warnPill) {
      var tier = hasBat && S.batAlertTier ? S.batAlertTier(b.vbat) : 'none';
      if (tier === 'low' || tier === 'cutoff') {
        warnPill.style.display = 'block';
        warnPill.className = 'bat-warn-pill ' + tier;
        warnPill.textContent = T(tier === 'cutoff' ? 'batWarnCutoff' : 'batWarnLow');
      } else {
        warnPill.style.display = 'none';
      }
    }

    // Mission (with start/end dates & remaining hours)
    b.day = calcMissionDay(b.msStart, b.msEnd);
    $('mrv').style.strokeDashoffset = (251.3 * (1 - b.day / 14)).toFixed(1);
    $('mdn').textContent = F(b.day);
    $('valMisState').textContent = T(b.missionOn ? (b.day >= 14 ? 'misDone' : 'misRunning') : 'misStopped');
    $('misStartVal').textContent = fmtIsoDate(b.msStart);
    $('misEndVal').textContent = fmtIsoDate(b.msEnd);
    var msEndMs = b.msEnd ? Date.parse(b.msEnd) : Date.now();
    var leftHrs = b.missionOn && isFinite(msEndMs) ? Math.max(0, Math.round((msEndMs - Date.now()) / 3600000)) : 0;
    $('misLeftHrs').textContent = F(leftHrs) + ' ' + T('hourUnit');

    // GSM
    var gPc = hasRssi ? Math.max(0.08, Math.min(1, (b.rssi + 110) / 55)) : 0.04;
    $('gav').style.strokeDashoffset = (188.5 * (1 - gPc)).toFixed(1);
    $('valRssiArc').textContent = hasRssi ? (b.rssi + ' dBm') : '—';
    $('rssi').textContent = hasRssi ? (b.rssi + ' dBm') : '—';
    $('gsmInlineInd').closest('.c').style.setProperty('--c', b.gsm ? 'var(--gr)' : 'var(--am)');
    [].forEach.call($('gsmInlineInd').querySelectorAll('i'), function (el, idx) { el.classList.toggle('on', idx < bars); });

    // GPS
    $('gpsInlineInd').closest('.c').style.setProperty('--c', b.gps ? 'var(--gr)' : 'var(--am)');
    $('sdt').innerHTML = Array.apply(null, Array(12)).map(function (_, k) {
      return '<i class="' + (k < (b.sat || 0) ? 'on' : '') + '"></i>';
    }).join('');
    $('sat').textContent = (b.gps && b.sat) ? F(b.sat) : '—';
    $('spd').textContent = b.spd || '—';
    $('valCoords').textContent = (b.lat != null && b.lon != null) ? (Number(b.lat).toFixed(4) + '° N, ' + Number(b.lon).toFixed(4) + '° E') : '—';

    // Temps
    $('ti').textContent = b.ti != null ? F(b.ti, 1) : '—';
    $('rh').textContent = b.rh != null ? F(b.rh) : '—';
    $('to2').textContent = b.to != null ? F(b.to, 1) : '—';
    $('tbi').style.width = (b.ti != null ? Math.min(100, Math.max(0, b.ti / 60 * 100)) : 0) + '%';
    $('rbi').style.width = (b.rh != null ? Math.min(100, Math.max(0, b.rh)) : 0) + '%';
    $('tbo').style.width = (b.to != null ? Math.min(100, Math.max(0, b.to / 45 * 100)) : 0) + '%';
    var idx = buoys.indexOf(b);
    spark('spi', idx * 2 + 1, 'var(--rd)');
    spark('spo', idx * 2 + 3, 'var(--bl)');

    // Controls + Master Buoy Power Off Lock
    ['sp', 'sr', 'sd', 'swf'].forEach(function (k) {
      var btn = $(k), on = !!(b.sw && b.sw[k]);
      if (btn) { btn.classList.toggle('on', on); btn.closest('.sr').classList.toggle('is-on', on); }
    });
    syncCommandLockState();
    $('qb').innerHTML = I('an', 15) + '<span>' + esc(bName(b)) + '</span>';
    $('mn2').innerHTML = buoys.map(function (x) {
      return '<button type="button" class="' + (x.id === b.id ? 'on' : '') + '" onclick="applyBuoy(\'' + x.id + '\'); $(\'mn2\').classList.remove(\'s\')"><span>' + esc(bName(x)) + '</span><small class="ltr" style="color:var(--mu)">' + esc(x.part) + '</small></button>';
    }).join('');
    updateFanUI();
    updateLiveMarkers();
    focusLiveBuoy(b);
  };

  function syncCommandLockState() {
    var b = curB(), isHost = role === 'host', poweredOn = !!(b && b.sw && b.sw.sp);
    var allowCmds = !!b && isHost && poweredOn;
    if ($('sp')) $('sp').disabled = !b || !isHost;
    ['sr', 'sd', 'swf', 'btnTelem'].forEach(function (id) {
      var el = $(id); if (!el) return;
      el.disabled = !allowCmds;
      var row = el.closest('.sr');
      if (row) row.classList.toggle('cmd-off', !allowCmds);
    });
    if ($('srRowSp')) $('srRowSp').classList.toggle('cmd-off', !b || !isHost);
    if ($('buoyOffNotice')) $('buoyOffNotice').style.display = (b && isHost && !poweredOn) ? 'block' : 'none';
    var fanCard = document.querySelector('.L > .fan');
    if (fanCard) fanCard.classList.toggle('cmd-off', !allowCmds);
    ['fpw', 'fas', 'frg'].forEach(function (id) { if ($(id)) $(id).disabled = !allowCmds; });
    [].forEach.call(document.querySelectorAll('#fseg button, #fm [data-l]'), function (btn) { btn.disabled = !allowCmds; });
  }

  /* ---------------- Live Leaflet Map ---------------- */
  function initLiveMap() {
    if (liveMap || typeof L === 'undefined') return;
    liveMap = L.map('gpsMap', { scrollWheelZoom: false }).setView([27.8, 54.0], 6);
    liveTile = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(liveMap);
    updateLiveMarkers();
  }
  function popupHtml(b) {
    var col = socToColor(b.soc);
    return '<div class="sx-pop">' +
      '<div class="sx-pop-head"><span>' + esc(bPlace(b)) + '</span></div>' +
      '<div class="sx-pop-title">' +
        '<span class="sx-pop-dot" style="background:' + col + '"><i class="fa-solid fa-anchor"></i></span>' +
        '<div><div style="font-weight:800;font-size:.82rem">' + esc(bName(b)) + '</div><div class="ltr" style="font-size:.62rem;color:var(--mu)">' + esc(b.id) + '</div></div>' +
        '<button type="button" class="sx-pop-more" onclick="openBuoyDetail(\'' + esc(b.id) + '\')">' + T('moreInfo') + '</button>' +
      '</div>' +
      '<div class="sx-pop-grid">' +
        '<div class="sx-pop-tile"><small>' + T('batTitle') + '</small><b>' + (b.vbat != null ? (F(b.vbat, 2) + ' V · ' + F(b.soc) + '%') : '—') + '</b></div>' +
        '<div class="sx-pop-tile"><small>' + T('tempOutLbl') + '</small><b>' + (b.to != null ? (F(b.to, 1) + ' °C') : '—') + '</b></div>' +
        '<div class="sx-pop-tile"><small>GSM</small><b>' + (b.rssi != null ? (b.rssi + ' dBm') : '—') + '</b></div>' +
        '<div class="sx-pop-tile"><small>GPS</small><b>' + (b.gps && b.sat ? F(b.sat) : '—') + '</b></div>' +
      '</div></div>';
  }
  function updateLiveMarkers() {
    if (!liveMap) return;
    Object.keys(liveMarkers).forEach(function (id) {
      if (!buoys.some(function (b) { return b.id === id; })) {
        try { liveMap.removeLayer(liveMarkers[id]); } catch (e) {}
        delete liveMarkers[id];
      }
    });
    buoys.forEach(function (b) {
      if (liveMarkers[b.id]) try { liveMap.removeLayer(liveMarkers[b.id]); } catch (e) {}
      if (!isFinite(Number(b.lat)) || !isFinite(Number(b.lon)) || (Number(b.lat) === 0 && Number(b.lon) === 0)) return;
      var col = socToColor(b.soc);
      var icon = L.divIcon({
        className: 'custom-buoy-icon' + (b.id === activeBuoyId ? ' active' : ''),
        html: '<div class="buoy-marker-circle" style="background:' + col + ';box-shadow:0 0 12px ' + col + '"><i class="fa-solid fa-anchor"></i></div>',
        iconSize: [30, 30], iconAnchor: [15, 15]
      });
      var m = L.marker([b.lat, b.lon], { icon: icon }).addTo(liveMap);
      m.bindPopup(popupHtml(b), { className: 'sx-popup', maxWidth: 270 });
      m.on('click', function () { applyBuoy(b.id); });
      liveMarkers[b.id] = m;
    });
  }
  function focusLiveBuoy(b) {
    if (!liveMap || !b || !Number.isFinite(b.lat) || !Number.isFinite(b.lon)) return;
    if (!$('sec-recent-data').classList.contains('on')) return;
    try {
      liveMap.invalidateSize();
      var sz = liveMap.getSize();
      if (!sz || sz.x < 10 || sz.y < 10) return;
      liveMap.stop();
      liveMap.setView([b.lat, b.lon], 8, { animate: false });
    } catch (e) {}
  }

  /* ---------------- Fan Control & Curve SVG ---------------- */
  function fcurve() {
    var b = curB(), S = b.fan, Tval = b.ti, p = [];
    var fn = function (t) { return S.a ? (t <= 35 ? 40 : t >= 60 ? 100 : 40 + (t - 35) / 25 * 60) : S.p; };
    var X = function (t) { return 8 + t / 70 * 264; }, Y = function (v) { return 78 - v / 100 * 68; };
    for (var t = 0; t <= 70; t += 5) p.push(X(t).toFixed(1) + ' ' + Y(fn(t)).toFixed(1));
    var d = 'M' + p.join(' L'), mx = X(Tval), my = Y(fn(Tval));
    $('fcv').innerHTML =
      '<defs><linearGradient id="fg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--aq)" stop-opacity=".35"/><stop offset="1" stop-color="var(--aq)" stop-opacity="0"/></linearGradient></defs>' +
      '<g stroke="var(--st2)" stroke-dasharray="2 5"><path d="M8 10H272M8 44H272M8 78H272"/></g>' +
      '<path d="' + d + ' L272 78 L8 78Z" fill="url(#fg)"/><path d="' + d + '" fill="none" stroke="var(--aq)" stroke-width="2.5" stroke-linecap="round"/>' +
      '<path d="M' + mx + ' 10V78" stroke="var(--am)" stroke-dasharray="3 4"/><circle cx="' + mx + '" cy="' + my + '" r="5" fill="var(--am)" stroke="var(--bg)" stroke-width="2"/>';
  }
  function updateFanUI() {
    var b = curB();
    var S = (b && b.fan) ? b.fan : { m: 0, a: 1, p: 60, l: 2, on: 0 };
    var lp = { 1: 35, 2: 65, 3: 100 }, ln = { 1: T('fanLow'), 2: T('fanMed'), 3: T('fanHigh') }, run = S.m === 1 && !!S.on;
    $('fseg').dataset.p = S.m;
    [].forEach.call($('fseg').querySelectorAll('button'), function (x) { x.classList.toggle('on', +x.dataset.m === S.m); });
    [].forEach.call($('fm').querySelectorAll('[data-l]'), function (x) { x.classList.toggle('on', +x.dataset.l === S.l); });
    $('fa').style.display = S.m ? 'none' : '';
    $('fm').style.display = S.m ? '' : 'none';
    $('fas').checked = !!S.a;
    if (b) fcurve();
    var r = $('frg'); r.value = S.p; r.disabled = !!S.a || role !== 'host' || !(b && b.sw && b.sw.sp); r.style.setProperty('--v', (S.a ? 0 : S.p) + '%');
    $('fbig').textContent = run ? ln[S.l] : (S.m ? T('fanOff') : (S.a ? T('fanAuto') : F(S.p) + (lang === 'en' ? '%' : '٪')));
    $('fst').textContent = run ? T('fanOnLbl', { pct: F(lp[S.l]) }) : (S.m ? T('fanOff') : T('fanTelemOnly'));
    $('fpw').innerHTML = I('pw') + '<span>' + T(S.on ? 'fanBtnOff' : 'fanBtnOn') + '</span>';
    $('fpw').classList.toggle('on', !!S.on);
    var ro = $('rot'); ro.classList.toggle('run', run); ro.style.setProperty('--d', (run ? 2.4 - lp[S.l] * 0.02 : 6) + 's');
  }

  /* ---------------- 5-Item Buoy Controls & Batch Queue ---------------- */
  var SW_KEYS = { sp: 'ctlPower', sr: 'ctlRs485', sd: 'ctlDisp', swf: 'ctlWifi', telem: 'ctlTelem' };
  var PEND_IDS = { sp: 'pp', sr: 'pr', sd: 'pd', swf: 'pwf' };
  var batchQ = [], bqOpen = true;

  function renderBatchQ() {
    var e = $('bq');
    if (!batchQ.length) { e.classList.remove('s'); return; }
    e.classList.add('s'); e.classList.toggle('mini', !bqOpen);
    e.innerHTML =
      '<div class="bqh"><b>' + (lang === 'en' ? 'Command Queue (' + F(batchQ.length) + ')' : lang === 'ar' ? 'قائمة الأوامر (' + F(batchQ.length) + ')' : 'صف فرمان‌های پیامکی (' + F(batchQ.length) + ')') + '</b><button type="button" class="bqc" id="bqx">' + I('chv') + '</button></div>' +
      '<div class="bql">' + batchQ.map(function (q, i) {
        return '<span class="bqp"><span>' + esc(q.label) + '</span><button type="button" data-rm="' + i + '">' + I('x', 13) + '</button></span>';
      }).join('') + '</div>' +
      '<div class="bqb"><button type="button" class="y" id="bqs">' + I('send', 15) + ' ' + T('sendBtn') + ' (' + F(batchQ.length) + ')</button><button type="button" id="bqn">' + T('cancelBtn') + '</button></div>';
  }
  function openConfirm(msg, buttons) {
    $('mm').style.whiteSpace = 'pre-line';
    $('mm').textContent = msg;
    var act = $('mdActs'); act.innerHTML = '';
    buttons.forEach(function (b) {
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn ' + (b.cls || ''); btn.textContent = b.label;
      btn.onclick = function () { $('md').classList.remove('s'); if (b.fn) b.fn(); };
      act.appendChild(btn);
    });
    $('md').classList.add('s'); tone(500, 0.14);
  }
  async function pollCommandUntilAck(cmdId, buoyId, onAck, revertFn) {
    if (!cmdId || !S.sb) return 'timeout';
    var t0 = Date.now(), maxWait = (S.isIOS && S.isIOS()) ? 900000 : 180000;
    while (Date.now() - t0 < maxWait) {
      await new Promise(function (r) { setTimeout(r, 1500); });
      if (!currentUser || connMode !== 'online' || navigator.onLine === false) return 'offline';
      try {
        var r = await S.sb.from('commands').select('status, error').eq('id', cmdId).maybeSingle();
        var d = r && r.data;
        if (!d) continue;
        if (d.status === 'acked') { onAck && onAck(); return 'acked'; }
        if (d.status === 'rejected' || d.status === 'failed') { revertFn && revertFn(); return d.status; }
        if (d.status === 'expired') { if (d.error !== 'superseded') revertFn && revertFn(); return d.error === 'superseded' ? 'superseded' : 'timeout'; }
      } catch (e) {}
    }
    return 'timeout';
  }

  function recordOutboxItem(phone, seq, body, buoyId, status) {
    if (S.addOutboxRecord) smsOutbox = S.addOutboxRecord({ phone: phone, seq: seq, body: body, buoyId: buoyId, status: status || 'wait' });
    else {
      smsOutbox.unshift({ phone: phone, seq: seq, ts: Date.now(), status: status || 'wait', buoyId: buoyId, body: body });
    }
    renderSmsLists();
  }

  async function runUnifiedCommand(b, kind, params, smsBody, applyFn, revertFn, label) {
    if (!b || role !== 'host') { revertFn && revertFn(); return 'denied'; }
    var onlineCapable = connMode === 'online' && navigator.onLine !== false && S.sb && S.ready && !(window.__RAYKA_LOCAL);
    if (onlineCapable) {
      try {
        var body = Object.assign({ buoy_id: b.id, kind: kind }, params || {});
        if (S.isIOS && S.isIOS()) body.deliver = 'client';
        var res = await S.sb.functions.invoke('buoy-command', { body: body });
        var d = res && res.data;
        if (res.error || !d || !d.ok) {
          revertFn && revertFn();
          toast((d && d.state === 'not_connected') ? T('stPendingBuoy') : T('errNet'), 'err');
          return 'error';
        }
        if (d.state === 'saved_no_sms') {
          applyFn && applyFn();
          toastKey('saved');
          return 'saved';
        }
        if (d.state === 'client_send' && d.message) {
          recordOutboxItem(d.phone || b.sim, d.seq || '', d.message, b.id, 'wait');
          if (S.openNativeSms) S.openNativeSms(d.phone || b.sim, d.message);
        } else if (d.message) {
          recordOutboxItem(d.phone || b.sim, d.seq || '', d.message, b.id, 'wait');
        }
        toastKey('cmdSentOk', 'info', { lbl: label || kind });
        var finalSt = await pollCommandUntilAck(d.command_id, b.id, function () {
          applyFn && applyFn();
          if (S.updateOutboxAck) S.updateOutboxAck(d.seq, true, b.id);
          renderSmsLists();
          toast(lang === 'en' ? 'Buoy confirmed command' : lang === 'ar' ? 'تم تأكيد الأمر من العوامة' : 'بویه تأیید کرد؛ تغییر اعمال شد.', 'ok');
        }, function () {
          if (S.updateOutboxAck) S.updateOutboxAck(d.seq, false, b.id);
          renderSmsLists();
          toast(lang === 'en' ? 'Buoy rejected command' : 'بویه فرمان را رد کرد یا منقضی شد', 'err');
        });
        return finalSt;
      } catch (e) {
        revertFn && revertFn();
        toastKey('errNet', 'err');
        return 'error';
      }
    }

    if (connMode === 'sms' && smsReceiver === 'proxy' && S.sendReceiverCommand) {
      var pr = await S.sendReceiverCommand(localServerUrl, { buoy_id: b.id, kind: kind, params: params });
      if (pr && pr.ok) {
        applyFn && applyFn();
        toastKey('cmdSentOk', 'ok', { lbl: label || kind });
        return 'acked';
      }
      revertFn && revertFn();
      toastKey('errNet', 'err');
      return 'error';
    }

    if (connMode === 'esp' && S.sendNearEspCommand) {
      var er = await S.sendNearEspCommand('http://192.168.4.1', { buoy_id: b.id, kind: kind, params: params, sms: smsBody });
      if (er && er.ok) { applyFn && applyFn(); toastKey('cmdSentOk', 'ok', { lbl: label || kind }); return 'acked'; }
    }

    // Offline SMS Self (or offline queue): stamp SEQ and open Messages directly
    var seq = S.newSeq ? S.newSeq() : String(Math.floor(10000 + Math.random() * 89999));
    var finalSms = smsBody.replace(/,SEQ=[A-Z0-9]+/i, '');
    if (!/^RAYKA:SET,/i.test(finalSms) && finalSms.indexOf('SEQ=') === -1) finalSms = finalSms + ',SEQ=' + seq;
    else if (finalSms.indexOf('SEQ=') === -1) finalSms = finalSms.replace(/^RAYKA:SET,/i, 'RAYKA:SET,SEQ=' + seq + ',');
    recordOutboxItem(b.sim, seq, finalSms, b.id, 'wait');
    if (S.openNativeSms && b.sim) S.openNativeSms(b.sim, finalSms);
    applyFn && applyFn();
    toastKey('cmdSentOk', 'ok', { lbl: label || kind });
    return 'sms_opened';
  }

  function executeSwitchCmd(k, to) {
    var b = curB(); if (!b) return;
    var p = $(PEND_IDS[k]), btn = $(k), bar = $('bar-' + k);
    if (p) p.classList.add('s');
    if (bar) bar.classList.add('run');
    btn.disabled = true; btn.classList.remove('q');
    var kind = k === 'swf' ? 'wifi' : 'switch';
    var params = k === 'sp' ? { robot: to } : k === 'sr' ? { rs485: to } : k === 'sd' ? { display: to } : { on: to };
    var part = k === 'sp' ? ('ROBOT=' + (to ? 1 : 0)) : k === 'sr' ? ('SKT=' + (to ? 1 : 0)) : k === 'sd' ? ('DISP=' + (to ? 1 : 0)) : ('WIFI=' + (to ? 1 : 0));
    var smsCmd = 'RAYKA:SET,ID=' + b.id + ',' + part;
    var metaPatch = k === 'sp' ? { robot: to } : k === 'sr' ? { rs485: to } : k === 'sd' ? { display: to } : { wifi: to };

    runUnifiedCommand(b, kind, params, smsCmd, function () {
      b.sw[k] = to;
      b.meta = Object.assign({}, b.meta || {}, metaPatch);
      saveBuoyMeta(b);
      applyBuoy(b.id);
    }, function () {
      applyBuoy(b.id);
    }, T(SW_KEYS[k])).finally(function () {
      if (p) p.classList.remove('s');
      if (bar) bar.classList.remove('run');
      btn.disabled = false;
      syncCommandLockState();
    });
  }

  ['sp', 'sr', 'sd', 'swf'].forEach(function (k) {
    $(k).onclick = function () {
      if (role !== 'host') { toastKey('hostOnlyErr', 'err'); return; }
      var b = curB(); if (!b) return;
      if (k !== 'sp' && !b.sw.sp) { toast(T('buoyOffLockNote'), 'err'); return; }
      var next = !b.sw[k], nm = T(SW_KEYS[k]), label = nm + ' · ' + (next ? 'ON' : 'OFF');
      var part = k === 'sp' ? ('ROBOT=' + (next ? 1 : 0)) : k === 'sr' ? ('SKT=' + (next ? 1 : 0)) : k === 'sd' ? ('DISP=' + (next ? 1 : 0)) : ('WIFI=' + (next ? 1 : 0));
      var smsLine = 'RAYKA:SET,ID=' + b.id + ',' + part;
      var qLabel = lang === 'en' ? 'Queue' : lang === 'ar' ? 'إضافة للقائمة' : 'افزودن به صف';
      openConfirm(nm + (next ? (lang === 'en' ? ' ON?' : ' روشن شود؟') : (lang === 'en' ? ' OFF?' : ' خاموش شود؟')) + '\n[' + smsLine + ']', [
        { label: T('cancelBtn') },
        { label: qLabel, cls: 'btn-warn', fn: function () {
          batchQ = batchQ.filter(function (x) { return x.k !== k; });
          batchQ.push({ k: k, to: next, part: part, label: label, buoyId: b.id, phone: b.sim });
          $(k).classList.add('q'); renderBatchQ();
        }},
        { label: T('sendBtn'), cls: 'btn-pri', fn: function () { executeSwitchCmd(k, next); } }
      ]);
    };
  });

  /* Unified Command Confirmation + SMS Command Dispatch Helper (with Queue option in BOTH Online & Offline modes) */
  function dispatchCommandSms(cmdLabel, smsBody, targetBuoy, applyFn, revertFn, apiKind, apiParams, setParts) {
    var b = targetBuoy || curB(); if (!b) return;
    var msg = T('cmdSendConfirm', { lbl: cmdLabel }) + '\n[' + smsBody + ']';
    var qLabel = lang === 'en' ? 'Queue SMS' : lang === 'ar' ? 'إضافة للقائمة' : 'افزودن به صف';
    openConfirm(msg, [
      { label: T('cancelBtn'), fn: function () { if (revertFn) revertFn(); } },
      { label: qLabel, cls: 'btn-warn', fn: function () {
        batchQ.push({
          k: null, kind: apiKind || null, params: apiParams || null, parts: setParts || null,
          label: cmdLabel, body: smsBody, buoyId: b.id, phone: b.sim, applyFn: applyFn, revertFn: revertFn
        });
        renderBatchQ();
      }},
      { label: T('sendBtn'), cls: 'btn-pri', fn: function () {
        if (apiKind) {
          runUnifiedCommand(b, apiKind, apiParams, smsBody, applyFn, revertFn, cmdLabel);
        } else {
          if (applyFn) applyFn();
          recordOutboxItem(b.sim, '', smsBody, b.id, 'wait');
          if (S.openNativeSms && b.sim) S.openNativeSms(b.sim, smsBody);
          toastKey('cmdSentOk', 'ok', { lbl: cmdLabel });
        }
      }}
    ]);
  }
  window.triggerInstantTelem = function () {
    var b = curB(); if (!b) return;
    if (role !== 'host') { toastKey('hostOnlyErr', 'err'); return; }
    if (!b.sw.sp) { toast(T('buoyOffLockNote'), 'err'); return; }
    var btn = $('btnTelem'), bar = $('bar-telem');
    dispatchCommandSms(T('ctlTelem'), 'RAYKA:SET,ID=' + b.id + ',TELEM=1', b, function () {
      if (btn) btn.classList.add('busy');
      if ($('itmSendTxt')) $('itmSendTxt').textContent = T('sendingBtn');
      if (bar) bar.classList.add('run');
      setTimeout(function () {
        if (btn) btn.classList.remove('busy');
        if ($('itmSendTxt')) $('itmSendTxt').textContent = T('sendBtn');
        if (bar) bar.classList.remove('run');
      }, 1200);
    }, null, 'telem', {}, ['TELEM=1']);
  };

  /* ---------------- Fleet Management ---------------- */
  window.renderFleet = function () {
    var grid = $('fleetGrid'), isHost = role === 'host', isOff = connMode !== 'online';
    $('btnAddBuoy').style.display = (isHost && !isOff) ? '' : 'none';
    $('fleetLockNote').style.display = (!isHost || isOff) ? 'block' : 'none';
    $('fleetLockNote').textContent = !isHost ? T('fleetGuestLock') : T('fleetOffLock');

    var stLabel = {
      has_data: [T('stHasData'), 'var(--gr)'],
      connected: [T('stConnected'), 'var(--bl)'],
      pending_buoy: [T('stPendingBuoy'), 'var(--am)'],
      pending_host: [T('stPendingHost'), 'var(--am)']
    };
    grid.innerHTML = buoys.map(function (b) {
      var st = stLabel[b.pairStatus] || stLabel.connected;
      var active = b.id === pendingBuoyId;
      var menu = isHost ? (
        '<div class="bc-dots" onclick="event.stopPropagation()">' +
          '<button type="button" class="ib" style="width:30px;height:30px" onclick="toggleBuoyMenu(\'' + b.id + '\')">⋮</button>' +
          '<div class="bc-menu" id="bmenu-' + b.id + '">' +
            (b.pairStatus === 'pending_host' ? '<button type="button" onclick="openModal(\'verifyModal\',\'' + b.id + '\')">' + T('menuVerify') + '</button>' : '') +
            (b.pairStatus === 'pending_buoy' ? '<button type="button" onclick="openModal(\'pairPassModal\',\'' + b.id + '\')">' + T('menuPairPass') + '</button><button type="button" onclick="openModal(\'verifyModal\',\'' + b.id + '\')">' + T('menuVerify') + '</button>' : '') +
            '<button type="button" onclick="openModal(\'editModal\',\'' + b.id + '\')">' + T('menuEdit') + '</button>' +
            (isOff ? '' : '<button type="button" class="dng" onclick="deleteDemoBuoy(\'' + b.id + '\')">' + T('menuDelete') + '</button>') +
          '</div>' +
        '</div>'
      ) : '';
      return '<div class="g buoy-card ' + (active ? 'active' : '') + '" onclick="previewFleetBuoy(\'' + b.id + '\')">' +
        '<div class="bc-top">' +
          '<span class="bc-id">' + I('an', 14) + ' ' + esc(b.id) + '</span>' +
          menu +
        '</div>' +
        '<div class="bc-st-row"><span class="pill-badge" style="--c:' + st[1] + '">' + esc(st[0]) + '</span></div>' +
        '<div style="font-weight:800;font-size:.94rem;overflow-wrap:anywhere">' + esc(bName(b)) + '</div>' +
        '<div style="font-size:.75rem;color:var(--mu);margin-top:2px;overflow-wrap:anywhere">' + esc(bPlace(b)) + '</div>' +
        '<div class="bc-foot"><span>' + T('voltageLbl') + ' <b class="ltr">' + F(b.vbat, 1) + ' V</b></span><span class="pill-badge" style="--c:' + socToColor(b.soc) + '">' + F(b.soc) + (lang === 'en' ? '%' : '٪') + '</span></div>' +
      '</div>';
    }).join('');
  };
  window.previewFleetBuoy = function (id) { pendingBuoyId = id; renderFleet(); };
  window.openBuoyDetail = function (id) { detailBuoyId = id; showSection('buoy-detail'); };
  window.toggleBuoyMenu = function (id) {
    [].forEach.call(document.querySelectorAll('.bc-menu'), function (m) { if (m.id !== 'bmenu-' + id) m.classList.remove('s'); });
    var el = $('bmenu-' + id); if (el) el.classList.toggle('s');
  };
  window.saveFleetSelection = function () { applyBuoy(pendingBuoyId); renderFleet(); toastKey('saved'); };
  window.deleteDemoBuoy = async function (id) {
    if (connMode !== 'online') { toast(T('fleetOffLock'), 'err'); return; }
    if (buoys.length <= 1) { toast(lang === 'en' ? 'Cannot delete the last buoy.' : 'امکان حذف آخرین بویه وجود ندارد.', 'err'); return; }
    var target = buoys.find(function (x) { return x.id === id; });
    openConfirm((lang === 'en' ? 'Delete buoy ' : 'حذف دائمی بویه ') + id + '?', [
      { label: T('cancelBtn') },
      { label: T('menuDelete'), cls: 'btn-dng', fn: async function () {
        if (S.sb && S.ready && navigator.onLine !== false) {
          var r = await S.sb.rpc('delete_buoy', { p_id: id });
          if (r.error) { toast(r.error.message || T('errNet'), 'err'); return; }
        }
        if (S.purgeBuoyIdb) await S.purgeBuoyIdb(id);
        buoys = buoys.filter(function (x) { return x.id !== id; });
        if (activeBuoyId === id) applyBuoy(buoys[0] ? buoys[0].id : null);
        persistBuoySnapshot();
        renderFleet();
        toastKey('saved');
      }}
    ]);
  };

  /* ---------------- Comprehensive Buoy Detail (Filtered Range + Synced Crosshair + All-Excel) ---------------- */
  function fmtYMD(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function fmtShortDate(d) { return d.toLocaleDateString(dateLocale()); }

  function haversineM(lat1, lon1, lat2, lon2) {
    if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return 0;
    var R = 6371000, dLat = (lat2 - lat1) * Math.PI / 180, dLon = (lon2 - lon1) * Math.PI / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function detailWindowRange() {
    var tf = ($('dTimeFrom') && $('dTimeFrom').value) || '00:00';
    var tt = ($('dTimeTo') && $('dTimeTo').value) || '23:59';
    if (detailMode === 'live') {
      var to0 = new Date();
      return { from: new Date(to0.getTime() - 7 * 864e5), to: to0 };
    }
    var from = new Date(calFrom.getFullYear(), calFrom.getMonth(), calFrom.getDate(), +tf.split(':')[0] || 0, +tf.split(':')[1] || 0, 0);
    var to = new Date(calTo.getFullYear(), calTo.getMonth(), calTo.getDate(), +tt.split(':')[0] || 23, +tt.split(':')[1] || 59, 59);
    if (to < from) { var tmp = from; from = to; to = tmp; }
    return { from: from, to: to };
  }

  function normalizeDetailRows(rawRows, b) {
    if (!Array.isArray(rawRows) || !rawRows.length) return [];
    var baseLat = null, baseLon = null;
    rawRows.forEach(function (r) {
      if (baseLat === null && r.lat != null && r.lon != null) { baseLat = Number(r.lat); baseLon = Number(r.lon); }
    });
    if (baseLat === null && b && b.lat != null && b.lon != null) { baseLat = Number(b.lat); baseLon = Number(b.lon); }
    var span = rawRows.length > 1 ? Math.abs(Date.parse(rawRows[rawRows.length - 1].device_ts || rawRows[rawRows.length - 1].cached_at) - Date.parse(rawRows[0].device_ts || rawRows[0].cached_at)) : 0;
    return rawRows.map(function (r) {
      var t = new Date(r.device_ts || r.cached_at || Date.now());
      var hm = String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0');
      var la = r.lat != null ? Number(r.lat) : null, lo = r.lon != null ? Number(r.lon) : null;
      return {
        t: t,
        lbl: span > 26 * 3600000 ? ((t.getMonth() + 1) + '/' + t.getDate() + ' ' + hm) : hm,
        dtLbl: t.toLocaleDateString(dateLocale()) + ' · ' + hm,
        vbat: r.battery_voltage != null ? Number(r.battery_voltage) : null,
        curr: r.current_ma != null ? Number(r.current_ma) : null,
        rssi: r.rssi != null ? Number(r.rssi) : null,
        drift: (la != null && lo != null && baseLat != null) ? haversineM(baseLat, baseLon, la, lo) : 0,
        ti: r.temp_in != null ? Number(r.temp_in) : (b && b.ti != null ? b.ti : null),
        rh: r.hum_int != null ? Number(r.hum_int) : null,
        to: r.temp_ext != null ? Number(r.temp_ext) : null,
        lat: la,
        lon: lo
      };
    });
  }

  function getFilteredDetailRows(b) {
    b = b || detB();
    if (!b) return [];
    var win = detailWindowRange();
    var ck = [b.id, detailMode, Math.floor(win.from.getTime() / 60000), Math.floor(win.to.getTime() / 60000)].join('|');
    if (seriesCache.key === ck) return seriesCache.rows;
    return seriesCache.buoyId === b.id ? seriesCache.rows : [];
  }

  var detailFetchBusy = false;
  async function loadDetailData(forceRefetch) {
    var b = detB(); if (!b) return;
    var win = detailWindowRange();
    var ck = [b.id, detailMode, Math.floor(win.from.getTime() / 60000), Math.floor(win.to.getTime() / 60000)].join('|');
    if (!forceRefetch && seriesCache.key === ck && Date.now() - (seriesCache.at || 0) < 30000) {
      renderDetailAll();
      return;
    }
    if (detailFetchBusy) return;
    detailFetchBusy = true;
    var fromIso = win.from.toISOString(), toIso = win.to.toISOString();
    var rowsRaw = null;
    try {
      if (connMode === 'online' && S.sb && S.ready && navigator.onLine !== false && !(window.__RAYKA_LOCAL)) {
        try {
          var PAGE = 1000, cols = 'device_ts,lat,lon,battery_voltage,solar_voltage,current_ma,temp_ext,hum_int,leak,gps_fix,rssi';
          var r0 = await S.sb.from('telemetry').select(cols).eq('buoy_id', b.id)
            .gte('device_ts', fromIso).lte('device_ts', toIso).order('device_ts', { ascending: true }).range(0, PAGE - 1);
          if (!r0.error && Array.isArray(r0.data)) {
            rowsRaw = r0.data;
            var p = 1;
            while (r0.data.length === PAGE && p < 6 && rowsRaw.length === p * PAGE) {
              var rn = await S.sb.from('telemetry').select(cols).eq('buoy_id', b.id)
                .gte('device_ts', fromIso).lte('device_ts', toIso).order('device_ts', { ascending: true }).range(p * PAGE, (p + 1) * PAGE - 1);
              if (!rn.error && Array.isArray(rn.data) && rn.data.length) rowsRaw = rowsRaw.concat(rn.data);
              else break;
              if (rn.data.length < PAGE) break;
              p++;
            }
          }
        } catch (e) { rowsRaw = null; }
      }
      if (!rowsRaw || !rowsRaw.length) {
        if (S.getBuoyHistoryFromCache) rowsRaw = await S.getBuoyHistoryFromCache(b.id, fromIso, toIso);
      }
      var norm = normalizeDetailRows(rowsRaw || [], b);
      seriesCache = { key: ck, buoyId: b.id, rows: norm, at: Date.now() };
      renderDetailAll();
    } finally {
      detailFetchBusy = false;
    }
  }

  function detailDefs(b, s, rows) {
    s = s || {};
    var socS = s.vbat != null ? S.estimateSocFromVoltage(s.vbat) : (b && b.soc);
    return [
      { id: 'bat', ic: 'bat', col: '#10b981', title: lang === 'en' ? 'Battery & Charge' : lang === 'ar' ? 'البطارية والشحن' : 'باتری و شارژ', val: s.vbat != null ? (F(s.vbat, 2) + ' V · ' + F(socS) + (lang === 'en' ? '%' : '٪')) : '—', data: rows.map(function (r) { return r.vbat; }), lbl: 'Voltage (V)', colHead: 'Battery Voltage (V)' },
      { id: 'solar', ic: 'sun', col: '#f59e0b', title: lang === 'en' ? 'Solar Panel' : lang === 'ar' ? 'الألواح الشمسية' : 'پنل خورشیدی', val: T('dSoon'), soon: true },
      { id: 'curr', ic: 'bolt', col: '#06b6d4', title: lang === 'en' ? 'Current Draw' : lang === 'ar' ? 'التيار المستهلك' : 'جریان مصرفی', val: s.curr != null ? (F(s.curr) + ' mA') : '—', data: rows.map(function (r) { return r.curr; }), lbl: 'mA', colHead: 'Current (mA)' },
      { id: 'gsm', ic: 'sig', col: '#64748b', title: lang === 'en' ? 'GSM RSSI' : lang === 'ar' ? 'قوة إشارة GSM' : 'قدرت سیگنال GSM', val: s.rssi != null ? (s.rssi + ' dBm') : '—', data: rows.map(function (r) { return r.rssi; }), lbl: 'RSSI (dBm)', colHead: 'GSM RSSI (dBm)' },
      { id: 'pos', ic: 'map', col: '#ef4444', title: lang === 'en' ? 'GPS Position & Drift' : lang === 'ar' ? 'موقع GPS والانحراف' : 'موقعیت و جابجایی GPS', val: (s.lat != null && s.lon != null) ? (s.lat.toFixed(4) + '°, ' + s.lon.toFixed(4) + '°') : '—', data: rows.map(function (r) { return r.drift; }), lbl: 'Drift (m)', colHead: 'Drift (m)' },
      { id: 'tin', ic: 'th', col: '#8b5cf6', title: lang === 'en' ? 'Inside Temperature' : lang === 'ar' ? 'الحرارة الداخلية' : 'دمای داخل', val: s.ti != null ? (F(s.ti, 1) + ' °C') : '—', data: rows.map(function (r) { return r.ti; }), lbl: '°C', colHead: 'Inside Temp (C)' },
      { id: 'hin', ic: 'wave', col: '#06b6d4', title: lang === 'en' ? 'Inside Humidity' : lang === 'ar' ? 'الرطوبة الداخلية' : 'رطوبت داخل', val: s.rh != null ? (F(s.rh) + (lang === 'en' ? '%' : '٪')) : '—', data: rows.map(function (r) { return r.rh; }), lbl: '%', colHead: 'Inside RH (%)' },
      { id: 'tout', ic: 'wave', col: '#f97316', title: lang === 'en' ? 'Outside Temp (Sea)' : lang === 'ar' ? 'الحرارة الخارجية (البحر)' : 'دمای بیرون (دریا)', val: s.to != null ? (F(s.to, 1) + ' °C') : '—', data: rows.map(function (r) { return r.to; }), lbl: '°C', colHead: 'Outside Temp (C)' },
      { id: 'hout', ic: 'wave', col: '#64748b', title: lang === 'en' ? 'Outside Humidity' : lang === 'ar' ? 'الرطوبة الخارجية' : 'رطوبت بیرون', val: '—', soon: true }
    ];
  }

  /* Chart.js Plugin: Vertical Crosshair + Battery 6.0V Warning & 5.8V ESP32 Cutoff Reference Lines */
  var detailCursorPlugin = {
    id: 'sxDetailCursor',
    afterDatasetsDraw: function (chart) {
      var a = chart.chartArea;
      var ctx = chart.ctx;
      if (a && chart.config && chart.config._isBatChart && chart.scales && chart.scales.y) {
        var drawRef = function (val, col, label) {
          var y = chart.scales.y.getPixelForValue(val);
          if (!(y >= a.top && y <= a.bottom)) return;
          ctx.save();
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.3;
          ctx.setLineDash([5, 4]);
          ctx.beginPath(); ctx.moveTo(a.left, y); ctx.lineTo(a.right, y); ctx.stroke();
          ctx.fillStyle = col;
          ctx.font = 'bold 10px Vazirmatn, sans-serif';
          ctx.fillText(label, a.left + 6, Math.max(a.top + 11, y - 4));
          ctx.restore();
        };
        drawRef(6.0, 'rgba(245,158,11,.9)', '6.0V Warn');
        drawRef(5.8, 'rgba(239,68,68,.95)', '5.8V ESP32 Cutoff');
      }
      if (detailSelIdx === null || !chart.scales || !chart.scales.x) return;
      var x = chart.scales.x.getPixelForValue(detailSelIdx);
      if (!a || !(x >= a.left - 1 && x <= a.right + 1)) return;
      ctx.save();
      ctx.strokeStyle = 'rgba(239,68,68,.92)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(x, a.top); ctx.lineTo(x, a.bottom); ctx.stroke();
      ctx.restore();
    }
  };

  function pickDetailSample(idx) {
    var b = detB(), rows = getFilteredDetailRows(b);
    if (!rows.length) return;
    if (idx !== null && (idx < 0 || idx >= rows.length)) idx = null;
    detailSelIdx = (detailSelIdx === idx) ? null : idx;
    var s = detailSelIdx !== null ? rows[detailSelIdx] : rows[rows.length - 1];
    detailDefs(b, s, rows).forEach(function (d) {
      var v = $('accHeadVal-' + d.id);
      if (v) v.textContent = d.val;
    });
    renderDetailMap(b, rows);
    Object.keys(detailCharts).forEach(function (k) {
      if (detailCharts[k]) detailCharts[k].draw();
    });
  }

  function renderDetailPage() {
    var sel = $('detailBuoySelect');
    sel.innerHTML = buoys.map(function (b) {
      return '<option value="' + b.id + '"' + (b.id === detailBuoyId ? ' selected' : '') + '>' + b.id + ' — ' + esc(bName(b)) + '</option>';
    }).join('');
    loadDetailData(true);
  }
  window.selectDetailBuoy = function (id) { detailBuoyId = id; detailSelIdx = null; loadDetailData(true); };
  window.resetDetailLive = function () { detailMode = 'live'; detailSelIdx = null; calOpen = false; $('detailCal').setAttribute('hidden', ''); loadDetailData(true); };
  window.onDetailFilterChange = function () { detailMode = 'range'; detailSelIdx = null; loadDetailData(true); };
  window.clearDetailSample = function () { detailSelIdx = null; pickDetailSample(null); renderDetailAll(); };

  window.shiftCalMonth = function (delta) { calOffset += delta; renderCal(); };
  window.resetCalMonth = function () { calOffset = 0; renderCal(); };
  window.toggleCal = function (which) {
    if (calOpen && calPick === which) { calOpen = false; $('detailCal').setAttribute('hidden', ''); return; }
    calOpen = true; calPick = which; detailMode = 'range';
    $('detailCal').removeAttribute('hidden');
    renderCal();
  };
  function renderCal() {
    var base = new Date();
    var monthHtml = function (offset) {
      var d = new Date(base.getFullYear(), base.getMonth() + calOffset + offset, 1);
      var mName = d.toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' });
      var first = d.getDay(), days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      var cells = '';
      for (var e = 0; e < first; e++) cells += '<span></span>';
      for (var day = 1; day <= days; day++) {
        var cur = new Date(d.getFullYear(), d.getMonth(), day);
        var cls = 'cal-day';
        if (fmtYMD(cur) === fmtYMD(calFrom) || fmtYMD(cur) === fmtYMD(calTo)) cls += ' sel';
        else if (cur > calFrom && cur < calTo) cls += ' in';
        cells += '<button type="button" class="' + cls + '" onclick="event.stopPropagation(); pickCalDay(' + cur.getTime() + ')">' + F(day) + '</button>';
      }
      return '<div class="cal-m"><div style="font-weight:800;font-size:.82rem;text-align:center;margin-bottom:6px">' + mName + '</div><div class="cal-grid">' +
        ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(function (w) { return '<span class="cal-wd">' + w + '</span>'; }).join('') + cells + '</div></div>';
    };
    var pLbls = lang === 'en' ? ['24h', '3d', '7d', '14d'] : lang === 'ar' ? ['٢٤ ساعة', '٣ أيام', '٧ أيام', '١٤ يوماً'] : ['۲۴ ساعت', '۳ روز', '۷ روز', '۱۴ روز'];
    $('detailCal').innerHTML =
      '<div class="cal-hdr">' +
        '<button type="button" class="cal-nav-btn" onclick="event.stopPropagation(); shiftCalMonth(-1)" aria-label="Previous month">&lsaquo;</button>' +
        '<button type="button" class="btn btn-sm" onclick="event.stopPropagation(); resetCalMonth()">' + esc(T('calToday')) + '</button>' +
        '<button type="button" class="cal-nav-btn" onclick="event.stopPropagation(); shiftCalMonth(1)" aria-label="Next month">&rsaquo;</button>' +
      '</div>' +
      '<div class="cal-months">' + monthHtml(-1) + monthHtml(0) + '</div>' +
      '<div class="cal-presets">' +
        [1, 3, 7, 14].map(function (d, i) { return '<button type="button" onclick="event.stopPropagation(); presetRange(' + d + ')">' + pLbls[i] + '</button>'; }).join('') +
      '</div>';
  }
  window.pickCalDay = function (ms) {
    var d = new Date(ms);
    if (calPick === 'start') { calFrom = d; if (calFrom > calTo) calTo = d; calPick = 'end'; }
    else { calTo = d; if (calTo < calFrom) calFrom = d; calOpen = false; $('detailCal').setAttribute('hidden', ''); }
    detailSelIdx = null; renderCal(); loadDetailData(true);
  };
  window.presetRange = function (days) {
    calTo = new Date(); calFrom = new Date(Date.now() - days * 864e5); detailMode = 'range';
    detailSelIdx = null; calOpen = false; $('detailCal').setAttribute('hidden', ''); loadDetailData(true);
  };

  window.renderDetailAll = function () {
    var b = detB();
    if (!b) return;
    var rows = getFilteredDetailRows(b);
    if (detailSelIdx !== null && detailSelIdx >= rows.length) detailSelIdx = null;
    $('dStartBtn').textContent = fmtShortDate(calFrom);
    $('dEndBtn').textContent = fmtShortDate(calTo);
    $('dLiveBtn').classList.toggle('on', detailMode === 'live');
    $('dStartBtn').classList.toggle('on', calOpen && calPick === 'start');
    $('dEndBtn').classList.toggle('on', calOpen && calPick === 'end');
    if ($('xlAllScopeNote')) {
      var fromTxt = detailMode === 'live' ? T('last24h') : (fmtShortDate(calFrom) + ' ' + ($('dTimeFrom').value || '00:00'));
      var toTxt = detailMode === 'live' ? (lang === 'en' ? 'Now' : 'الان') : (fmtShortDate(calTo) + ' ' + ($('dTimeTo').value || '23:59'));
      $('xlAllScopeNote').textContent = T('xlAllScope', { from: fromTxt, to: toTxt });
    }

    var msStartMs = b.msStart ? Date.parse(b.msStart) : Date.now();
    var msEndMs = b.msEnd ? Date.parse(b.msEnd) : (msStartMs + 14 * 864e5);
    var pwrP = S.powerParams ? S.powerParams(b) : { cap: b.batCap || 5000, per: 3, standby: 0, startAt: null };
    var pwr = S.powerModel ? S.powerModel(pwrP, b.intervalSec || 900, pwrP.startAt || msStartMs, msEndMs, Date.now()) : { sends: 0, remSends: 0, estV: 7.5, remainingPct: 75, needed: 0, enough: true };
    var leftDays = Math.max(0, Math.ceil((msEndMs - Date.now()) / 864e5));
    var leftHrs = Math.max(0, Math.round((msEndMs - Date.now()) / 3600000));

    $('detMisCountdown').textContent = T('dDaysLeft', { n: F(leftDays) });
    $('detMisStats').innerHTML = [
      [T('misStartShort'), fmtIsoDate(b.msStart)],
      [T('misEndShort'), fmtIsoDate(b.msEnd)],
      [lang === 'en' ? 'Sends Done' : lang === 'ar' ? 'الإرسالات المنجزة' : 'ارسال‌های انجام‌شده', F(pwr.sends)],
      [lang === 'en' ? 'Sends Left' : lang === 'ar' ? 'الإرسالات المتبقية' : 'ارسال‌های باقی‌مانده', F(pwr.remSends)],
      [lang === 'en' ? 'Send Interval' : lang === 'ar' ? 'الفاصل الزمني' : 'زمان ثابت ارسال', F(Math.round((b.intervalSec || 900) / 60)) + (lang === 'en' ? 'm' : ' د')],
      [T('misLeftHrsShort'), F(leftHrs) + ' ' + T('hourUnit')]
    ].map(function (x) { return '<div class="stat-tile"><small>' + x[0] + '</small><b>' + x[1] + '</b></div>'; }).join('');

    var enough = !!pwr.enough;
    $('pwBadge').textContent = T(enough ? 'pwEnough' : 'pwNotEnough');
    $('pwBadge').style.setProperty('--c', enough ? 'var(--gr)' : 'var(--rd)');
    $('pwBarFill').style.width = Math.max(2, Math.min(100, pwr.remainingPct)).toFixed(1) + '%';
    $('pwBarFill').style.background = enough ? 'linear-gradient(90deg,var(--gr),var(--aq))' : 'linear-gradient(90deg,var(--rd),var(--am))';
    $('pwTiles').innerHTML = [
      ['', T('batTitle'), b.vbat != null ? (F(b.vbat, 2) + ' V') : '—', b.soc != null ? (F(b.soc) + (lang === 'en' ? '%' : '٪')) : '—'],
      ['', lang === 'en' ? 'Total Sends' : 'ارسال‌ها', F(pwr.sends), F(pwr.totalPlanned || pwr.sends)],
      [enough ? 'ok' : 'no', lang === 'en' ? 'Est. Battery V' : 'ولتاژ تخمینی', F(pwr.estV, 2) + ' V', F(pwr.remainingPct, 0) + '%'],
      ['', lang === 'en' ? 'Remaining' : 'باقی‌مانده', F(pwr.remSends), T('sendBtn')],
      ['', lang === 'en' ? 'Needed' : 'نیاز تا پایان', F(Math.round(pwr.needed)) + ' mAh', F(pwr.cap || pwrP.cap) + ' mAh'],
      [enough ? 'ok' : 'no', lang === 'en' ? 'Threshold' : 'وضعیت حدنصاب', enough ? 'OK' : 'Low', '6.0–8.0V (5.8V Cut)']
    ].map(function (t) { return '<div class="pw-t ' + t[0] + '"><small>' + t[1] + '</small><b>' + t[2] + '</b><span>' + t[3] + '</span></div>'; }).join('');
    $('pwFirstCapBox').style.display = (!b.batCap && role === 'host') ? 'block' : 'none';

    $('detHeaderCard').innerHTML =
      '<div class="specs3">' +
        '<div class="spec-b">' + I('an') + '<div><small>' + T('bsAnchorLen') + '</small><b>' + (b.ancLen != null ? (F(b.ancLen) + ' m') : '—') + '</b></div></div>' +
        '<div class="spec-b">' + I('life') + '<div><small>' + T('bsAnchorW') + '</small><b>' + (b.ancW != null ? (F(b.ancW) + ' kg') : '—') + '</b></div></div>' +
        '<div class="spec-b">' + I('chip') + '<div><small>' + T('bsRobotW') + '</small><b>' + (b.robotW != null ? (F(b.robotW) + ' kg') : '—') + '</b></div></div>' +
      '</div>' +
      '<div class="info-rows">' +
        '<div><span>' + (lang === 'en' ? 'Location' : lang === 'ar' ? 'الموقع' : 'محل استقرار') + '</span><b>' + esc(bPlace(b)) + '</b></div>' +
        '<div><span>ID</span><b class="ltr">' + esc(b.id) + '</b></div>' +
        '<div><span>' + (lang === 'en' ? 'Window Points' : lang === 'ar' ? 'عدد النقاط' : 'نقاط بازه انتخابی') + '</span><b>' + F(rows.length) + '</b></div>' +
      '</div>';

    renderDetailBoxes(rows);
    renderDetailMap(b, rows);
  };

  window.saveDetCap = function () {
    var v = parseFloat($('pwCapInp').value);
    if (!(v > 0)) return;
    var b = detB(); if (!b) return;
    b.batCap = v;
    b.meta = Object.assign({}, b.meta || {}, { powerCapacityMah: v });
    saveBuoyMeta(b);
    renderDetailAll();
    toastKey('saved');
  };

  function mountDetailChartCanvas(d, rows) {
    var body = $('accB-' + d.id); if (!body) return;
    if (d.soon) { body.innerHTML = '<p class="note-muted">' + T('dSoonNote') + '</p>'; return; }
    if (!rows.length) { body.innerHTML = '<p class="note-muted">' + T('xlNoData') + '</p>'; return; }
    body.innerHTML = '<div class="acc-cw"><canvas></canvas></div><div style="display:flex;justify-content:flex-end;margin-top:8px"><button type="button" class="btn btn-sm btn-xl" onclick="exportChartExcel(\'' + d.id + '\')">' + T('xlDownload') + '</button></div>';
    if (typeof Chart === 'undefined') return;
    var tickCol = theme === 'dark' ? '#8aa7b4' : '#4b6775';
    var yScale = { ticks: { color: tickCol }, grid: { color: 'rgba(148,163,184,.16)' } };
    if (d.id === 'bat') {
      yScale.suggestedMin = 5.8;
      yScale.suggestedMax = 8.0;
    }
    var cfg = {
      type: 'line',
      _isBatChart: d.id === 'bat',
      plugins: [detailCursorPlugin],
      data: {
        labels: rows.map(function (r) { return r.lbl; }),
        datasets: [{ label: d.lbl, data: d.data, borderColor: d.col, backgroundColor: d.col + '26', fill: true, tension: 0.3, borderWidth: 2, pointRadius: rows.length > 40 ? 1 : 2.8, pointHoverRadius: 5 }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: false } },
        scales: { x: { ticks: { color: tickCol, maxTicksLimit: 6 }, grid: { color: 'rgba(148,163,184,.16)' } }, y: yScale },
        onClick: function (e, els) { if (els && els.length) pickDetailSample(els[0].index); }
      }
    };
    detailCharts[d.id] = new Chart(body.querySelector('canvas').getContext('2d'), cfg);
  }

  var chartIo = null;
  function renderDetailBoxes(rows) {
    var b = detB();
    rows = rows || getFilteredDetailRows(b);
    var s = detailSelIdx !== null ? rows[detailSelIdx] : rows[rows.length - 1];
    Object.keys(detailCharts).forEach(function (k) { if (detailCharts[k]) detailCharts[k].destroy(); });
    detailCharts = {};
    if (chartIo) { chartIo.disconnect(); chartIo = null; }

    var defs = detailDefs(b, s, rows);
    $('detailBoxes').innerHTML = defs.map(function (d) {
      var open = detailOpen.has(d.id);
      return '<div class="acc ' + (open ? 'open' : '') + '" data-did="' + d.id + '">' +
        '<button type="button" class="acc-h" onclick="toggleDetAcc(\'' + d.id + '\')">' +
          '<span style="color:' + d.col + ';display:flex">' + I(d.ic) + '</span>' +
          '<span>' + esc(d.title) + '</span>' +
          '<span class="acc-v" id="accHeadVal-' + d.id + '">' + esc(d.val) + '</span>' +
          '<span class="acc-ch">' + I('chv', 16) + '</span>' +
        '</button>' +
        '<div class="acc-b" id="accB-' + d.id + '"' + (open ? '' : ' hidden') + '></div>' +
      '</div>';
    }).join('');

    /* Lazy-draw opened charts only when visible / scrolled into view */
    var drawDef = function (d) { if (detailOpen.has(d.id) && !detailCharts[d.id]) mountDetailChartCanvas(d, rows); };
    if ('IntersectionObserver' in window) {
      chartIo = new IntersectionObserver(function (entries) {
        entries.forEach(function (ent) {
          if (!ent.isIntersecting) return;
          var id = ent.target.getAttribute('data-did');
          var d = defs.find(function (x) { return x.id === id; });
          if (d) drawDef(d);
          chartIo.unobserve(ent.target);
        });
      }, { rootMargin: '120px' });
      defs.forEach(function (d) {
        if (detailOpen.has(d.id)) {
          var box = $('detailBoxes').querySelector('[data-did="' + d.id + '"]');
          if (box) chartIo.observe(box);
        }
      });
    } else {
      defs.forEach(drawDef);
    }
    $('detailNote').textContent = F(rows.length) + ' ' + (lang === 'en' ? 'records loaded — click any point to sync all charts & map.' : lang === 'ar' ? 'سجلاً محملاً — انقر على أي نقطة لمزامنة الرسوم والخريطة.' : 'رکورد بارگذاری شد — با زدن روی هر نقطه، خط فرضی روی همه نمودارها و نقشه هماهنگ می‌شود.');
  }
  window.toggleDetAcc = function (id) {
    if (detailOpen.has(id)) detailOpen.delete(id); else detailOpen.add(id);
    renderDetailBoxes();
  };

  /* ---------------- Date/Time Filtered Excel Downloads (Single & Global All-Charts) ---------------- */
  function writeExcelWorkbook(sheets, fileBase) {
    try {
      if (typeof window.XLSX !== 'undefined') {
        var wb = window.XLSX.utils.book_new();
        sheets.forEach(function (sh) {
          var ws = window.XLSX.utils.aoa_to_sheet(sh.aoa);
          window.XLSX.utils.book_append_sheet(wb, ws, String(sh.name).slice(0, 31));
        });
        window.XLSX.writeFile(wb, fileBase + '.xlsx');
        toastKey('xlReady');
        return;
      }
    } catch (e) {}
    var aoa = sheets[0].aoa;
    var csv = '\ufeff' + aoa.map(function (r) { return r.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = fileBase + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    toastKey('xlCsvFallback');
  }

  window.exportChartExcel = function (defId) {
    var b = detB(), rows = getFilteredDetailRows(b);
    if (!rows.length) { toastKey('xlNoData', 'err'); return; }
    var def = detailDefs(b, rows[rows.length - 1], rows).find(function (d) { return d.id === defId; });
    if (!def || def.soon) return;
    var head = ['Timestamp', def.colHead].concat(defId === 'pos' ? ['Latitude', 'Longitude'] : []);
    var aoa = [head].concat(rows.map(function (r, idx) {
      var base = [r.t.toISOString().replace('T', ' ').slice(0, 19), def.data[idx]];
      return defId === 'pos' ? base.concat([r.lat, r.lon]) : base;
    }));
    writeExcelWorkbook([{ name: defId.toUpperCase(), aoa: aoa }], b.id + '-' + defId + '-' + fmtYMD(calFrom));
  };

  window.exportAllDetailExcel = function () {
    var b = detB(), rows = getFilteredDetailRows(b);
    if (!rows.length) { toastKey('xlNoData', 'err'); return; }
    var allAoa = [['Timestamp', 'Battery (V)', 'Current (mA)', 'GSM (dBm)', 'Inside Temp (C)', 'Inside RH (%)', 'Outside Temp (C)', 'Drift (m)', 'Lat', 'Lon']]
      .concat(rows.map(function (r) { return [r.t.toISOString().replace('T', ' ').slice(0, 19), r.vbat, r.curr, r.rssi, r.ti, r.rh, r.to, r.drift, r.lat, r.lon]; }));
    var defs = detailDefs(b, rows[rows.length - 1], rows).filter(function (d) { return !d.soon; });
    var sheets = [{ name: 'All_Telemetry', aoa: allAoa }].concat(defs.map(function (d) {
      return {
        name: d.id.toUpperCase(),
        aoa: [['Timestamp', d.colHead]].concat(rows.map(function (r, i) { return [r.t.toISOString().replace('T', ' ').slice(0, 19), d.data[i]]; }))
      };
    }));
    writeExcelWorkbook(sheets, b.id + '-ALL-' + fmtYMD(calFrom));
  };

  window.exportGuestExcel = function () {
    var aoa = [[T('gsName'), T('gsIn'), T('gsOut'), T('gsDur')]].concat(guestLog.map(function (g) {
      if (g && g.guest_name) {
        var inn = new Date(g.login_at), outDate = g.logout_at ? new Date(g.logout_at) : (Date.now() - new Date(g.last_seen).getTime() <= 180000 ? null : new Date(g.last_seen));
        return [g.guest_name, inn.toLocaleString(dateLocale()), outDate ? outDate.toLocaleString(dateLocale()) : T('online'), fmtDur(((outDate ? outDate.getTime() : Date.now()) - inn.getTime()))];
      }
      return [(g.name && (g.name[lang] || g.name.fa)) || '', g.inAt || '', g.outAt === 'online' ? T('online') : (g.outAt || ''), (g.dur && (g.dur[lang] || g.dur.fa)) || ''];
    }));
    writeExcelWorkbook([{ name: 'Guests', aoa: aoa }], 'sayra-guests');
  };

  function fmtDur(ms) {
    var s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return [h, m, x].map(function (n) { return String(n).padStart(2, '0'); }).join(':');
  }

  function renderDetailMap(b, rows) {
    var gpsRows = (rows || []).filter(function (r) { return r.lat != null && r.lon != null && isFinite(r.lat) && isFinite(r.lon); });
    var s = (detailSelIdx !== null && rows[detailSelIdx] && rows[detailSelIdx].lat != null) ? rows[detailSelIdx] : (gpsRows[gpsRows.length - 1] || null);
    var cLat = s ? s.lat : (b && b.lat != null ? b.lat : null), cLon = s ? s.lon : (b && b.lon != null ? b.lon : null);
    $('detLocCoords').textContent = (cLat != null && cLon != null) ? (Number(cLat).toFixed(5) + ' N, ' + Number(cLon).toFixed(5) + ' E') : '—';
    $('detLocTime').textContent = s ? (detailSelIdx !== null ? T('dSelSampleAt', { dt: s.dtLbl }) : T('dLastSample')) : '—';
    $('detClearSel').style.display = detailSelIdx !== null ? '' : 'none';
    if (typeof L === 'undefined' || cLat == null || cLon == null) return;
    if (!detMap) {
      detMap = L.map('detailMap', { scrollWheelZoom: false }).setView([cLat, cLon], 15);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18 }).addTo(detMap);
    }
    detLayers.forEach(function (l) { detMap.removeLayer(l); }); detLayers = [];
    if (gpsRows.length) detLayers.push(L.polyline(gpsRows.map(function (r) { return [r.lat, r.lon]; }), { color: '#4fe0cf', weight: 2, opacity: 0.7 }).addTo(detMap));
    detLayers.push(L.circle([cLat, cLon], { radius: (b && b.ancLen) || 22, color: '#6cb8ff', fillOpacity: 0.1, weight: 1.5, dashArray: '4 4' }).addTo(detMap));
    detLayers.push(L.circleMarker([cLat, cLon], { radius: 7, color: '#fff', weight: 2, fillColor: '#f59e0b', fillOpacity: 1 }).addTo(detMap));
    setTimeout(function () { detMap.invalidateSize(); detMap.setView([cLat, cLon], 15); }, 80);
  }

  /* ---------------- System Settings & Unified Security PIN Locks ---------------- */
  window.goSysTab = function (i) {
    sysTabIdx = i;
    if (i !== 2) lockSecArea('guests');
    [].forEach.call($('sysTabBar').querySelectorAll('button'), function (b, k) { b.classList.toggle('on', k === i); });
    for (var p = 0; p < 3; p++) $('sysPane' + p).classList.toggle('on', p === i);
  };
  window.goSmsTab = function (i) {
    smsTabIdx = i;
    if (i !== 0) lockSecArea('smsSecrets');
    if (i !== 1) lockSecArea('smsHistory');
    [].forEach.call($('smsTabBar').querySelectorAll('button'), function (b, k) { b.classList.toggle('on', k === i); });
    for (var p = 0; p < 2; p++) $('smsPane' + p).classList.toggle('on', p === i);
  };
  window.unlockSecArea = async function (area) {
    var boxId = area === 'buoy' ? 'bsProtected' : area === 'guests' ? 'guestsProtected' : area === 'smsHistory' ? 'smsHistoryProtected' : 'smsSecretsProtected';
    var subKey = area === 'buoy' ? 'lockSub' : area === 'guests' ? 'guestsLockSub' : area === 'smsHistory' ? 'smsHistLockSub' : 'smsSecLockSub';
    var uid = (currentUser && currentUser.uid) || '';
    if (S.SecurityService && navigator.onLine !== false && S.ready && !(window.__RAYKA_LOCAL)) {
      await S.SecurityService.syncFromServer(false, uid);
    }
    var hasPin = S.SecurityService ? S.SecurityService.has(uid) : false;
    var openArea = function () {
      if (area === 'buoy') bsUnlocked = true;
      else if (area === 'guests') { guestsUnlocked = true; loadGuestSessions(false); }
      else if (area === 'smsHistory') smsHistoryUnlocked = true;
      else { smsSecretsUnlocked = true; loadRelayKey(); }
      if ($(boxId)) $(boxId).classList.add('open');
      closeMd('genMd');
    };

    if (!hasPin) {
      $('genMdBox').innerHTML = '<div class="md-head"><h4>' + esc(T('pinCreateTitle')) + '</h4><button type="button" class="ib" style="width:32px;height:32px" onclick="closeMd(\'genMd\')">✕</button></div>' +
        '<div class="f-stack"><p class="note-muted">' + esc(T('pinCreateSub')) + '</p>' +
        '<input class="inp ltr" id="secPinNew1" type="password" inputmode="numeric" placeholder="••••">' +
        '<input class="inp ltr" id="secPinNew2" type="password" inputmode="numeric" placeholder="••••">' +
        '<button type="button" class="btn btn-pri" id="btnCreateSecPin">' + esc(T('saveBtn')) + '</button></div>';
      $('btnCreateSecPin').onclick = async function () {
        var p1 = ($('secPinNew1').value || '').trim(), p2 = ($('secPinNew2').value || '').trim();
        if (p1.length < 4) { toast(lang === 'en' ? 'PIN must be at least 4 characters' : 'رمز امنیتی حداقل ۴ کاراکتر باشد', 'err'); return; }
        if (p1 !== p2) { toast(lang === 'en' ? 'PIN entries do not match' : 'تکرار رمز مطابقت ندارد', 'err'); return; }
        if (S.SecurityService) await S.SecurityService.setPassword(p1, uid);
        toastKey('saved');
        openArea();
      };
      $('genMd').classList.add('s');
      setTimeout(function () { if ($('secPinNew1')) $('secPinNew1').focus(); }, 60);
      return;
    }

    var submitUnlock = async function () {
      var val = ($('secPinTry') && $('secPinTry').value) || '';
      if (!val) return;
      var res = S.SecurityService ? await S.SecurityService.verify(val, uid) : { ok: false };
      if (res && res.ok) openArea();
      else toast(lang === 'en' ? 'Incorrect Security PIN' : lang === 'ar' ? 'رمز الأمان غير صحيح' : 'رمز امنیتی اشتباه است', 'err');
    };
    $('genMdBox').innerHTML = '<div class="md-head"><h4>' + esc(T('lockTitle')) + '</h4><button type="button" class="ib" style="width:32px;height:32px" onclick="closeMd(\'genMd\')">✕</button></div>' +
      '<div class="f-stack"><p class="note-muted">' + esc(T(subKey)) + '</p>' +
      '<input class="inp ltr" id="secPinTry" type="password" inputmode="numeric" placeholder="••••" value="">' +
      '<button type="button" class="btn btn-pri" id="btnUnlockSec">' + esc(T('btnHostLogin')) + '</button>' +
      '<button type="button" class="btn-link" id="btnForgotSecPin">' + esc(T('pinForgotBtn')) + '</button></div>';
    $('btnUnlockSec').onclick = submitUnlock;
    $('btnForgotSecPin').onclick = function () { closeMd('genMd'); window.openMailResetSecModal(); };
    $('secPinTry').onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); submitUnlock(); } };
    $('genMd').classList.add('s');
    setTimeout(function () { if ($('secPinTry')) $('secPinTry').focus(); }, 60);
  };
  window.lockSecArea = function (area) {
    if (area === 'buoy') { bsUnlocked = false; if ($('bsProtected')) $('bsProtected').classList.remove('open'); }
    else if (area === 'guests') { guestsUnlocked = false; if ($('guestsProtected')) $('guestsProtected').classList.remove('open'); }
    else if (area === 'smsHistory') { smsHistoryUnlocked = false; if ($('smsHistoryProtected')) $('smsHistoryProtected').classList.remove('open'); }
    else { smsSecretsUnlocked = false; if ($('smsSecretsProtected')) $('smsSecretsProtected').classList.remove('open'); }
  };
  window.unlockLoginProtected = window.unlockSecArea;
  window.lockLoginProtected = window.lockSecArea;
  window.unlockBuoySettings = function () { window.unlockSecArea('buoy'); };
  window.lockBuoySettings = function () { window.lockSecArea('buoy'); };
  window.rotateRelayKey = function () {
    if (role !== 'host' || !S.sb || navigator.onLine === false) { toastKey('errNet', 'err'); return; }
    openConfirm(lang === 'en' ? 'Generate a new private X-Relay-Key? Old key will stop working.' : lang === 'ar' ? 'إنشاء مفتاح خاص جديد؟ سيتوقف المفتاح القديم.' : 'آیا کلید خصوصی جدید برای شورت‌کات ساخته شود؟ کلید قبلی غیرفعال می‌شود.', [
      { label: T('cancelBtn') },
      { label: T('yesBtn'), cls: 'btn-warn', fn: async function () {
        var res = await S.sb.rpc('rotate_relay_key');
        if (res.error || !res.data) { toastKey('errNet', 'err'); return; }
        relayKeyValue = res.data;
        if (S.setRelayKeyCached) S.setRelayKeyCached(relayKeyValue);
        if ($('smsRelayKeyTxt')) $('smsRelayKeyTxt').textContent = relayKeyValue;
        toastKey('saved');
      }}
    ]);
  };
  function renderGuestTable() {
    var body = $('guestTableBody'); if (!body) return;
    body.innerHTML = guestLog.map(function (g) {
      if (g && g.guest_name) {
        var inn = new Date(g.login_at), seen = new Date(g.last_seen).getTime();
        var onl = !g.logout_at && (Date.now() - seen <= 180000);
        var outObj = g.logout_at ? new Date(g.logout_at) : (onl ? null : new Date(g.last_seen));
        var st = onl ? '<span style="color:var(--gr);font-weight:800">' + esc(T('online')) + '</span>' : (outObj ? outObj.toLocaleString(dateLocale()) : '—');
        var dur = fmtDur((onl ? Date.now() : outObj.getTime()) - inn.getTime());
        return '<tr><td>' + esc(g.guest_name) + '</td><td>' + esc(inn.toLocaleString(dateLocale())) + '</td><td>' + st + '</td><td class="ltr">' + esc(dur) + '</td></tr>';
      }
      var st2 = g.outAt === 'online' ? '<span style="color:var(--gr);font-weight:800">' + esc(T('online')) + '</span>' : esc(g.outAt || '—');
      return '<tr><td>' + esc((g.name && (g.name[lang] || g.name.fa)) || '') + '</td><td>' + esc(g.inAt || '') + '</td><td>' + st2 + '</td><td>' + esc((g.dur && (g.dur[lang] || g.dur.fa)) || '') + '</td></tr>';
    }).join('');
  }
  window.updWifiSms = function () {
    var b = curB();
    var sim = ($('llSim') && $('llSim').value) || (b && b.sim) || '';
    var code = ($('llCode') && $('llCode').value) || '1405';
    var mins = ($('llMin') && $('llMin').value) || '60';
    if ($('llOnLink')) $('llOnLink').href = S.buildSmsHref ? S.buildSmsHref(sim, 'RAYKA:WIFI,ON,' + code + ',' + mins) : '#';
    if ($('llOffLink')) $('llOffLink').href = S.buildSmsHref ? S.buildSmsHref(sim, 'RAYKA:WIFI,OFF,' + code) : '#';
    var hostQrUrl = location.origin + location.pathname + '?hm=' + encodeURIComponent((currentUser && currentUser.mobile) || '') + '&ref=' + encodeURIComponent((currentUser && currentUser.referralCode) || '');
    if ($('refQrThumb') && window.sayraQR && currentUser && currentUser.referralCode) $('refQrThumb').innerHTML = window.sayraQR(hostQrUrl, 54);
    if ($('wifiQrBox') && window.sayraQR && !$('wifiQrBox').innerHTML) $('wifiQrBox').innerHTML = window.sayraQR('WIFI:T:WPA;S:SAYRA-Buoy;P:SAYRA-1405;;', 120);
  };
  window.zoomQr = function (txt, title) {
    var qr = window.sayraQR ? window.sayraQR(txt, 240) : '';
    $('genMdBox').innerHTML = '<div class="md-head"><h4>' + esc(title) + '</h4><button type="button" class="ib" style="width:32px;height:32px" onclick="closeMd(\'genMd\')">✕</button></div>' +
      '<div style="text-align:center"><div style="display:inline-block;background:#fff;padding:12px;border-radius:18px">' + qr + '</div><p class="note-muted ltr" style="margin-top:10px;word-break:break-all">' + esc(txt) + '</p></div>';
    $('genMd').classList.add('s');
  };
  window.openRefQrModal = function () {
    var payload = location.origin + location.pathname + '?hm=' + encodeURIComponent((currentUser && currentUser.mobile) || '') + '&ref=' + encodeURIComponent((currentUser && currentUser.referralCode) || '');
    zoomQr(payload, 'QR');
  };
  window.openMailResetSecModal = function () {
    var emDef = (currentUser && currentUser.email) || '';
    var uid = (currentUser && currentUser.uid) || '';
    $('genMdBox').innerHTML = '<div class="md-head"><h4>' + esc(T('secChangeBtn')) + '</h4><button type="button" class="ib" style="width:32px;height:32px" onclick="closeMd(\'genMd\')">✕</button></div>' +
      '<div class="f-stack" id="secOtpStep1">' +
        '<label class="df-lbl">' + T('phEmail') + '</label><input class="inp ltr" id="secResetEm" type="email" value="' + esc(emDef) + '">' +
        '<button type="button" class="btn btn-pri" id="btnSendSecOtp">' + esc(T('btnSendResetCode')) + '</button>' +
      '</div>' +
      '<div class="f-stack" id="secOtpStep2" style="display:none">' +
        '<label class="df-lbl">' + T('phActivationCode') + '</label><input class="inp ltr" id="secResetCode" inputmode="numeric" placeholder="••••••">' +
        '<label class="df-lbl">' + T('phNewPass') + '</label><input class="inp ltr" id="newSecPin" type="password" inputmode="numeric" placeholder="••••">' +
        '<button type="button" class="btn btn-ok" id="btnSaveNewPin">' + esc(T('saveBtn')) + '</button>' +
      '</div>';
    $('btnSendSecOtp').onclick = async function () {
      var em = ($('secResetEm').value || '').trim().toLowerCase();
      if (!em || !S.SecurityService) return;
      this.disabled = true;
      var r = await S.SecurityService.sendEmailOtp(em);
      this.disabled = false;
      if (!r.ok) { toast(r.offline ? T('errNet') : (r.error || T('errRateLimit')), 'err'); return; }
      $('secOtpStep1').style.display = 'none';
      $('secOtpStep2').style.display = 'flex';
      toastKey('codeResent', 'info');
    };
    $('btnSaveNewPin').onclick = async function () {
      var em = ($('secResetEm').value || '').trim().toLowerCase();
      var code = S.normDigits($('secResetCode').value || '').trim();
      var np = ($('newSecPin').value || '').trim();
      if (!code || np.length < 4) { toast(T('errWeakPassword'), 'err'); return; }
      this.disabled = true;
      var r = await S.SecurityService.confirmEmailOtpAndSetPin(em, code, np, uid);
      this.disabled = false;
      if (!r.ok) { toast(T('errWrongCode'), 'err'); return; }
      closeMd('genMd'); toastKey('saved');
    };
    $('genMd').classList.add('s');
  };

  /* ---------------- Buoy Settings & Unified Security PIN Lock ---------------- */
  window.loadBuoySettingsForm = function () {
    var sel = $('bsBuoySelect');
    sel.innerHTML = buoys.map(function (b) { return '<option value="' + b.id + '">' + esc(b.id + ' — ' + bName(b)) + '</option>'; }).join('');
    var b = buoys.find(function (x) { return x.id === sel.value; }) || curB();
    if (!b) { syncBsLockState(null); return; }
    if (buoys.some(function (x) { return x.id === activeBuoyId; })) sel.value = activeBuoyId;
    b = buoys.find(function (x) { return x.id === sel.value; }) || b;
    $('bsRobotW').value = b.robotW != null ? b.robotW : '';
    $('bsAncLen').value = b.ancLen != null ? b.ancLen : '';
    $('bsAncW').value = b.ancW != null ? b.ancW : '';
    $('bsBatCap').value = b.batCap != null ? b.batCap : 5000;
    $('swMission').classList.toggle('on', !!b.missionOn);
    $('msStart').value = String(b.msStart || '').slice(0, 16);
    $('msEnd').value = String(b.msEnd || '').slice(0, 16);
    $('intH').value = Math.floor((b.intervalSec || 900) / 3600);
    $('intM').value = Math.floor(((b.intervalSec || 900) % 3600) / 60);
    $('intS').value = (b.intervalSec || 900) % 60;
    updIntPreview(); renderPhoneRows(b);
    syncBsLockState(b);
  };
  function syncBsLockState(b) {
    b = b || activeBsBuoy();
    var allow = !!b && (role === 'host') && !!(b.sw && b.sw.sp);
    if ($('bsInnerBox')) $('bsInnerBox').classList.toggle('cmd-off', !allow);
    if ($('bsBuoyOffNotice')) $('bsBuoyOffNotice').style.display = (b && role === 'host' && !b.sw.sp) ? 'block' : 'none';
    ['bsRobotW', 'bsAncLen', 'bsAncW', 'bsBatBtn', 'swMission', 'msStart', 'msEnd', 'intH', 'intM', 'intS', 'btnSaveBsForm'].forEach(function (id) {
      if ($(id)) $(id).disabled = !allow;
    });
    if ($('phoneRows')) [].forEach.call($('phoneRows').querySelectorAll('input,button'), function (el) { el.disabled = !allow; });
  }
  window.toggleBsBatCap = function () {
    var inp = $('bsBatCap'), btn = $('bsBatBtn');
    if (inp.disabled) { inp.disabled = false; btn.textContent = T('saveBtn'); inp.focus(); }
    else {
      inp.disabled = true; btn.textContent = T('editBtn');
      var b = activeBsBuoy();
      var v = parseFloat(S.normDigits(inp.value || ''));
      if (b && v > 0) {
        b.batCap = v;
        b.meta = Object.assign({}, b.meta || {}, { powerCapacityMah: v });
        saveBuoyMeta(b);
      }
      toastKey('saved');
    }
  };
  function fmtUtcCompact(isoOrLocal) {
    var d = new Date(isoOrLocal);
    if (isNaN(d.getTime())) return '0000000000';
    var z = function (n) { return String(n).padStart(2, '0'); };
    return z(d.getUTCFullYear() % 100) + z(d.getUTCMonth() + 1) + z(d.getUTCDate()) + z(d.getUTCHours()) + z(d.getUTCMinutes());
  }
  function relaysStr(b) {
    var list = (b && b.recipients && b.recipients.length) ? b.recipients.slice() : [(b && b.relay) || ''].filter(Boolean);
    var idx = Math.max(0, Math.min(list.length - 1, (b && b.mainIdx) || 0));
    var main = list[idx] || '';
    return [main].concat(list.filter(function (_, k) { return k !== idx; })).filter(Boolean).join(';');
  }
  function activeBsBuoy() {
    var sel = $('bsBuoySelect');
    return buoys.find(function (x) { return x.id === (sel && sel.value); }) || curB();
  }
  window.askMissionToggle = function () {
    var b = activeBsBuoy(); if (!b) return;
    var next = !$('swMission').classList.contains('on');
    var sIso = new Date($('msStart').value || b.msStart).toISOString();
    var eIso = new Date($('msEnd').value || b.msEnd).toISOString();
    var parts = ['MISSION=' + (next ? 1 : 0), 'START=' + fmtUtcCompact(sIso), 'END=' + fmtUtcCompact(eIso)];
    var sms = 'RAYKA:SET,ID=' + b.id + ',' + parts.join(',');
    dispatchCommandSms(T('msToggle') + ' (' + (next ? 'ON' : 'OFF') + ')', sms, b, function () {
      b.missionOn = next;
      b.meta = Object.assign({}, b.meta || {}, { missionOn: next, missionStart: sIso, missionEnd: eIso });
      saveBuoyMeta(b);
      $('swMission').classList.toggle('on', next);
      if (b.id === activeBuoyId) applyBuoy(b.id);
    }, null, 'mission', { on: next, start: sIso, end: eIso }, parts);
  };
  window.confirmMissionDateChange = function (which) {
    var b = activeBsBuoy(); if (!b) return;
    var prevVal = b[which] || String(b[which] || '').slice(0, 16);
    var newVal = $(which) && $(which).value;
    if (!newVal || newVal === prevVal) return;
    var sVal = which === 'msStart' ? newVal : ($('msStart').value || b.msStart);
    var eVal = which === 'msEnd' ? newVal : ($('msEnd').value || b.msEnd);
    var sIso = new Date(sVal).toISOString(), eIso = new Date(eVal).toISOString();
    var parts = ['MISSION=' + (b.missionOn ? 1 : 0), 'START=' + fmtUtcCompact(sIso), 'END=' + fmtUtcCompact(eIso)];
    var sms = 'RAYKA:SET,ID=' + b.id + ',' + parts.join(',');
    dispatchCommandSms(T(which), sms, b, function () {
      b[which] = newVal;
      b.meta = Object.assign({}, b.meta || {}, { missionStart: sIso, missionEnd: eIso });
      saveBuoyMeta(b);
      if (b.id === activeBuoyId) applyBuoy(b.id);
    }, function () {
      if ($(which)) $(which).value = prevVal;
    }, 'mission', { on: !!b.missionOn, start: sIso, end: eIso }, parts);
  };
  window.confirmIntervalChange = function () {
    var b = activeBsBuoy(); if (!b) return;
    var newSec = ((+$('intH').value || 0) * 3600) + ((+$('intM').value || 0) * 60) + (+$('intS').value || 0);
    if (newSec < 30) newSec = 30;
    if (newSec === b.intervalSec) return;
    dispatchCommandSms(T('intTitle'), 'RAYKA:SET,ID=' + b.id + ',INT=' + newSec, b, function () {
      b.intervalSec = newSec;
      b.meta = Object.assign({}, b.meta || {}, { intervalSeconds: newSec });
      saveBuoyMeta(b);
      if (b.id === activeBuoyId) applyBuoy(b.id);
    }, function () {
      $('intH').value = Math.floor(b.intervalSec / 3600);
      $('intM').value = Math.floor((b.intervalSec % 3600) / 60);
      $('intS').value = b.intervalSec % 60;
      updIntPreview();
    }, 'interval', { seconds: newSec }, ['INT=' + newSec]);
  };
  window.updIntPreview = function () {
    var h = +$('intH').value || 0, m = +$('intM').value || 0, s = +$('intS').value || 0;
    if ($('intPreview')) {
      $('intPreview').textContent = lang === 'en'
        ? ('Buoy sends SMS every ' + (h ? h + 'h ' : '') + (m ? m + 'm ' : '') + s + 's.')
        : lang === 'ar'
          ? ('ترسل العوامة رسالة كل ' + (h ? F(h) + ' ساعة و ' : '') + (m ? F(m) + ' دقيقة و ' : '') + F(s) + ' ثانية.')
          : ('هر ' + (h ? F(h) + ' ساعت و ' : '') + (m ? F(m) + ' دقیقه و ' : '') + F(s) + ' ثانیه یک‌بار پیامک ارسال می‌شود.');
    }
  };
  function renderPhoneRows(b) {
    b = b || activeBsBuoy();
    if (!b) { $('phoneRows').innerHTML = ''; return; }
    var recips = Array.isArray(b.recipients) ? b.recipients : [];
    $('phoneRows').innerHTML = recips.map(function (ph, i) {
      return '<div class="ph-row"><button type="button" class="star-btn ' + (i === (b.mainIdx || 0) ? 'on' : '') + '" data-star="' + i + '" title="' + esc(T('nbRelay')) + '">★</button>' +
        '<input class="inp inp-sm ltr" data-ph="' + i + '" value="' + esc(ph) + '">' +
        '<button type="button" class="btn btn-sm btn-dng" data-del="' + i + '">✕</button></div>';
    }).join('');
    [].forEach.call($('phoneRows').querySelectorAll('[data-star]'), function (btn) {
      btn.onclick = function () {
        var idx = +this.dataset.star;
        if (idx === (b.mainIdx || 0)) return;
        var simList = b.recipients.slice();
        var csv = [simList[idx]].concat(simList.filter(function (_, k) { return k !== idx; })).join(';');
        dispatchCommandSms(lang === 'en' ? 'Primary Relay' : lang === 'ar' ? 'الرقم الوسيط الرئيسي' : 'تغییر سردسته واسط‌ها', 'RAYKA:SET,ID=' + b.id + ',RELAYS=' + csv, b, function () {
          b.mainIdx = idx; b.relay = b.recipients[idx];
          b.meta = Object.assign({}, b.meta || {}, { recipients: b.recipients.slice(), mainIdx: idx, relayPhone: b.relay });
          saveBuoyMeta(b, { relay_phone: b.relay });
          renderPhoneRows(b);
        }, null, 'relays', { recipients: simList, main_idx: idx }, ['RELAYS=' + csv]);
      };
    });
    [].forEach.call($('phoneRows').querySelectorAll('[data-ph]'), function (inp) {
      inp.onchange = function () {
        var idx = +this.dataset.ph, prev = b.recipients[idx], nextVal = S.cleanPhone(this.value.trim()), self = this;
        if (!nextVal || nextVal.length < 10) { self.value = prev; return; }
        var tmp = b.recipients.slice(); tmp[idx] = nextVal;
        var main = tmp[b.mainIdx || 0];
        var csv = [main].concat(tmp.filter(function (_, k) { return k !== (b.mainIdx || 0); })).join(';');
        dispatchCommandSms(lang === 'en' ? 'Edit Relay Number' : lang === 'ar' ? 'تعديل رقم الوسيط' : 'ویرایش شماره واسط', 'RAYKA:SET,ID=' + b.id + ',RELAYS=' + csv, b, function () {
          b.recipients[idx] = nextVal; if (idx === (b.mainIdx || 0)) b.relay = nextVal;
          b.meta = Object.assign({}, b.meta || {}, { recipients: b.recipients.slice(), relayPhone: b.relay });
          saveBuoyMeta(b, idx === (b.mainIdx || 0) ? { relay_phone: nextVal } : {});
        }, function () { self.value = prev; }, 'relays', { recipients: tmp, main_idx: b.mainIdx || 0 }, ['RELAYS=' + csv]);
      };
    });
    [].forEach.call($('phoneRows').querySelectorAll('[data-del]'), function (btn) {
      btn.onclick = function () {
        var idx = +this.dataset.del;
        if (b.recipients.length <= 1) {
          toast(lang === 'en' ? 'At least one relay number is required' : lang === 'ar' ? 'يلزم رقم وسيط واحد على الأقل' : 'حداقل یک شماره واسط باید باقی بماند', 'err');
          return;
        }
        var tmp = b.recipients.slice(); tmp.splice(idx, 1);
        var nextMain = idx === (b.mainIdx || 0) ? 0 : ((b.mainIdx || 0) > idx ? (b.mainIdx || 0) - 1 : (b.mainIdx || 0));
        var csv = [tmp[nextMain]].concat(tmp.filter(function (_, k) { return k !== nextMain; })).join(';');
        dispatchCommandSms(lang === 'en' ? 'Remove Relay Number' : lang === 'ar' ? 'حذف رقم الوسيط' : 'حذف شماره واسط', 'RAYKA:SET,ID=' + b.id + ',RELAYS=' + csv, b, function () {
          b.recipients.splice(idx, 1); b.mainIdx = nextMain; b.relay = b.recipients[nextMain];
          b.meta = Object.assign({}, b.meta || {}, { recipients: b.recipients.slice(), mainIdx: nextMain, relayPhone: b.relay });
          saveBuoyMeta(b, { relay_phone: b.relay });
          renderPhoneRows(b);
        }, null, 'relays', { recipients: tmp, main_idx: nextMain }, ['RELAYS=' + csv]);
      };
    });
  }
  window.addPhoneRow = function () {
    var b = activeBsBuoy(); if (!b) return;
    $('genMdBox').innerHTML = '<div class="md-head"><h4>' + esc(T('addPhoneBtn')) + '</h4><button type="button" class="ib" style="width:32px;height:32px" onclick="closeMd(\'genMd\')">✕</button></div>' +
      '<div class="f-stack"><label class="df-lbl">' + esc(T('phMobile')) + '</label>' +
      '<input class="inp ltr" id="newRelayInp" type="tel" inputmode="tel" placeholder="09xxxxxxxxx">' +
      '<div class="md-acts"><button type="button" class="btn" onclick="closeMd(\'genMd\')">' + esc(T('cancelBtn')) + '</button>' +
      '<button type="button" class="btn btn-ok" id="btnAddRelaySave">' + esc(T('saveBtn')) + '</button></div></div>';
    $('btnAddRelaySave').onclick = function () {
      var num = S.cleanPhone($('newRelayInp').value || '');
      if (!/^09\d{9}$/.test(num) && !/^\+?\d{10,15}$/.test(num)) { toast(lang === 'en' ? 'Enter a valid mobile number' : 'شماره موبایل معتبر وارد کنید', 'err'); return; }
      var tmp = (b.recipients || []).concat([num]);
      var main = tmp[b.mainIdx || 0];
      var csv = [main].concat(tmp.filter(function (_, k) { return k !== (b.mainIdx || 0); })).join(';');
      closeMd('genMd');
      dispatchCommandSms(T('addPhoneBtn'), 'RAYKA:SET,ID=' + b.id + ',RELAYS=' + csv, b, function () {
        b.recipients.push(num);
        b.meta = Object.assign({}, b.meta || {}, { recipients: b.recipients.slice() });
        saveBuoyMeta(b);
        renderPhoneRows(b);
      }, null, 'relays', { recipients: tmp, main_idx: b.mainIdx || 0 }, ['RELAYS=' + csv]);
    };
    $('genMd').classList.add('s');
  };
  window.saveBuoySettingsForm = function () {
    var b = activeBsBuoy(); if (!b) return;
    var rw = parseFloat(S.normDigits($('bsRobotW').value || '')), al = parseFloat(S.normDigits($('bsAncLen').value || '')), aw = parseFloat(S.normDigits($('bsAncW').value || ''));
    var cap = parseFloat(S.normDigits($('bsBatCap').value || ''));
    if (isFinite(rw)) b.robotW = rw;
    if (isFinite(al)) b.ancLen = al;
    if (isFinite(aw)) b.ancW = aw;
    if (isFinite(cap) && cap > 0) b.batCap = cap;
    b.meta = Object.assign({}, b.meta || {}, {
      robotWeightKg: b.robotW, anchorLengthM: b.ancLen, anchorWeightKg: b.ancW, powerCapacityMah: b.batCap
    });
    saveBuoyMeta(b);
    var nextOn = $('swMission').classList.contains('on');
    var ms = $('msStart').value || b.msStart, me = $('msEnd').value || b.msEnd;
    var sec = Math.max(30, ((+$('intH').value || 0) * 3600) + ((+$('intM').value || 0) * 60) + (+$('intS').value || 0));
    var msIso = new Date(ms).toISOString(), meIso = new Date(me).toISOString();
    var parts = ['MISSION=' + (nextOn ? 1 : 0), 'INT=' + sec, 'START=' + fmtUtcCompact(msIso), 'END=' + fmtUtcCompact(meIso)];
    var rStr = relaysStr(b); if (rStr) parts.push('RELAYS=' + rStr);
    if (sec === b.intervalSec && nextOn === !!b.missionOn && ms === String(b.msStart).slice(0, 16) && me === String(b.msEnd).slice(0, 16)) {
      if (b.id === activeBuoyId) applyBuoy(b.id);
      toastKey('saved');
      return;
    }
    var sms = 'RAYKA:SET,ID=' + b.id + ',' + parts.join(',');
    dispatchCommandSms(T('bsHeading'), sms, b, function () {
      b.missionOn = nextOn; b.msStart = ms; b.msEnd = me; b.intervalSec = sec;
      b.meta = Object.assign({}, b.meta || {}, { missionOn: nextOn, missionStart: msIso, missionEnd: meIso, intervalSeconds: sec });
      saveBuoyMeta(b);
      if (b.id === activeBuoyId) applyBuoy(b.id);
    }, null, sec !== b.intervalSec ? 'interval' : 'mission', sec !== b.intervalSec ? { seconds: sec } : { on: nextOn, start: msIso, end: meIso }, parts);
  };

  /* ---------------- iPhone Offline & Online SMS File/Clipboard Parser ---------------- */
  function parseAndApplySayraSms(rawText, srcLabel, opts) {
    opts = opts || {};
    var lines = String(rawText || '').split(/\r?\n/);
    var count = 0, dup = 0;
    lines.forEach(function (ln) {
      ln = ln.trim();
      if (!/RA[IY]KA:/i.test(ln)) return;
      var parsed = S.parseRaykaSms ? S.parseRaykaSms(ln, buoys) : null;
      if (!parsed) return;
      var isDup = smsInbox.some(function (m) {
        if (m.body === ln) return true;
        if (parsed.telemetry && m.buoyId && m.tsMs && m.buoyId === parsed.buoyId && m.tsMs === parsed.tsMs) return true;
        return false;
      });
      if (isDup) { dup++; return; }

      smsInbox.unshift({
        sender: srcLabel || 'iPhone SMS',
        ts: Date.now(),
        tsMs: parsed.tsMs,
        buoyId: parsed.buoyId,
        body: ln,
        uploadBody: parsed.uploadBody,
        syncedMain: false
      });
      count++;

      var target = buoys.find(function (b) { return b.id === parsed.buoyId; });
      if (parsed.pair === 'OK' && target) {
        target.pairStatus = target.hasData ? 'has_data' : 'connected';
        target.pairError = null;
      } else if (parsed.pair === 'FAIL' && target) {
        target.pairError = 'rejected';
      }
      if (parsed.ack) {
        if (S.updateOutboxAck) S.updateOutboxAck(parsed.ack, true, parsed.buoyId);
        smsOutbox.forEach(function (o) { if (o.seq === parsed.ack || o.status === 'wait') o.status = 'acked'; });
      }
      if (parsed.nack) {
        if (S.updateOutboxAck) S.updateOutboxAck(parsed.nack, false, parsed.buoyId);
        smsOutbox.forEach(function (o) { if (o.seq === parsed.nack) o.status = 'rejected'; });
      }
      if (parsed.telemetry) {
        applyTelemetryRecord(parsed.telemetry, { alreadyOnServer: false, silent: !!opts.silent, allowPending: true });
      }
      if (parsed.alerts && parsed.alerts.length && target) {
        if (parsed.alerts.indexOf('leak') >= 0) {
          setTimeout(function () { activeBuoyId = target.id; applyBuoy(target.id); showAlert('leak', parsed.telemetry); }, 150);
        } else if (parsed.alerts.indexOf('battery') >= 0) {
          setTimeout(function () { activeBuoyId = target.id; applyBuoy(target.id); showAlert('bat', parsed.telemetry); }, 150);
        }
      }
    });
    if (S.saveInbox) S.saveInbox(smsInbox);
    if (S.saveOutbox) S.saveOutbox(smsOutbox);
    renderSmsLists();

    if (count > 0) {
      applyBuoy(activeBuoyId);
      if (!opts.silent) {
        toastKey('smsImported', 'ok', { n: F(count) });
        fireOsNotification(T('smsPushTitle'), T('smsPushBody', { n: F(count) }), 'sayra-sms');
      }
      if (connMode === 'online' && navigator.onLine !== false && role === 'host' && S.syncAllToCloud) {
        S.syncAllToCloud({ connMode: 'online', role: role, force: true }).then(function () {
          loadFleetFromServer();
          fetchLatestTelemetryForAllBuoys();
        });
      }
    } else if (dup > 0 && !opts.silent) toastKey('smsAllDup', 'info');
    else if (!opts.silent) toastKey('smsNoValid', 'err');
    return count;
  }

  window.pickSmsFileAndImport = function () {
    var inp = document.createElement('input');
    inp.type = 'file'; inp.multiple = true; inp.accept = '.txt,.log,.csv,text/plain';
    inp.onchange = function () {
      var files = [].slice.call(inp.files || []);
      if (!files.length) return;
      var texts = [], left = files.length;
      files.forEach(function (file) {
        var fr = new FileReader();
        fr.onload = function () {
          texts.push(fr.result || '');
          if (--left === 0) parseAndApplySayraSms(texts.join('\n'), 'inbox.txt');
        };
        fr.readAsText(file);
      });
    };
    inp.click();
  };

  window.readSmsClipboardOrSheet = function () {
    if (navigator.clipboard && navigator.clipboard.readText) {
      navigator.clipboard.readText().then(function (txt) {
        if (txt && /RA[IY]KA:/i.test(txt)) { parseAndApplySayraSms(txt, 'Clipboard'); return; }
        openSmsImportSheet();
      }).catch(openSmsImportSheet);
    } else openSmsImportSheet();
  };

  window.openSmsImportSheet = function () {
    $('genMdBox').innerHTML = '<div class="md-head"><h4>' + esc(T('fabRead')) + ' — iPhone SMS</h4><button type="button" class="ib" style="width:32px;height:32px" onclick="closeMd(\'genMd\')">✕</button></div>' +
      '<div class="f-stack">' +
        '<p class="note-muted">' + esc(T('smsScDesc')) + '</p>' +
        '<button type="button" class="btn btn-ok" id="btnPickInboxTxt">' + esc(T('smsFileBtn')) + '</button>' +
        '<textarea class="inp ltr" id="smsTestTxt" rows="3" placeholder="RAYKA:ID=...,LAT=...,LON=...,BAT=...,LEAK=0"></textarea>' +
        '<button type="button" class="btn btn-pri" id="btnRunSmsImport">' + esc(T('sendBtn')) + '</button>' +
      '</div>';
    $('btnPickInboxTxt').onclick = function () { closeMd('genMd'); pickSmsFileAndImport(); };
    $('btnRunSmsImport').onclick = function () {
      if (parseAndApplySayraSms($('smsTestTxt').value, 'Shortcut') > 0) closeMd('genMd');
    };
    $('genMd').classList.add('s');
  };

  if ($('sxReadFab')) $('sxReadFab').onclick = function () { this.classList.remove('pulse'); readSmsClipboardOrSheet(); };

  function renderSmsLists() {
    if ($('smsOutboxList')) $('smsOutboxList').innerHTML = smsOutbox.length ? smsOutbox.map(function (m) {
      var col = m.status === 'acked' ? 'var(--gr)' : m.status === 'rejected' ? 'var(--rd)' : 'var(--am)';
      var lbl = m.status === 'acked' ? 'ACK' : m.status === 'rejected' ? 'NACK' : T('waitAck');
      var href = S.buildSmsHref ? S.buildSmsHref(m.phone, m.body) : '#';
      return '<div class="sms-item"><div style="display:flex;justify-content:space-between;align-items:center"><span class="ltr">' + esc(m.phone) + '</span><span>' + esc(fmtSmsTs(m.ts)) + ' <span class="pill-badge" style="--c:' + col + '">' + esc(lbl) + '</span></span></div><code>' + esc(m.body) + '</code><a class="btn btn-sm" href="' + href + '">Messages</a></div>';
    }).join('') : '<p class="note-muted">—</p>';
    if ($('smsInboxList')) $('smsInboxList').innerHTML = smsInbox.length ? smsInbox.map(function (m) {
      var syncBadge = m.syncedMain ? '<span class="pill-badge" style="--c:var(--gr)">✓ Cloud</span>' : '<span class="pill-badge" style="--c:var(--am)">Pending</span>';
      return '<div class="sms-item"><div style="display:flex;justify-content:space-between;align-items:center"><span class="ltr">' + esc(m.sender) + '</span><span>' + esc(fmtSmsTs(m.ts)) + ' ' + syncBadge + '</span></div><code>' + esc(m.body) + '</code></div>';
    }).join('') : '<p class="note-muted">—</p>';
  }
  window.clearSmsHistory = function () {
    smsOutbox = []; smsInbox = [];
    if (S.saveOutbox) S.saveOutbox([]);
    if (S.saveInbox) S.saveInbox([]);
    renderSmsLists();
  };

  var IOS_SHORTCUT_URL = 'https://www.icloud.com/shortcuts/236fa3bf8cee4aaab1e27d4e4195ee7f';
  var REAL_FILM_STEPS = [
    { img: 'guide/ios-auto-1.webp', x: 50.0, y: 92.2 },
    { img: 'guide/ios-auto-2.webp', x: 24.4, y: 56.8 },
    { img: 'guide/ios-auto-3.webp', x: 35.0, y: 92.2 },
    { img: 'guide/ios-auto-4.webp', x: 18.2, y: 32.8, x2: 28.9, y2: 26.4 },
    { img: 'guide/ios-auto-5.webp', x: 35.0, y: 87.0, x2: 68.2, y2: 27.4 },
    { img: 'guide/ios-auto-6.webp', x: 36.0, y: 24.6 },
    { img: 'guide/ios-auto-7.webp', x: 32.0, y: 27.6 },
    { img: 'guide/ios-auto-8.webp', x: 74.7, y: 59.0 },
    { img: 'guide/ios-auto-9.webp', x: 48.0, y: 57.4, x2: 9.7, y2: 7.8 }
  ];
  window.openShortcutInstaller = function () {
    toastKey('scInstalled', 'ok');
    var w = null;
    try { w = window.open(IOS_SHORTCUT_URL, '_blank'); } catch (e) {}
    if (!w) { try { location.href = IOS_SHORTCUT_URL; } catch (e) {} }
  };
  window.copyKeywordAndOpenShortcuts = function () {
    copyText('RAYKA:');
    toast(lang === 'en' ? 'Copied RAYKA: & opening Apple Shortcuts…' : lang === 'ar' ? 'تم نسخ RAYKA: وفتح تطبيق Shortcuts…' : 'عبارت RAYKA: کپی شد؛ در حال باز کردن اپ Shortcuts آیفون…', 'ok');
    setTimeout(function () { try { location.href = 'shortcuts://'; } catch (e) {} }, 250);
  };
  var filmTimers = {};
  function mountIosFilmPlayer(targetId) {
    var host = $(targetId); if (!host) return;
    if (filmTimers[targetId]) { clearInterval(filmTimers[targetId]); delete filmTimers[targetId]; }
    var caps = lang === 'en' ? [
      'Open Apple Shortcuts -> tap Automation at the bottom.',
      'Tap + or Create Personal Automation -> Message (green icon).',
      'Tap Message in Communication triggers.',
      'Switch Sender to Message, tap Contains, type RAYKA:, pick Run Immediately.',
      'Select Run Shortcut -> search/tap SAYRA-SMS.',
      'Pick SAYRA-SMS from the shortcuts list.',
      'Expand arrow next to SAYRA-SMS -> tap Input -> Choose Variable.',
      'Select Shortcut Input as input.',
      'Tap Done so the Automation turns ON.'
    ] : lang === 'ar' ? [
      'افتح تطبيق Shortcuts ← انتقل لتبويب Automation.',
      'اضغط + واختر Create Personal Automation ← Message.',
      'اختر المشغّل Message (الرسائل).',
      'تأكد من اختيار Message، اكتب RAYKA: واختر Run Immediately.',
      'اختر Run Shortcut وحدد SAYRA-SMS.',
      'اختر SAYRA-SMS من القائمة.',
      'افتح السهم واختر Choose Variable أمام Input.',
      'حدد Shortcut Input.',
      'اضغط Done لحفظ الربط التلقائي.'
    ] : [
      'اپ Shortcuts آیفون را باز کنید و به تب Automation در پایین بروید.',
      'روی + بزنید و گزینهٔ Create Personal Automation را انتخاب کنید.',
      'روی Message (آیکون سبز پیامک) ضربه بزنید.',
      'در فیلد Message Contains دقیقاً RAYKA: بنویسید و Run Immediately را بزنید.',
      'در مرحله بعد روی Run Shortcut بزنید.',
      'شورت‌کات SAYRA-SMS را از لیست انتخاب کنید.',
      'فلش کنار SAYRA-SMS را باز کنید و مقابل Input روی Choose Variable بزنید.',
      'گزینهٔ Shortcut Input را به‌عنوان ورودی انتخاب کنید.',
      'در پایان Done را بزنید تا اتصال خودکار فعال شود.'
    ];
    var uid = targetId.replace(/[^a-z0-9]/gi, '');
    var cur = 0, playing = true;
    var imgs = REAL_FILM_STEPS.map(function (st, idx) {
      return '<img class="sx-real-img' + (idx === 0 ? ' on' : '') + '" src="' + st.img + '" alt="Step ' + (idx + 1) + '">';
    }).join('');
    var dots = REAL_FILM_STEPS.map(function (_, idx) {
      return '<button type="button" class="sx-sca-dot' + (idx === 0 ? ' on' : '') + '" data-fi="' + idx + '">' + F(idx + 1) + '</button>';
    }).join('');
    host.innerHTML =
      '<div class="sx-sc-anim">' +
        '<div class="sx-sca-head">' +
          '<span class="sx-sca-title">' + (lang === 'en' ? 'Interactive Setup Film' : lang === 'ar' ? 'فيديو الخطوات التفاعلي' : 'فیلم آموزشی مراحل آیفون') + '</span>' +
          '<span class="sx-sca-stepcnt" id="' + uid + 'Cnt"></span>' +
        '</div>' +
        '<div class="sx-sca-prog"><div class="sx-sca-prog-in" id="' + uid + 'Prog"></div></div>' +
        '<div class="sx-real-wrap"><div class="sx-real-phone" id="' + uid + 'Phone">' + imgs +
          '<span class="sx-tap-dot" id="' + uid + 'T1"></span>' +
          '<span class="sx-tap-dot alt" id="' + uid + 'T2" style="display:none"></span>' +
        '</div></div>' +
        '<div class="sx-sca-cap" id="' + uid + 'Cap"></div>' +
        '<div class="sx-sca-ctrls">' +
          '<button type="button" class="sx-sca-btn" id="' + uid + 'Prev">‹</button>' +
          '<button type="button" class="sx-sca-btn play" id="' + uid + 'Play">❚❚</button>' +
          '<button type="button" class="sx-sca-btn" id="' + uid + 'Next">›</button>' +
        '</div>' +
        '<div class="sx-sca-dots">' + dots + '</div>' +
      '</div>';
    var imgEls = host.querySelectorAll('.sx-real-img'), dotEls = host.querySelectorAll('.sx-sca-dot');
    var draw = function (idx) {
      cur = (idx + REAL_FILM_STEPS.length) % REAL_FILM_STEPS.length;
      var s = REAL_FILM_STEPS[cur];
      for (var i = 0; i < imgEls.length; i++) { imgEls[i].classList.toggle('on', i === cur); dotEls[i].classList.toggle('on', i === cur); }
      $(uid + 'Cap').textContent = caps[cur] || '';
      $(uid + 'Cnt').textContent = F(cur + 1) + ' / ' + F(REAL_FILM_STEPS.length);
      $(uid + 'Prog').style.width = (((cur + 1) / REAL_FILM_STEPS.length) * 100).toFixed(1) + '%';
      $(uid + 'T1').style.left = s.x + '%'; $(uid + 'T1').style.top = s.y + '%';
      if (s.x2 != null && s.y2 != null) { $(uid + 'T2').style.display = 'block'; $(uid + 'T2').style.left = s.x2 + '%'; $(uid + 'T2').style.top = s.y2 + '%'; }
      else $(uid + 'T2').style.display = 'none';
    };
    var restartTimer = function () {
      if (filmTimers[targetId]) { clearInterval(filmTimers[targetId]); delete filmTimers[targetId]; }
      if (playing) filmTimers[targetId] = setInterval(function () { if (document.body.contains(host)) draw(cur + 1); else clearInterval(filmTimers[targetId]); }, 3200);
    };
    [].forEach.call(dotEls, function (dBtn) { dBtn.onclick = function () { draw(+this.dataset.fi); restartTimer(); }; });
    $(uid + 'Prev').onclick = function () { draw(cur - 1); restartTimer(); };
    $(uid + 'Next').onclick = function () { draw(cur + 1); restartTimer(); };
    $(uid + 'Play').onclick = function () { playing = !playing; this.textContent = playing ? '❚❚' : '▶'; restartTimer(); };
    $(uid + 'Phone').onclick = function () { this.classList.toggle('zoom'); };
    draw(0); restartTimer();
  }
  window.openIosWizardModal = function () {
    $('genMdBox').innerHTML =
      '<div class="md-head"><h4>' + esc(T('smsWizBtn')) + '</h4><button type="button" class="ib" style="width:32px;height:32px" onclick="closeMd(\'genMd\')">✕</button></div>' +
      '<div class="f-stack">' +
        '<button type="button" class="btn btn-pri" onclick="openShortcutInstaller()">' + esc(T('smsScInstallBtn')) + '</button>' +
        '<div id="wizFilmMount"></div>' +
        '<button type="button" class="btn btn-sm btn-warn" onclick="copyKeywordAndOpenShortcuts()">' + esc(T('smsOpenAutoBtn')) + '</button>' +
      '</div>';
    $('genMd').classList.add('s');
    mountIosFilmPlayer('wizFilmMount');
  };

  /* ---------------- Support (Full v4.6 Rows), Fleet Modals & Sheets ---------------- */
  function renderSupport() {
    var rows = [
      ['pin', 'var(--bl)', T('supWork'), { fa: 'یزد / بلوار دانشگاه / دانشگاه یزد', en: 'Yazd / University Blvd / Yazd University', ar: 'يزد / شارع الجامعة / جامعة يزد' }, ''],
      ['shield', 'var(--vi)', T('supLeadElec'), { fa: 'سید امیر شهیدی', en: 'Seyed Amir Shahidi', ar: 'سيد أمير شهيدي' }, ''],
      ['bolt', 'var(--am)', T('supElec'), { fa: 'سید امیر حسین محسنی', en: 'Seyed Amir Hossein Mohseni', ar: 'سيد أمير حسين محسني' }, ''],
      ['gear', 'var(--aq)', T('supMech'), { fa: 'علی فرچ‌نژاد', en: 'Ali Farajnejad', ar: 'علي فرج‌نژاد' }, ''],
      ['code', 'var(--gr)', T('supDev'), { fa: 'سید امیر شهیدی', en: 'Seyed Amir Shahidi', ar: 'سيد أمير شهيدي' }, ''],
      ['phone', 'var(--gr)', T('supPhone'), '09135383485', 'tel:09135383485'],
      ['github', 'var(--tx)', T('supGithub'), 'https://github.com/amirshahidi3500', 'https://github.com/amirshahidi3500']
    ];
    $('supportList').innerHTML = rows.map(function (r) {
      var val = typeof r[3] === 'object' ? (r[3][lang] || r[3].fa) : r[3];
      var isLtr = !!r[4];
      var inner = '<div class="hi" style="--c:' + r[1] + '">' + I(r[0]) + '</div><div><small>' + esc(r[2]) + '</small><b class="' + (isLtr ? 'ltr' : '') + '">' + esc(val) + '</b></div>';
      return r[4] ? '<a class="sup-row" href="' + r[4] + '"' + (r[4].indexOf('http') === 0 ? ' target="_blank" rel="noopener"' : '') + '>' + inner + '</a>' : '<div class="sup-row">' + inner + '</div>';
    }).join('');
  }

  async function callPair(action, buoyId, extra) {
    if (!S.sb || !S.ready) return { error: 'no-supabase' };
    try {
      var res = await S.sb.functions.invoke('buoy-pair', { body: Object.assign({ action: action, buoy_id: buoyId }, extra || {}) });
      if (res.error) return { error: res.error.message || 'error' };
      return res.data || {};
    } catch (e) { return { error: String(e) }; }
  }

  function startPairPoll() {
    clearInterval(pairPollTimer); pairPollTimer = null;
    if (!buoys.some(function (b) { return b.pairStatus === 'pending_buoy'; })) return;
    pairPollTimer = setInterval(async function () {
      if (!S.sb || !S.ready || !currentUser || navigator.onLine === false) { clearInterval(pairPollTimer); pairPollTimer = null; return; }
      var pend = buoys.filter(function (b) { return b.pairStatus === 'pending_buoy'; }).map(function (b) { return b.id; });
      if (!pend.length) { clearInterval(pairPollTimer); pairPollTimer = null; return; }
      var res = await S.sb.from('buoys').select('id, pair_status, pair_error').in('id', pend);
      if (res.error || !res.data) return;
      var changed = false;
      res.data.forEach(function (row) {
        var b = buoys.find(function (x) { return x.id === row.id; }); if (!b) return;
        if (row.pair_status !== b.pairStatus || (row.pair_error || null) !== (b.pairError || null)) {
          b.pairStatus = row.pair_status; b.pairError = row.pair_error || null; changed = true;
          if (row.pair_status === 'connected') toast((b.name || b.id) + ' ✓', 'ok');
        }
      });
      if (changed) { persistBuoySnapshot(); renderFleet(); }
      if (!buoys.some(function (b) { return b.pairStatus === 'pending_buoy'; })) { clearInterval(pairPollTimer); pairPollTimer = null; }
    }, 8000);
  }

  window.openModal = function (kind, buoyId) {
    if (kind === 'addBuoyModal') {
      var rels = Array.from(new Set(buoys.map(function (x) { return x.relay; }).concat([(currentUser && currentUser.mobile) || '']).filter(Boolean)));
      $('genMdBox').innerHTML = '<div class="md-head"><h4>' + esc(T('nbTitle')) + '</h4><button type="button" class="ib" style="width:32px;height:32px" onclick="closeMd(\'genMd\')">✕</button></div>' +
        '<div class="f-stack">' +
          '<div><label class="df-lbl" for="nbN">' + esc(T('nbName')) + '</label><input class="inp" id="nbN" placeholder="' + esc(T('nbName')) + '"></div>' +
          '<div><label class="df-lbl" for="nbS">' + esc(T('nbSim')) + '</label><input class="inp ltr" id="nbS" type="tel" inputmode="tel" placeholder="09xxxxxxxxx"></div>' +
          '<div><label class="df-lbl" for="nbRSel">' + esc(T('nbRelay')) + '</label>' +
            '<select class="sel ltr" id="nbRSel">' + rels.map(function (r) { return '<option value="' + esc(r) + '">' + esc(r) + '</option>'; }).join('') + '<option value="__new">' + esc(T('nbRelayNew')) + '</option></select>' +
            '<input class="inp ltr" id="nbR" type="tel" inputmode="tel" placeholder="09xxxxxxxxx" style="display:' + (rels.length ? 'none' : 'block') + ';margin-top:6px">' +
          '</div>' +
          '<div><label class="df-lbl" for="nbP">' + esc(T('nbPass')) + '</label><input class="inp ltr" id="nbP" maxlength="16" placeholder="SAYRA123"><p class="note-muted" style="margin-top:4px">' + esc(T('nbPassHint')) + '</p></div>' +
          '<p class="note-muted">' + esc(T('nbLocHint')) + '</p>' +
          '<div class="md-acts"><button type="button" class="btn" onclick="closeMd(\'genMd\')">' + esc(T('cancelBtn')) + '</button><button type="button" class="btn btn-ok" id="btnNbSaveReal" onclick="addDemoBuoy()">' + esc(T('nbSave')) + '</button></div>' +
        '</div>';
      $('nbRSel').onchange = function () { $('nbR').style.display = this.value === '__new' ? 'block' : 'none'; };
    } else if (kind === 'editModal') {
      var b = buoys.find(function (x) { return x.id === buoyId; }) || curB();
      if (!b) return;
      $('genMdBox').innerHTML = '<div class="md-head"><h4>' + esc(T('menuEdit')) + '</h4><button type="button" class="ib" style="width:32px;height:32px" onclick="closeMd(\'genMd\')">✕</button></div>' +
        '<div class="f-stack"><label class="df-lbl">ID</label><input class="inp ltr" disabled value="' + esc(b.id) + '">' +
        '<label class="df-lbl">' + esc(T('nbName')) + '</label><input class="inp" id="ebN" value="' + esc(bName(b)) + '">' +
        '<label class="df-lbl">' + esc(T('nbRelay')) + '</label><input class="inp ltr" id="ebR" value="' + esc(b.relay) + '">' +
        '<button type="button" class="btn btn-pri" onclick="saveDemoEdit(\'' + esc(b.id) + '\')">' + esc(T('saveBtn')) + '</button></div>';
    } else if (kind === 'pairPassModal') {
      var pb = buoys.find(function (x) { return x.id === buoyId; }) || curB();
      $('genMdBox').innerHTML = '<div class="md-head"><h4>' + esc(T('nbPass')) + '</h4><button type="button" class="ib" style="width:32px;height:32px" onclick="closeMd(\'genMd\')">✕</button></div>' +
        '<div class="f-stack"><p class="note-muted">' + esc(pb ? pb.id : buoyId) + '</p>' +
        '<input class="inp ltr" id="ppPass" maxlength="16" placeholder="••••">' +
        '<button type="button" class="btn btn-warn" id="btnPairResend">' + esc(T('sendBtn')) + '</button></div>';
      $('btnPairResend').onclick = async function () {
        var pw = ($('ppPass').value || '').trim();
        if (pw.length < 4 || pw.length > 16) { toastKey('nbErrPass', 'err'); return; }
        this.disabled = true;
        var r = await callPair('resend_sms', buoyId, { pass: pw });
        this.disabled = false;
        if (r.error || r.state === 'queue_failed' || r.state === 'bad_pass') { toastKey('nbErrPass', 'err'); return; }
        if (pb) { pb.pairStatus = 'pending_buoy'; pb.pairError = null; }
        renderFleet(); startPairPoll(); closeMd('genMd'); toastKey('saved');
      };
    } else if (kind === 'verifyModal') {
      $('genMdBox').innerHTML = '<div class="md-head"><h4>' + esc(T('menuVerify')) + '</h4><button type="button" class="ib" style="width:32px;height:32px" onclick="closeMd(\'genMd\')">✕</button></div>' +
        '<div class="f-stack"><p class="note-muted" id="vbInfoTxt">' + esc((currentUser && currentUser.email) || buoyId) + '</p>' +
        '<input class="inp ltr" id="vbCodeInp" inputmode="numeric" style="text-align:center;font-size:1.2rem;letter-spacing:.3em" placeholder="••••••">' +
        '<div style="display:flex;gap:8px"><button type="button" class="btn btn-warn" style="flex:1" id="btnVerifyBuoy">' + esc(T('btnActivate')) + '</button>' +
        '<button type="button" class="btn" id="btnResendVerifyBuoy">' + esc(T('btnResendCode')) + '</button></div></div>';
      callPair('send', buoyId).then(function (r) {
        if (r && r.state === 'connected') {
          var xb = buoys.find(function (i) { return i.id === buoyId; });
          if (xb) xb.pairStatus = 'connected';
          renderFleet(); closeMd('genMd');
        }
      });
      $('btnResendVerifyBuoy').onclick = function () { callPair('send', buoyId).then(function () { toastKey('codeResent', 'info'); }); };
      $('btnVerifyBuoy').onclick = async function () {
        var code = S.normDigits($('vbCodeInp').value || '').replace(/\D/g, '');
        if (code.length < 6) { toastKey('errWrongCode', 'err'); return; }
        this.disabled = true;
        var r = await callPair('confirm', buoyId, { code: code });
        this.disabled = false;
        if (r.error || (r.state !== 'pending_buoy' && r.state !== 'connected')) { toastKey('errWrongCode', 'err'); return; }
        var x = buoys.find(function (i) { return i.id === buoyId; });
        if (x) x.pairStatus = r.state;
        persistBuoySnapshot(); renderFleet(); startPairPoll(); closeMd('genMd'); toastKey('saved');
      };
    }
    $('genMd').classList.add('s');
  };
  window.addDemoBuoy = async function () {
    var sim = S.cleanPhone($('nbS').value || '');
    var rSel = $('nbRSel').value;
    var relay = S.cleanPhone(rSel === '__new' || !rSel ? $('nbR').value : rSel);
    var pass = ($('nbP').value || '').trim();
    var name = ($('nbN').value || '').trim() || T('buoyPrefix');
    if (!/^(\+?\d{10,15}|09\d{9})$/.test(sim)) { toast(lang === 'en' ? 'Invalid buoy SIM' : 'شماره سیم‌کارت بویه معتبر نیست', 'err'); return; }
    if (!/^(\+?\d{10,15}|09\d{9})$/.test(relay)) { toast(lang === 'en' ? 'Invalid relay number' : 'شماره موبایل واسط معتبر نیست', 'err'); return; }
    if (pass.length < 4 || pass.length > 16) { toastKey('nbErrPass', 'err'); return; }
    if (sim === relay) { toastKey('nbErrSame', 'err'); return; }
    if (!S.sb || !S.ready || navigator.onLine === false) { toastKey('errNet', 'err'); return; }

    var btn = $('btnNbSaveReal'); if (btn) btn.disabled = true;
    try {
      var res = await S.sb.rpc('create_buoy', {
        p_sim_number: sim, p_name: name, p_location_name: '—', p_lat: 0, p_lon: 0,
        p_relay_phone: relay, p_pair_pass: pass
      });
      if (res.error || !res.data) { toast((res.error && res.error.message) || T('errNet'), 'err'); return; }
      var row = Array.isArray(res.data) ? res.data[0] : res.data;
      var nb = makeEmptyBuoy(row);
      nb.sim = sim; nb.relay = relay; nb.recipients = [relay]; nb.mainIdx = 0;
      nb.meta = Object.assign({}, nb.meta || {}, { buoySim: sim, relayPhone: relay, recipients: [relay], mainIdx: 0, autoLoc: true });
      buoys.push(nb);
      if (!activeBuoyId) activeBuoyId = nb.id;
      saveBuoyMeta(nb);
      renderFleet();
      closeMd('genMd');
      toastKey('saved');
      setTimeout(function () { openModal('verifyModal', nb.id); }, 250);
    } finally {
      if (btn) btn.disabled = false;
    }
  };
  window.saveDemoEdit = function (id) {
    var b = buoys.find(function (x) { return x.id === id; }); if (!b) return;
    var nn = $('ebN').value.trim(); if (nn) b.name = nn;
    var newRel = S.cleanPhone($('ebR').value.trim());
    closeMd('genMd');
    saveBuoyMeta(b, { name: b.name });
    if (newRel && newRel !== b.relay) {
      var list = (b.recipients || []).slice();
      var oi = list.indexOf(b.relay);
      if (oi >= 0) list[oi] = newRel; else list.push(newRel);
      var csv = [newRel].concat(list.filter(function (x) { return x !== newRel; })).join(';');
      dispatchCommandSms(lang === 'en' ? 'Primary Relay' : 'تغییر شماره واسط', 'RAYKA:SET,ID=' + b.id + ',RELAYS=' + csv, b, function () {
        b.recipients = list; b.mainIdx = list.indexOf(newRel); b.relay = newRel;
        b.meta = Object.assign({}, b.meta || {}, { recipients: list, mainIdx: b.mainIdx, relayPhone: newRel });
        saveBuoyMeta(b, { relay_phone: newRel });
        renderFleet(); applyBuoy(activeBuoyId);
      }, null, 'relays', { recipients: list, main_idx: list.indexOf(newRel) }, ['RELAYS=' + csv]);
    } else {
      renderFleet(); applyBuoy(activeBuoyId); toastKey('saved');
    }
  };
  window.closeMd = function (id) { $(id).classList.remove('s'); };

  /* ---------------- Mode Sheet & Share Wizard ---------------- */
  var msView = 'pick', msReason = '';
  window.openModeSheet = function (opts) {
    msView = 'pick'; msReason = (opts && opts.reason) || ''; renderModeSheet();
    $('sxms').classList.add('show');
    requestAnimationFrame(function () { requestAnimationFrame(function () { $('sxms').classList.add('open'); }); });
  };
  window.closeModeSheet = function () {
    $('sxms').classList.remove('open');
    setTimeout(function () { $('sxms').classList.remove('show'); }, 350);
  };
  function renderModeSheet() {
    var nearT = lang === 'en' ? 'Near Buoy' : lang === 'ar' ? 'قريب من العوامة' : 'نزدیک بویه';
    var nearSubT = lang === 'en' ? 'Direct Wi-Fi (192.168.4.1)' : lang === 'ar' ? 'واي فاي مباشر للعوامة' : 'وای‌فای مستقیم بویه';
    var farT = lang === 'en' ? 'Far from Buoy' : lang === 'ar' ? 'بعيد عن العوامة' : 'دور از بویه';
    var farSubT = lang === 'en' ? 'SMS Relay / Proxy Phone' : lang === 'ar' ? 'عبر رسائل SMS أو هاتف وسيط' : 'از طریق پیامک یا گوشی گیرنده';
    var farSelfT = lang === 'en' ? 'This Phone Receives SMS' : lang === 'ar' ? 'هذا الهاتف يستلم الرسائل' : 'خود گوشی گیرنده پیامک';
    var farSelfSubT = lang === 'en' ? 'Read directly from iPhone File / Clipboard' : lang === 'ar' ? 'قراءة مباشرة من ملف الآيفون' : 'خواندن مستقیم پیامک در آیفون';
    var farProxyT = lang === 'en' ? 'Connect to Receiver Phone' : lang === 'ar' ? 'الاتصال بالهاتف المستلم' : 'متصل به گوشی گیرنده پیامک';
    var farProxySubT = lang === 'en' ? 'Local Hotspot Link of Receiver Phone' : lang === 'ar' ? 'رابط نقطة اتصال الهاتف المستلم' : 'از طریق هات‌اسپات گوشی گیرنده';
    var subDesc = msReason === 'nonet' ? T('sheetNoNet') : T('connDesc');
    var h = '<div class="gr"></div><h4 style="font-weight:800;margin-bottom:4px">' + esc(T('offlineShort')) + '</h4><p class="note-muted" style="margin-bottom:12px">' + esc(subDesc) + '</p>';
    if (msView === 'pick') {
      h += '<div class="sh-grid">' +
        '<button type="button" class="sh-cd" id="msNearBtn"><div class="sh-an near"><i class="bu">' + I('life', 24) + '</i><i class="wv">' + I('wave', 18) + '</i><i class="wv w2">' + I('wave', 18) + '</i><i class="wv w3">' + I('wave', 18) + '</i><i class="ph">' + I('phone', 22) + '</i></div><b>' + esc(nearT) + '</b><small>' + esc(nearSubT) + '</small></button>' +
        '<button type="button" class="sh-cd" id="msFarBtn"><div class="sh-an far"><i class="tw">' + I('tw', 22) + '</i><span class="ln"></span><i class="ev">' + I('sms', 17) + '</i><i class="ph">' + I('phone', 22) + '</i></div><b>' + esc(farT) + '</b><small>' + esc(farSubT) + '</small></button>' +
      '</div>';
    } else if (msView === 'far') {
      h += '<div class="sh-grid">' +
        '<button type="button" class="sh-cd sg" id="msFarSelfBtn"><div class="sh-an fs"><i class="tw">' + I('tw', 22) + '</i><i class="sm">' + I('sms', 18) + '</i><i class="ph">' + I('phone', 22) + '</i></div><b>' + esc(farSelfT) + '</b><small>' + esc(farSelfSubT) + '</small></button>' +
        '<button type="button" class="sh-cd" id="msFarProxyBtn"><div class="sh-an fp"><i class="p1">' + I('phone', 22) + '</i><i class="wv">' + I('wave', 18) + '</i><i class="wv w2">' + I('wave', 18) + '</i><i class="wv w3">' + I('wave', 18) + '</i><i class="p2">' + I('phone', 22) + '</i></div><b>' + esc(farProxyT) + '</b><small>' + esc(farProxySubT) + '</small></button>' +
      '</div><div style="margin-top:10px"><button type="button" class="btn btn-sm" id="msBackBtn">' + esc(T('backBtn')) + '</button></div>';
    } else if (msView === 'hostlink') {
      h += '<div class="sh-st"><b>' + esc(farProxyT) + '</b><p class="note-muted" style="margin:6px 0 8px">' + esc(lang === 'en' ? 'Join the receiver phone hotspot, then enter the local URL displayed on the receiver phone (or ask the host to add your SIM in Buoy Relay Numbers):' : lang === 'ar' ? 'اتصل بنقطة اتصال الهاتف المستلم وأدخل الرابط المحلي:' : 'ابتدا به هات‌اسپات گوشی گیرنده وصل شوید و آدرس محلی نمایش‌داده‌شده را وارد کنید (یا از میزبان بخواهید شماره شما را در لیست واسط ثبت کند):') + '</p>' +
        '<input class="inp inp-sm ltr" id="msProxyUrl" value="' + esc(localServerUrl) + '" placeholder="http://192.168.43.1:8080">' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">' +
          '<button type="button" class="btn btn-sm btn-ok" id="msProxyConnBtn">' + esc(T('stConnected') + ' / PWA') + '</button>' +
          '<button type="button" class="btn btn-sm" id="msOpenProxyTabBtn">' + esc(lang === 'en' ? 'Open Receiver Link' : 'باز کردن لینک گیرنده') + '</button>' +
          '<button type="button" class="btn btn-sm" id="msBackFarBtn">' + esc(T('backBtn')) + '</button>' +
        '</div></div>';
    } else {
      h += '<div class="sh-st"><b>' + esc(T('llWifiJoin')) + '</b><br>SSID: <code class="ltr">SAYRA-Buoy</code> &nbsp; ' + esc(T('wifiPass')) + ' <code class="ltr">SAYRA-1405</code>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">' +
          '<button type="button" class="btn btn-sm btn-ok" id="msEspBtn">192.168.4.1</button>' +
          '<button type="button" class="btn btn-sm" id="msEspOpenBtn">' + esc(lang === 'en' ? 'Open 192.168.4.1' : 'باز کردن پنل بویه') + '</button>' +
          '<button type="button" class="btn btn-sm" id="msCopyPass">' + esc(T('copyBtn')) + '</button>' +
        '</div></div><div style="margin-top:10px"><button type="button" class="btn btn-sm" id="msBackBtn">' + esc(T('backBtn')) + '</button></div>';
    }
    h += '<div style="display:flex;justify-content:space-between;margin-top:14px">' +
      (connMode !== 'online' ? '<button type="button" class="btn btn-sm btn-pri" id="msOnBtn">' + esc(T('onlineServer')) + '</button>' : '<span></span>') +
      '<button type="button" class="btn btn-sm" onclick="closeModeSheet()">' + esc(T('closeBtn')) + '</button></div>';
    $('sxmsPn').innerHTML = h;
    if ($('msNearBtn')) $('msNearBtn').onclick = function () { msView = 'wifi'; renderModeSheet(); };
    if ($('msFarBtn')) $('msFarBtn').onclick = function () { msView = 'far'; renderModeSheet(); };
    if ($('msFarSelfBtn')) $('msFarSelfBtn').onclick = function () { setConnMode('sms', 'self'); closeModeSheet(); };
    if ($('msFarProxyBtn')) $('msFarProxyBtn').onclick = function () { msView = 'hostlink'; renderModeSheet(); };
    if ($('msProxyConnBtn')) $('msProxyConnBtn').onclick = function () {
      var u = ($('msProxyUrl') && $('msProxyUrl').value || '').trim();
      if (u) {
        localServerUrl = u;
        try { localStorage.setItem('rayka_local_server_url', u); } catch (e) {}
      }
      setConnMode('sms', 'proxy');
      closeModeSheet();
      pollLocalNetwork();
      toastKey('saved');
    };
    if ($('msOpenProxyTabBtn')) $('msOpenProxyTabBtn').onclick = function () {
      var u = ($('msProxyUrl') && $('msProxyUrl').value || '').trim() || localServerUrl;
      if (u) { try { window.open(u, '_blank'); } catch (e) { location.href = u; } }
    };
    if ($('msBackFarBtn')) $('msBackFarBtn').onclick = function () { msView = 'far'; renderModeSheet(); };
    if ($('msEspBtn')) $('msEspBtn').onclick = function () { setConnMode('esp', 'self'); closeModeSheet(); };
    if ($('msEspOpenBtn')) $('msEspOpenBtn').onclick = function () { try { window.open('http://192.168.4.1', '_blank'); } catch (e) { location.href = 'http://192.168.4.1'; } };
    if ($('msCopyPass')) $('msCopyPass').onclick = function () { copyText('SAYRA-1405'); toastKey('copied'); };
    if ($('msBackBtn')) $('msBackBtn').onclick = function () { msView = 'pick'; renderModeSheet(); };
    if ($('msOnBtn')) $('msOnBtn').onclick = function () { setConnMode('online'); closeModeSheet(); };
  }

  /* Exact v4.6 Localized 5-Step Animated Share Wizard (centered Desktop & iPhone) */
  var SX_SHARE = {
    fa: {
      title: 'اشتراک‌گذاری اپ و داشبورد', s1: 'برای چه کسی؟', s2: 'اینترنت دارد؟', s3: 'کجاست؟', s4: 'پیامک بویه را چگونه می‌گیرد؟',
      host: 'میزبان', hostS: 'مدیریت کامل بویه', guest: 'مهمان', guestS: 'فقط مشاهده',
      online: 'آنلاین', onlineS: 'از راه اینترنت و سرور', offline: 'آفلاین', offlineS: 'بدون اینترنت',
      near: 'نزدیک بویه', nearS: 'وصل به وای‌فای خود بویه', far: 'دور از بویه', farS: 'پیامک',
      fphone: 'اتصال به گوشی دریافت‌کننده', fphoneS: 'وای‌فای/هات‌اسپات گوشی‌ای که پیامک را می‌گیرد', fself: 'خودش دریافت‌کننده است', fselfS: 'سیم‌کارت خودش در لیست بویه',
      fnone: 'از همه دور است', fnoneS: 'نه به بویه و نه به گوشی گیرنده دسترسی دارد',
      s5: 'کدام گوشی پیامک بویه را می‌گیرد؟', wthis: 'همین گوشی', wthisS: 'لینک از اشتراک میزبان همین گوشی ساخته می‌شود', wother: 'گوشی دیگر', wotherS: 'گوشی‌ای که الان دست من نیست',
      wifiQ: 'وای‌فای بویه', appQ: 'اپ / داشبورد', stepsT: 'مراحل', qrHint: 'این QR را با دوربین گوشی اسکن کنید.',
      onlineN: 'آیفون: در PWA باز می‌شود. اندروید: اگر اپ نصب باشد همان اپ، وگرنه سایت.',
      nearN: 'اول QR وای‌فای بویه را اسکن کنید و وصل شوید، بعد QR دوم (اپ) را. دسترسی نزدیک بویه برای گوشی متصل به شبکه محلی بویه است.',
      hostPhoneN: 'اول شخص باید به وای‌فای یا هات‌اسپات «گوشی دریافت‌کننده» وصل شود، بعد این QR را اسکن کند.',
      hoN: 'لینک گوشی دیگر از اینجا ساخته نمی‌شود، چون آدرس محلی آن گوشی فقط روی خودش معلوم است. اشتراک باید روی همان گوشی باز شود.',
      selfN: 'شمارهٔ شخص باید در لیست شماره‌های واسط بویه ثبت شود (توسط میزبان). متن زیر را برای ثبت بفرستید:',
      nnN: 'در این وضعیت راهی برای دیدن داده نیست مگر اینکه شماره‌اش در لیست واسط ثبت شود (اپ خودش شماره‌ای اضافه نمی‌کند):',
      guide: 'برای دیدن داده‌های بویه به صورت آفلاین، شمارهٔ موبایل خود را به میزبان بدهید تا در «لیست شماره‌های واسط» بویه ثبت شود.',
      ios: 'آیفون (PWA): لینک آنلاین، لینک گوشی دریافت‌کننده، وای‌فای بویه (192.168.4.1) و پیامک آفلاین از طریق شورت‌کات آیفون پشتیبانی می‌شود.',
      onS1: 'QR را اسکن کنید', onS2: 'اپ/سایت باز می‌شود', onS3: 'وارد شوید یا ثبت‌نام کنید',
      nrS1: 'QR وای‌فای بویه را اسکن و وصل شوید', nrS2: 'QR دوم (اپ) را اسکن کنید', nrS3: 'داشبورد بویه باز می‌شود',
      hpS1: 'گوشی دریافت‌کننده: هات‌اسپات را روشن کنید', hpS2: 'گوشی مقابل: به وای‌فای آن گوشی وصل شود', hpS3: 'QR را اسکن کند تا داشبورد باز شود',
      hoS1: 'روی گوشی دریافت‌کننده، همین «اشتراک‌گذاری» را باز کنید', hoS2: 'همان مسیر را تا QR نهایی بروید', hoS3: 'QR یا لینک را برای او بفرستید',
      sfS1: 'شمارهٔ موبایل شخص را بگیرید', sfS2: 'میزبان آن را در «لیست شماره‌های واسط» ثبت کند', sfS3: 'بویه از این به بعد پیامک را برای او هم می‌فرستد'
    },
    en: {
      title: 'Share the app and dashboard', s1: 'Who is it for?', s2: 'Does it have internet?', s3: 'Where is it?', s4: 'How does it get buoy SMS?',
      host: 'Host', hostS: 'Full buoy control', guest: 'Guest', guestS: 'View only',
      online: 'Online', onlineS: 'Via internet & server', offline: 'Offline', offlineS: 'No internet',
      near: 'Near the buoy', nearS: 'Join buoy Wi-Fi', far: 'Far from the buoy', farS: 'SMS',
      fphone: 'Connect to receiver phone', fphoneS: 'Hotspot of phone receiving SMS', fself: 'Receives SMS itself', fselfS: 'SIM is in buoy relay list',
      fnone: 'Far from everything', fnoneS: 'No access to buoy or receiver phone',
      s5: 'Which phone receives SMS?', wthis: 'This phone', wthisS: 'Build link from this device', wother: 'Another phone', wotherS: 'Phone I do not have right now',
      wifiQ: 'Buoy Wi-Fi', appQ: 'App / Dashboard', stepsT: 'Steps', qrHint: 'Scan this QR with the phone camera.',
      onlineN: 'Opens PWA on iPhone or web dashboard.',
      nearN: 'Scan the buoy Wi-Fi QR first to join, then scan the second App QR.',
      hostPhoneN: 'The other phone must join the receiver phone hotspot first, then scan this QR.',
      hoN: 'Another phone link must be opened directly on that phone to read its local address.',
      selfN: 'Their mobile number must be added to the buoy relay-number list by a Host. Send this guide:',
      nnN: 'Without internet or proximity, registering their number in the relay list is required:',
      guide: 'To view buoy data offline, give your mobile number to the host to add to the buoy relay-number list.',
      ios: 'iPhone (PWA): Online link, receiver phone link, buoy Wi-Fi (192.168.4.1), and Offline iPhone Shortcuts SMS are supported.',
      onS1: 'Scan the QR', onS2: 'The app opens', onS3: 'Sign in as Guest or Host',
      nrS1: 'Scan buoy Wi-Fi QR and join', nrS2: 'Scan the second App QR', nrS3: 'Buoy dashboard opens locally',
      hpS1: 'Receiver phone: turn on Hotspot sharing', hpS2: 'Other phone: join that hotspot', hpS3: 'Scan the QR to open dashboard',
      hoS1: 'Open Share wizard on the receiver phone', hoS2: 'Follow until final QR', hoS3: 'Send the QR or link to them',
      sfS1: 'Get their mobile number', sfS2: 'Host adds it to relay numbers list', sfS3: 'Buoy sends SMS directly to them too'
    },
    ar: {
      title: 'مشاركة التطبيق ولوحة التحكم', s1: 'لمن؟', s2: 'هل لديه إنترنت؟', s3: 'أين هو؟', s4: 'كيف يستلم رسائل العوامة؟',
      host: 'مضيف', hostS: 'تحكم كامل', guest: 'ضيف', guestS: 'عرض فقط',
      online: 'متصل', onlineS: 'عبر الإنترنت والخادم', offline: 'دون اتصال', offlineS: 'بلا إنترنت',
      near: 'قرب العوامة', nearS: 'واي فاي العوامة', far: 'بعيداً عن العوامة', farS: 'رسائل SMS',
      fphone: 'الاتصال بهاتف الاستقبال', fphoneS: 'واي فاي هاتف الاستقبال', fself: 'يستقبل الرسائل بنفسه', fselfS: 'شريحته في قائمة العوامة',
      fnone: 'بعيد عن الجميع', fnoneS: 'لا وصول للعوامة ولا لهاتف الاستقبال',
      s5: 'أي هاتف يستقبل الرسائل؟', wthis: 'هذا الهاتف', wthisS: 'بناء الرابط من هذا الهاتف', wother: 'هاتف آخر', wotherS: 'هاتف ليس معي الآن',
      wifiQ: 'واي فاي العوامة', appQ: 'التطبيق / اللوحة', stepsT: 'الخطوات', qrHint: 'امسح هذا الرمز بكاميرا الهاتف.',
      onlineN: 'يفتح في آيفون كـ PWA أو لوحة الويب.',
      nearN: 'امسح رمز واي فاي العوامة أولاً ثم رمز التطبيق.',
      hostPhoneN: 'يجب الاتصال بنقطة اتصال هاتف الاستقبال أولاً ثم مسح الرمز.',
      hoN: 'افتح المشاركة على الهاتف الآخر لبناء رابطه المحلي.',
      selfN: 'يجب إضافة رقمه إلى قائمة الأرقام الوسيطة للعوامة بواسطة المضيف:',
      nnN: 'في هذا الوضع لا يمكن المشاهدة إلا بتسجيل الرقم في قائمة العوامة:',
      guide: 'لعرض بيانات العوامة دون اتصال، أرسل رقمك للمضيف لإضافته إلى قائمة أرقام العوامة.',
      ios: 'آيفون (PWA): يدعم الاتصال والواي فاي المحلي واختصار الرسائل.',
      onS1: 'امسح الرمز', onS2: 'يُفتح التطبيق', onS3: 'سجّل الدخول',
      nrS1: 'امسح رمز واي فاي العوامة واتصل', nrS2: 'امسح رمز التطبيق', nrS3: 'تفتح اللوحة المحلية',
      hpS1: 'شغّل نقطة الاتصال على هاتف الاستقبال', hpS2: 'اتصل بها من الهاتف الآخر', hpS3: 'امسح الرمز',
      hoS1: 'افتح معالج المشاركة على هاتف الاستقبال', hoS2: 'أكمل حتى الرمز النهائي', hoS3: 'أرسل الرابط',
      sfS1: 'احصل على الرقم', sfS2: 'أضفه لقائمة الأرقام الوسيطة', sfS3: 'ترسل العوامة الرسائل إليه أيضاً'
    }
  };
  function stx(k) { var t = SX_SHARE[lang] || SX_SHARE.fa; return t[k] !== undefined ? t[k] : SX_SHARE.fa[k]; }
  var shSt = { step: 1, role: 'guest', net: 'online', dist: 'near', far: 'phone', who: '' };
  var shHist = [];
  window.openShareSheet = function () {
    shSt = { step: 1, role: 'guest', net: 'online', dist: 'near', far: 'phone', who: '' };
    shHist = [];
    renderShareSheet();
    $('sxsh').classList.add('show');
    requestAnimationFrame(function () { requestAnimationFrame(function () { $('sxsh').classList.add('open'); }); });
  };
  window.closeShareSheet = function () { $('sxsh').classList.remove('open'); setTimeout(function () { $('sxsh').classList.remove('show'); }, 350); };
  function shTotalSteps() { return shSt.step >= 3 && shSt.net === 'online' ? 3 : shSt.dist === 'near' && shSt.step >= 4 ? 4 : shSt.far === 'none' && shSt.step >= 5 ? 5 : 6; }
  function renderShareSheet() {
    var ico = function (cls, k, sz) { return '<i class="' + cls + '">' + I(k, sz || 22) + '</i>'; };
    var scene = function (inner) { return '<div class="sh-an shx" style="height:82px;margin-bottom:8px">' + inner + '</div>'; };
    var stepsHtml = function (keys) {
      return '<div class="sh-st"><b>' + esc(stx('stepsT')) + '</b><ol style="margin:4px 0 0;padding-inline-start:18px">' +
        keys.map(function (k) { return '<li>' + esc(stx(k)) + '</li>'; }).join('') + '</ol></div>';
    };
    var qbox = function (txt, label, link) {
      return '<div class="sh-qb"><div class="q">' + (window.sayraQR ? window.sayraQR(txt, 156) : '') + '</div>' +
        (label ? '<b style="margin-bottom:4px">' + esc(label) + '</b>' : '') +
        (link ? '<div class="ref-code" style="font-size:.7rem;margin:6px auto">' + esc(link) + '</div><button type="button" class="btn btn-sm" style="margin:4px auto 0" data-copy="' + esc(link) + '">' + esc(T('copyBtn')) + '</button>' : '') + '</div>';
    };
    var tot = shTotalSteps(), h = '<div class="gr"></div><h4 style="font-weight:800;margin-bottom:2px;text-align:center">' + esc(stx('title')) + '</h4><div class="sh-dots">';
    for (var di = 1; di <= tot; di++) h += '<i class="' + (di <= shSt.step ? 'on' : '') + '"></i>';
    h += '</div>';

    if (shSt.step === 1) {
      h += '<p class="note-muted" style="text-align:center;margin-bottom:10px">' + esc(stx('s1')) + '</p><div class="sh-grid">' +
        '<button type="button" class="sh-cd" data-sh="role:host"><div class="sh-an shx">' + ico('c3', 'shield', 24) + ico('c1', 'life', 22) + '</div><b>' + esc(stx('host')) + '</b><small>' + esc(stx('hostS')) + '</small></button>' +
        '<button type="button" class="sh-cd" data-sh="role:guest"><div class="sh-an shx">' + ico('c2', 'user', 24) + ico('c1', 'eye', 22) + '</div><b>' + esc(stx('guest')) + '</b><small>' + esc(stx('guestS')) + '</small></button></div>';
    } else if (shSt.step === 2) {
      h += '<p class="note-muted" style="text-align:center;margin-bottom:10px">' + esc(stx('s2')) + '</p><div class="sh-grid">' +
        '<button type="button" class="sh-cd" data-sh="net:online"><div class="sh-an shx">' + ico('c1', 'phone', 22) + ico('c1 fl', 'wifi', 18) + ico('c2', 'cloud', 22) + '</div><b>' + esc(stx('online')) + '</b><small>' + esc(stx('onlineS')) + '</small></button>' +
        '<button type="button" class="sh-cd" data-sh="net:offline"><div class="sh-an shx">' + ico('c3', 'phone', 22) + ico('c4', 'plane', 20) + ico('c3', 'ban', 20) + '</div><b>' + esc(stx('offline')) + '</b><small>' + esc(stx('offlineS')) + '</small></button></div>';
    } else if (shSt.step === 3 && shSt.net === 'offline') {
      h += '<p class="note-muted" style="text-align:center;margin-bottom:10px">' + esc(stx('s3')) + '</p><div class="sh-grid">' +
        '<button type="button" class="sh-cd" data-sh="dist:near"><div class="sh-an shx">' + ico('c3', 'life', 23) + ico('c1 fl', 'wifi', 18) + ico('c1', 'phone', 22) + '</div><b>' + esc(stx('near')) + '</b><small>' + esc(stx('nearS')) + '</small></button>' +
        '<button type="button" class="sh-cd" data-sh="dist:far"><div class="sh-an shx">' + ico('c4', 'tw', 22) + ico('c3 fl', 'sms', 18) + ico('c2', 'phone', 22) + '</div><b>' + esc(stx('far')) + '</b><small>' + esc(stx('farS')) + '</small></button></div>';
    } else if (shSt.step === 4 && shSt.net === 'offline' && shSt.dist === 'far') {
      h += '<p class="note-muted" style="text-align:center;margin-bottom:10px">' + esc(stx('s4')) + '</p><div class="sh-grid sh-grid-3">' +
        '<button type="button" class="sh-cd" data-sh="far:phone"><div class="sh-an shx">' + ico('c1', 'phone', 20) + ico('c1 fl', 'wifi', 17) + ico('c2', 'phone', 20) + '</div><b>' + esc(stx('fphone')) + '</b><small>' + esc(stx('fphoneS')) + '</small></button>' +
        '<button type="button" class="sh-cd" data-sh="far:self"><div class="sh-an shx">' + ico('c4', 'tw', 20) + ico('c3 fl', 'sms', 17) + ico('c2', 'sim', 20) + '</div><b>' + esc(stx('fself')) + '</b><small>' + esc(stx('fselfS')) + '</small></button>' +
        '<button type="button" class="sh-cd" data-sh="far:none"><div class="sh-an shx">' + ico('c4', 'tw', 20) + ico('c3 fl', 'linkOff', 17) + ico('c2', 'phone', 20) + '</div><b>' + esc(stx('fnone')) + '</b><small>' + esc(stx('fnoneS')) + '</small></button></div>';
    } else if (shSt.step === 5 && shSt.net === 'offline' && shSt.dist === 'far' && shSt.far === 'phone' && !shSt.who) {
      h += '<p class="note-muted" style="text-align:center;margin-bottom:10px">' + esc(stx('s5')) + '</p><div class="sh-grid">' +
        '<button type="button" class="sh-cd" data-sh="who:this"><div class="sh-an shx">' + ico('c2', 'phone', 22) + ico('c1 fl', 'wifi', 18) + ico('c1', 'user', 22) + '</div><b>' + esc(stx('wthis')) + '</b><small>' + esc(stx('wthisS')) + '</small></button>' +
        '<button type="button" class="sh-cd" data-sh="who:other"><div class="sh-an shx">' + ico('c3', 'phone', 22) + ico('c4 fl', 'share', 18) + ico('c1', 'user', 22) + '</div><b>' + esc(stx('wother')) + '</b><small>' + esc(stx('wotherS')) + '</small></button></div>';
    } else {
      var ref = (currentUser && currentUser.referralCode) || ($('refCodeTxt') && $('refCodeTxt').textContent) || '';
      var hm = (currentUser && currentUser.mobile) || '';
      var baseUrl = 'https://sayra-buoy.amirsh00.ir/?role=' + shSt.role + (shSt.role === 'guest' && ref ? ('&hm=' + encodeURIComponent(hm) + '&ref=' + encodeURIComponent(ref)) : '');
      var warnIos = '<div class="sh-st warn">' + esc(stx('ios')) + '</div>';
      if (shSt.net === 'online') {
        h += scene(ico('c1', 'phone', 22) + ico('c1 fl', 'wifi', 18) + ico('c2', 'cloud', 22) + ico('c3', 'life', 22)) +
          '<p class="note-muted" style="text-align:center">' + esc(stx('qrHint')) + '</p>' +
          '<div class="sh-qrs">' + qbox(baseUrl, '', baseUrl) + '</div>' +
          stepsHtml(['onS1', 'onS2', 'onS3']) + '<div class="sh-st">' + esc(stx('onlineN')) + '</div>';
      } else if (shSt.dist === 'near') {
        var wifiStr = 'WIFI:T:WPA;S:SAYRA-Buoy;P:SAYRA-1405;;', appLocal = 'http://192.168.4.1/';
        h += scene(ico('c3', 'life', 23) + ico('c1 fl', 'wifi', 18) + ico('c1', 'phone', 22)) +
          '<p class="note-muted" style="text-align:center">' + esc(stx('qrHint')) + '</p>' +
          '<div class="sh-qrs">' + qbox(wifiStr, stx('wifiQ'), 'SAYRA-Buoy / SAYRA-1405') + qbox(appLocal, stx('appQ'), appLocal) + '</div>' +
          stepsHtml(['nrS1', 'nrS2', 'nrS3']) + '<div class="sh-st warn">' + esc(stx('nearN')) + '</div>' + warnIos;
      } else if (shSt.far === 'phone' && shSt.who === 'other') {
        h += scene(ico('c3', 'phone', 22) + ico('c4 fl', 'share', 18) + ico('c2', 'phone', 22)) +
          stepsHtml(['hoS1', 'hoS2', 'hoS3']) + '<div class="sh-st warn">' + esc(stx('hoN')) + '</div>' + warnIos;
      } else if (shSt.far === 'phone') {
        var hotUrl = 'http://192.168.43.1:8787/?role=' + shSt.role;
        h += scene(ico('c2', 'phone', 22) + ico('c1 fl', 'wifi', 18) + ico('c1', 'phone', 22)) +
          '<p class="note-muted" style="text-align:center">' + esc(stx('qrHint')) + '</p>' +
          '<div class="sh-qrs">' + qbox(hotUrl, '', hotUrl) + '</div>' +
          stepsHtml(['hpS1', 'hpS2', 'hpS3']) + '<div class="sh-st">' + esc(stx('hostPhoneN')) + '</div>' + warnIos;
      } else if (shSt.far === 'none') {
        var gTxt = stx('guide');
        h += scene(ico('c4', 'tw', 22) + ico('c3 fl', 'linkOff', 18) + ico('c2', 'phone', 22)) +
          '<div class="sh-st warn">' + esc(stx('nnN')) + '<div class="ref-code" style="font-size:.76rem;margin:8px 0;direction:inherit">' + esc(gTxt) + '</div>' +
          '<button type="button" class="btn btn-sm" data-copy="' + esc(gTxt) + '">' + esc(T('copyBtn')) + '</button></div>' + stepsHtml(['sfS1', 'sfS2', 'sfS3']);
      } else {
        var smsLink = baseUrl + '&mode=sms', gTxt2 = stx('guide');
        h += scene(ico('c4', 'tw', 22) + ico('c3 fl', 'sms', 18) + ico('c2', 'sim', 22)) +
          '<p class="note-muted" style="text-align:center">' + esc(stx('qrHint')) + '</p>' +
          '<div class="sh-qrs">' + qbox(smsLink, stx('appQ'), smsLink) + '</div>' +
          stepsHtml(['sfS1', 'sfS2', 'sfS3']) +
          '<div class="sh-st warn">' + esc(stx('selfN')) + '<div class="ref-code" style="font-size:.76rem;margin:8px 0;direction:inherit">' + esc(gTxt2) + '</div>' +
          '<button type="button" class="btn btn-sm" data-copy="' + esc(gTxt2) + '">' + esc(T('copyBtn')) + '</button></div>' + warnIos;
      }
    }
    h += '<div style="display:flex;justify-content:space-between;margin-top:14px">' +
      (shHist.length ? '<button type="button" class="btn btn-sm" id="shBackBtn">' + esc(T('backBtn')) + '</button>' : '<span></span>') +
      '<button type="button" class="btn btn-sm" onclick="closeShareSheet()">' + esc(T('closeBtn')) + '</button></div>';
    $('sxshPn').innerHTML = h;
    [].forEach.call($('sxshPn').querySelectorAll('[data-sh]'), function (btn) {
      btn.onclick = function () {
        shHist.push(JSON.stringify(shSt));
        var p = this.dataset.sh.split(':');
        if (p[0] === 'role') { shSt.role = p[1]; shSt.step = 2; }
        else if (p[0] === 'net') { shSt.net = p[1]; shSt.step = (p[1] === 'online') ? 5 : 3; }
        else if (p[0] === 'dist') { shSt.dist = p[1]; shSt.step = (p[1] === 'near') ? 5 : 4; }
        else if (p[0] === 'far') { shSt.far = p[1]; shSt.who = ''; shSt.step = p[1] === 'phone' ? 5 : 6; }
        else if (p[0] === 'who') { shSt.who = p[1]; shSt.step = 6; }
        renderShareSheet();
      };
    });
    [].forEach.call($('sxshPn').querySelectorAll('[data-copy]'), function (btn) {
      btn.onclick = function () { copyText(this.getAttribute('data-copy') || ''); toastKey('copied'); };
    });
    if ($('shBackBtn')) $('shBackBtn').onclick = function () {
      if (shHist.length) { shSt = JSON.parse(shHist.pop()); renderShareSheet(); }
    };
  }

  /* ---------------- Service Worker, Real iOS PWA Notifications & Alarm Loop ---------------- */
  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
    navigator.serviceWorker.register('./sw.js').then(function () { updatePushStatusText(); }).catch(function () {});
  }
  function pushSupported() { return ('Notification' in window); }
  function updatePushStatusText() {
    var el = $('pushStatTxt'); if (!el) return;
    if (!pushSupported()) { el.textContent = T('pushStatUnsup'); el.style.color = 'var(--am)'; return; }
    var p = Notification.permission;
    el.textContent = p === 'granted' ? T('pushStatOk') : p === 'denied' ? T('pushStatDenied') : T('pushStatDefault');
    el.style.color = p === 'granted' ? 'var(--gr)' : 'var(--am)';
  }
  function fireOsNotification(title, body, tag) {
    if (!pushSupported() || Notification.permission !== 'granted') return;
    var opts = {
      body: body || '',
      tag: tag || 'rayka-alert',
      renotify: true,
      requireInteraction: true,
      vibrate: [500, 200, 500, 200, 900],
      icon: './icon-192.png',
      badge: './icon-192.png'
    };
    var fallback = function () { try { new Notification(title, opts); } catch (e) {} };
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
      navigator.serviceWorker.getRegistration().then(function (reg) {
        if (reg && reg.showNotification) reg.showNotification(title, opts);
        else fallback();
      }).catch(fallback);
    } else fallback();
  }
  window.enablePushNotifications = async function () {
    if (!pushSupported()) { toast(T('pushStatUnsup'), 'info'); updatePushStatusText(); return; }
    var st = S.ensurePushSubscription ? await S.ensurePushSubscription(true, role) : 'error';
    updatePushStatusText();
    if (st === 'ok') {
      toastKey('pushOk');
      fireOsNotification(T('appTitle'), T('pushStatOk'), 'rayka-test');
    } else if (st === 'denied') {
      toast(T('pushStatDenied'), 'err');
    } else {
      toast(T('pushStatDefault'), 'err');
    }
  };
  window.sendTestPushNotification = async function () {
    if (!pushSupported()) { toast(T('pushStatUnsup'), 'info'); return; }
    if (Notification.permission !== 'granted') { window.enablePushNotifications(); return; }
    if (S.sb && S.ready && role === 'host' && connMode === 'online' && navigator.onLine !== false) {
      try {
        var r = await S.sb.functions.invoke('push-alerts', { body: { action: 'test' } });
        if (r && r.data && r.data.ok) { toastKey('pushTestSent', 'info'); return; }
      } catch (e) {}
    }
    fireOsNotification(T('appTitle'), T('pushTestSent'), 'rayka-test');
    toastKey('pushTestSent', 'info');
  };
  updatePushStatusText();

  /* ---------------- Full-Screen Alert Overlay + Repeating OS Notifications + Supabase Alerts ---------------- */
  var alertLoopTimer = null;
  function siren(on) {
    if (sir) { clearInterval(sir); sir = null; }
    if (on) { var k = 0, fn = function () { tone(k++ % 2 ? 660 : 920, 0.34, 0.09, true); }; fn(); sir = setInterval(fn, 440); }
  }
  function stopSirenLoop() {
    siren(false);
    if (alertLoopTimer) { clearInterval(alertLoopTimer); alertLoopTimer = null; }
  }
  function renderAlertOverlay() {
    if (!alertRows.length) {
      $('alo').classList.remove('s'); stopSirenLoop(); leakActive = false; $('bl').classList.remove('s');
      return;
    }
    var hasLeak = alertRows.some(function (a) { return a.kind === 'leak'; });
    leakActive = hasLeak;
    $('bl').classList.toggle('s', hasLeak);
    $('alic').innerHTML = I('tri', 22);
    var first = alertRows[0];
    var bu = buoys.find(function (x) { return x.id === first.buoy_id; }) || curB();
    var titleTxt = T(hasLeak ? 'leakTitle' : 'batAlertTitle');
    $('alt').textContent = titleTxt;
    $('all').innerHTML = alertRows.map(function (a) {
      var bx = buoys.find(function (x) { return x.id === a.buoy_id; }) || curB();
      var lk = a.kind === 'leak';
      var v = a.battery_voltage != null ? Number(a.battery_voltage) : (bx && bx.vbat);
      var tier = S.batAlertTier ? S.batAlertTier(v) : 'low';
      var msg = lk ? T('leakMsg') : T(tier === 'cutoff' ? 'batWarnCutoff' : 'batAlertMsg');
      var la = a.lat != null ? a.lat : (bx && bx.lat), lo = a.lon != null ? a.lon : (bx && bx.lon);
      return '<div class="alc"><b style="color:var(--rd)">' + esc(msg) + '</b><br>' +
        esc(T('buoyPrefix')) + ': <b>' + esc(bx ? bName(bx) : a.buoy_id) + '</b> <span class="ltr">(' + esc(a.buoy_id) + ')</span>' +
        ((la != null && lo != null) ? '<br><a class="ltr" style="color:var(--bl)" href="https://maps.google.com/?q=' + la + ',' + lo + '" target="_blank">' + Number(la).toFixed(5) + ', ' + Number(lo).toFixed(5) + '</a>' : '') + '</div>' +
        '<div class="alg"><div><small>' + esc(T('batTitle')) + '</small><b>' + (v != null ? F(v, 2) : '—') + ' V</b></div><div><small>' + esc(T('tempOutLbl')) + '</small><b>' + (a.temp_ext != null ? F(a.temp_ext, 1) : '—') + ' °C</b></div><div><small>' + esc(T('rhInLbl')) + '</small><b>' + (a.hum_int != null ? F(a.hum_int) : '—') + '%</b></div><div><small>GSM</small><b>' + (a.rssi != null ? a.rssi : '—') + ' dBm</b></div></div>';
    }).join('');
    $('alo').classList.add('s');
    siren(true);
    haptic([400, 150, 400]);
    fireOsNotification(titleTxt, (bu ? bName(bu) : first.buoy_id) + ' — ' + titleTxt, 'rayka-alert');
    if (!alertLoopTimer) {
      alertLoopTimer = setInterval(function () {
        if (!alertRows.length) return;
        haptic([400, 150, 400]);
        fireOsNotification(titleTxt, (bu ? bName(bu) : first.buoy_id) + ' — ' + titleTxt, 'rayka-alert');
      }, 10000);
    }
  }
  async function fetchAlerts() {
    if (role !== 'host' || !S.sb || !S.ready || navigator.onLine === false || (window.__RAYKA_LOCAL)) return;
    try {
      var res = await S.sb.from('buoy_alerts').select('*').is('acked_at', null).order('created_at', { ascending: false });
      if (res.error) return;
      alertRows = res.data || [];
      renderAlertOverlay();
    } catch (e) {}
  }
  function startAlertWatch() {
    clearInterval(alertPollTimer); alertPollTimer = null;
    if (role !== 'host' || !S.sb || !S.ready || (window.__RAYKA_LOCAL)) return;
    fetchAlerts();
    alertPollTimer = setInterval(fetchAlerts, 5000);
  }
  window.showAlert = function (kind, snap) {
    var b = curB(), bid = (snap && snap.buoy_id) || (b && b.id) || '—';
    var rec = {
      id: 'local-' + kind + '-' + bid,
      buoy_id: bid,
      kind: kind === 'leak' ? 'leak' : 'battery',
      lat: (snap && snap.lat != null) ? snap.lat : (b && b.lat),
      lon: (snap && snap.lon != null) ? snap.lon : (b && b.lon),
      battery_voltage: (snap && snap.battery_voltage != null) ? snap.battery_voltage : (b && b.vbat),
      temp_ext: (snap && snap.temp_ext != null) ? snap.temp_ext : (b && b.to),
      hum_int: (snap && snap.hum_int != null) ? snap.hum_int : (b && b.rh),
      rssi: (snap && snap.rssi != null) ? snap.rssi : (b && b.rssi)
    };
    if (!alertRows.some(function (x) { return x.id === rec.id; })) alertRows.unshift(rec);
    renderAlertOverlay();
  };
  $('ack').onclick = async function () {
    $('ack').disabled = true;
    try {
      if (connMode === 'online' && S.sb && S.ready && navigator.onLine !== false && !(window.__RAYKA_LOCAL)) {
        await S.sb.rpc('ack_all_buoy_alerts');
      } else if (S.markOfflineAck) {
        S.markOfflineAck();
      }
      alertRows = [];
      renderAlertOverlay();
    } finally {
      $('ack').disabled = false;
    }
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
      navigator.serviceWorker.getRegistration().then(function (reg) {
        if (reg && reg.getNotifications) reg.getNotifications({ tag: 'rayka-alert' }).then(function (ns) { ns.forEach(function (n) { n.close(); }); });
      }).catch(function () {});
    }
  };

  /* ---------------- Wire Icons, Events, Gentle Ocean Wave & Perf Observer ---------------- */
  function mountIcons() {
    var map = {
      authLogo: ['an', 28], icRoleHost: ['shield', 22], icRoleGuest: ['user', 22], icScanQr: ['qr', 18],
      mb: ['menu'], lo: ['out'], dx: ['x'], hdrLogo: ['an', 24], bli: ['tri'], imp: ['map'],
      fs: ['exp'], hloc: ['map', 16], cp: ['cop', 16], hms: ['hg'], hti: ['th'], hto: ['wave'],
      ipw: ['pw'], ipl: ['plug'], idp: ['disp'], iwf: ['wifi'], itm: ['bolt'], itmSendIc: ['send', 14],
      icOnlineSmsRead: ['sms', 14],
      icFleetH: ['lay'], icDetMis: ['hg'], icDetPw: ['bat'], icDetLoc: ['map'], icDetCopy: ['cop', 15],
      icSysH: ['gear'], icShareBtn: ['share', 17], icBsH: ['life'], icAncEnt: ['an'], icAncChev: ['chvL'],
      icLockBig: ['lock', 24], icLockGuests: ['lock', 22], icLockSms: ['lock', 22], icLockSmsHist: ['lock', 22],
      icAncPage: ['an'], icAncOrb: ['an', 40], icSmsH: ['sms'], icSupH: ['head'],
      mdIc: ['info', 24], oc: ['wave'], icSmsFab: ['sms', 17]
    };
    Object.keys(map).forEach(function (k) { if ($(k)) $(k).innerHTML = I(map[k][0], map[k][1]); });
    [].forEach.call(document.querySelectorAll('.pw-eye'), function (b) { b.innerHTML = I('eye', 17); });
    $('ctt').innerHTML = I('sl') + ' <span>' + esc(T('controlTitle')) + '</span>';
    $('dt').innerHTML = I('cmp') + ' <span>' + esc(T('menuTitle')) + '</span>';
    $('bgsm').innerHTML = '<span class="bars"><i></i><i></i><i></i><i></i></span><span class="lb">GSM</span><span class="val"></span><i class="led"></i>';
    $('bgps').innerHTML = I('gps') + '<span class="lb">GPS</span><span class="val"></span><i class="led"></i>';
    $('bcore').innerHTML = I('chip') + '<span class="lb">Core</span><span class="val"></span><i class="led"></i>';

    $('navRecent').innerHTML = I('chart') + '<span>' + esc(T('navRecent')) + '</span>';
    $('navFleetParent').innerHTML = I('lay') + '<span>' + esc(T('navFleetParent')) + '</span><span class="ch">' + I('chv') + '</span>';
    $('navFleet').innerHTML = I('list') + '<span>' + esc(T('navFleet')) + '</span>';
    $('navDetail').innerHTML = I('info') + '<span>' + esc(T('navDetail')) + '</span>';
    $('navSettingsParent').innerHTML = I('gear') + '<span>' + esc(T('navSettingsParent')) + '</span><span class="ch">' + I('chv') + '</span>';
    $('navSys').innerHTML = I('sl') + '<span>' + esc(T('navSys')) + '</span>';
    $('navBuoySet').innerHTML = I('life') + '<span>' + esc(T('navBuoySet')) + '</span>';
    $('navRelay').innerHTML = I('sms') + '<span>' + esc(T('navRelay')) + '</span>';
    $('navSupport').innerHTML = I('head') + '<span>' + esc(T('navSupport')) + '</span>';
  }

  $('authThemeBtn').onclick = function () { setTheme(theme === 'dark' ? 'light' : 'dark'); };
  $('thm').onclick = function () { setTheme(theme === 'dark' ? 'light' : 'dark'); };
  $('snd').onclick = toggleSound;
  $('mb').onclick = function () { dr(true); };
  $('dx').onclick = $('sc').onclick = function () { dr(false); };
  $('dr').onclick = function (e) {
    var b = e.target.closest('.nl'); if (!b) return;
    if (b.dataset.sub) { b.classList.toggle('o'); $(b.dataset.sub).classList.toggle('o'); tone(520, 0.1); }
    else if (b.dataset.sec) showSection(b.dataset.sec);
  };
  $('qb').onclick = function (e) { e.stopPropagation(); $('mn2').classList.toggle('s'); };
  document.addEventListener('click', function () {
    $('mn2').classList.remove('s');
    [].forEach.call(document.querySelectorAll('.bc-menu'), function (m) { m.classList.remove('s'); });
  });
  function toggleMapFs(forceState) {
    var m = $('mv'); if (!m) return;
    var next = typeof forceState === 'boolean' ? forceState : !m.classList.contains('fs');
    m.classList.toggle('fs', next);
    document.body.classList.toggle('map-fs', next);
    if ($('fs')) $('fs').innerHTML = I(next ? 'x' : 'exp');
    if (liveMap) setTimeout(function () { liveMap.invalidateSize(); }, 180);
  }
  $('fs').onclick = function () { toggleMapFs(); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('mv') && $('mv').classList.contains('fs')) toggleMapFs(false); });
  $('cp').onclick = function () { copyText($('valCoords').textContent); toastKey('copied'); };
  $('bq').onclick = function (e) {
    var r = e.target.closest('[data-rm]');
    if (r) { var q = batchQ.splice(+r.dataset.rm, 1)[0]; if (q.k && $(q.k)) $(q.k).classList.remove('q'); if (q.revertFn) q.revertFn(); renderBatchQ(); return; }
    if (e.target.closest('#bqx')) { bqOpen = !bqOpen; renderBatchQ(); return; }
    if (e.target.closest('#bqn')) { batchQ.forEach(function (q) { if (q.k && $(q.k)) $(q.k).classList.remove('q'); if (q.revertFn) q.revertFn(); }); batchQ = []; renderBatchQ(); return; }
    if (e.target.closest('#bqs')) {
      var list = batchQ.slice(); batchQ = []; renderBatchQ();
      if (!list.length) return;
      var byBuoy = {};
      list.forEach(function (q) {
        if (q.k && $(q.k)) $(q.k).classList.remove('q');
        var bid = q.buoyId || (curB() && curB().id) || '';
        if (!byBuoy[bid]) byBuoy[bid] = [];
        byBuoy[bid].push(q);
      });
      Object.keys(byBuoy).forEach(function (bid) {
        var grp = byBuoy[bid];
        var tb = buoys.find(function (x) { return x.id === bid; }) || curB();
        if (!tb) return;
        // Single queued switch/command in Online mode goes cleanly via buoy-command API; multiple commands combine into 1 compact RAYKA:SET SMS!
        if (grp.length === 1 && grp[0].k && connMode === 'online' && !(S.isIOS && S.isIOS())) {
          executeSwitchCmd(grp[0].k, grp[0].to);
          return;
        }
        var parts = [];
        grp.forEach(function (q) {
          if (q.part) parts.push(q.part);
          else if (Array.isArray(q.parts)) parts = parts.concat(q.parts);
          else if (q.body) {
            var pStr = q.body.replace(/^RA[IY]KA:(SET|CMD),?/i, '').replace(/ID=[^,]+,?/ig, '').replace(/SEQ=[^,]+,?/ig, '');
            pStr.split(',').forEach(function (p) { if (p.trim()) parts.push(p.trim()); });
          }
          if (q.applyFn) q.applyFn();
          if (q.k) { tb.sw[q.k] = q.to; }
        });
        applyBuoy(tb.id);
        saveBuoyMeta(tb);
        var seq = S.newSeq ? S.newSeq() : String(Math.floor(10000 + Math.random() * 89999));
        var msg = 'RAYKA:SET,ID=' + tb.id + ',SEQ=' + seq + ',' + parts.join(',');
        recordOutboxItem(tb.sim, seq, msg, tb.id, 'wait');
        if (S.openNativeSms && tb.sim) S.openNativeSms(tb.sim, msg);
        toastKey('cmdSentOk', 'ok', { lbl: grp.map(function (g) { return g.label; }).join(' + ') });
      });
    }
  };
  document.addEventListener('click', function (e) {
    if (vibe && e.target && e.target.closest && e.target.closest('button,.sw,.nl,.sh-cd,.buoy-card,.acc-h,.pls')) haptic(12);
  }, { passive: true });
  $('fseg').onclick = function (e) {
    var btn = e.target.closest('button'); if (!btn) return;
    var b = curB(); if (!b) return;
    if (role !== 'host') { toastKey('hostOnlyErr', 'err'); return; }
    if (!b.sw.sp) { toast(T('buoyOffLockNote'), 'err'); return; }
    var nextM = +btn.dataset.m;
    if (b.fan.m === nextM) return;
    var onVal = nextM === 0 ? 0 : b.fan.on;
    var parts = ['FANM=' + nextM, 'FANA=' + b.fan.a, 'FANP=' + b.fan.p, 'FANL=' + b.fan.l, 'FANON=' + onVal];
    var sms = 'RAYKA:SET,ID=' + b.id + ',' + parts.join(',');
    dispatchCommandSms(T('fanTitle') + ' · ' + (nextM === 1 ? T('fanManual') : T('fanAuto')), sms, b, function () {
      b.fan.m = nextM; if (nextM === 0) b.fan.on = 0;
      b.meta = Object.assign({}, b.meta || {}, { fan: Object.assign({}, b.fan) });
      saveBuoyMeta(b);
      updateFanUI(); tone(560, 0.12);
    }, null, 'fan', { m: nextM, a: b.fan.a, p: b.fan.p, l: b.fan.l, on: onVal }, parts);
  };
  $('fm').onclick = function (e) {
    var l = e.target.closest('[data-l]'); if (!l) return;
    var b = curB(); if (!b) return;
    if (role !== 'host') { toastKey('hostOnlyErr', 'err'); return; }
    if (!b.sw.sp) { toast(T('buoyOffLockNote'), 'err'); return; }
    var nextL = +l.dataset.l;
    if (!b.fan.on) {
      b.fan.m = 1; b.fan.l = nextL; updateFanUI(); tone(600, 0.12);
      return;
    }
    if (b.fan.l === nextL) return;
    var parts = ['FANM=1', 'FANA=' + b.fan.a, 'FANP=' + b.fan.p, 'FANL=' + nextL, 'FANON=1'];
    var sms = 'RAYKA:SET,ID=' + b.id + ',' + parts.join(',');
    dispatchCommandSms(T('fanTitle') + ' · ' + T('fanManual'), sms, b, function () {
      b.fan.l = nextL; b.fan.m = 1;
      b.meta = Object.assign({}, b.meta || {}, { fan: Object.assign({}, b.fan) });
      saveBuoyMeta(b);
      updateFanUI(); tone(600, 0.12);
    }, null, 'fan', { m: 1, a: b.fan.a, p: b.fan.p, l: nextL, on: 1 }, parts);
  };
  $('fpw').onclick = function () {
    var b = curB(); if (!b) return;
    if (role !== 'host') { toastKey('hostOnlyErr', 'err'); return; }
    if (!b.sw.sp) { toast(T('buoyOffLockNote'), 'err'); return; }
    var nextOn = b.fan.on ? 0 : 1;
    var parts = ['FANM=1', 'FANA=' + b.fan.a, 'FANP=' + b.fan.p, 'FANL=' + b.fan.l, 'FANON=' + nextOn];
    var sms = 'RAYKA:SET,ID=' + b.id + ',' + parts.join(',');
    dispatchCommandSms(nextOn ? T('fanBtnOn') : T('fanBtnOff'), sms, b, function () {
      b.fan.m = 1; b.fan.on = nextOn;
      b.meta = Object.assign({}, b.meta || {}, { fan: Object.assign({}, b.fan) });
      saveBuoyMeta(b);
      updateFanUI(); tone(nextOn ? 760 : 430, 0.18);
    }, null, 'fan', { m: 1, a: b.fan.a, p: b.fan.p, l: b.fan.l, on: nextOn }, parts);
  };
  $('fas').onchange = function () {
    var b = curB(); if (!b) return;
    var self = this, prevA = b.fan.a, nextA = this.checked ? 1 : 0;
    if (role !== 'host' || !b.sw.sp) { self.checked = !!prevA; toast(role !== 'host' ? T('hostOnlyErr') : T('buoyOffLockNote'), 'err'); return; }
    var parts = ['FANM=' + b.fan.m, 'FANA=' + nextA, 'FANP=' + b.fan.p, 'FANL=' + b.fan.l, 'FANON=' + b.fan.on];
    var sms = 'RAYKA:SET,ID=' + b.id + ',' + parts.join(',');
    dispatchCommandSms(T('fanAutoSpd'), sms, b, function () {
      b.fan.a = nextA; b.meta = Object.assign({}, b.meta || {}, { fan: Object.assign({}, b.fan) }); saveBuoyMeta(b);
      updateFanUI(); tone(520, 0.12);
    }, function () {
      self.checked = !!prevA;
    }, 'fan', { m: b.fan.m, a: nextA, p: b.fan.p, l: b.fan.l, on: b.fan.on }, parts);
  };
  $('frg').oninput = function () {
    var b = curB();
    if (role !== 'host' || !(b && b.sw && b.sw.sp)) return;
    this.style.setProperty('--v', this.value + '%');
    $('fbig').textContent = F(this.value) + (lang === 'en' ? '%' : '٪');
  };
  $('frg').onchange = function () {
    var b = curB(); if (!b) return;
    var prevP = b.fan.p, nextP = +this.value;
    if (role !== 'host' || !b.sw.sp) { this.value = prevP; return; }
    if (nextP === prevP) return;
    var parts = ['FANM=' + b.fan.m, 'FANA=' + b.fan.a, 'FANP=' + nextP, 'FANL=' + b.fan.l, 'FANON=' + b.fan.on];
    var sms = 'RAYKA:SET,ID=' + b.id + ',' + parts.join(',');
    dispatchCommandSms(T('fanTitle') + ' (' + F(nextP) + (lang === 'en' ? '%' : '٪') + ')', sms, b, function () {
      b.fan.p = nextP; b.meta = Object.assign({}, b.meta || {}, { fan: Object.assign({}, b.fan) }); saveBuoyMeta(b);
      updateFanUI(); tone(620, 0.12);
    }, function () {
      updateFanUI();
    }, 'fan', { m: b.fan.m, a: b.fan.a, p: nextP, l: b.fan.l, on: b.fan.on }, parts);
  };

  /* Exact v4.6 Two-Layer Stereo Ocean Surf Synthesizer (buildOcean) */
  function buildOcean(ctx, dest, volume) {
    var sr = ctx.sampleRate, len = Math.floor(sr * 6), fade = Math.floor(sr * 0.5);
    var buf = ctx.createBuffer(2, len, sr);
    for (var ch = 0; ch < 2; ch++) {
      var out = buf.getChannelData(ch);
      var raw = new Float32Array(len + fade);
      var b0 = 0, b1 = 0, b2 = 0;
      for (var i = 0; i < len + fade; i++) {
        var w = Math.random() * 2 - 1;
        b0 = 0.99 * b0 + w * 0.05;
        b1 = 0.96 * b1 + w * 0.09;
        b2 = 0.70 * b2 + w * 0.25;
        raw[i] = (b0 + b1 + b2 * 0.35) * 0.5;
      }
      for (var k = 0; k < fade; k++) {
        var a = Math.sqrt(k / fade), bb = Math.sqrt(1 - k / fade);
        out[k] = raw[k] * a + raw[len + k] * bb;
      }
      for (var j = fade; j < len; j++) out[j] = raw[j];
    }
    var master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(Math.max(0.01, volume), ctx.currentTime + 3);
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 6; comp.attack.value = 0.005; comp.release.value = 0.3;
    var trim = ctx.createGain(); trim.gain.value = 0.7;
    master.connect(comp).connect(trim).connect(dest);

    var s1 = ctx.createBufferSource(); s1.buffer = buf; s1.loop = true;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 650; lp.Q.value = 0.7;
    var swell = ctx.createGain(); swell.gain.value = 1.1;
    s1.connect(lp).connect(swell).connect(master); s1.start();

    var s2 = ctx.createBufferSource(); s2.buffer = buf; s2.loop = true;
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = 0.5;
    var foam = ctx.createGain(); foam.gain.value = 0.28;
    s2.connect(bp).connect(foam).connect(master); s2.start(ctx.currentTime, 2.3);

    var lfos = [];
    [[0.085, 0.7, swell.gain, 0], [0.07, 280, lp.frequency, 1.3], [0.12, 0.2, foam.gain, 2.1]].forEach(function (cfg) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = cfg[0]; g.gain.value = cfg[1];
      o.connect(g).connect(cfg[2]);
      o.start(ctx.currentTime + cfg[3]);
      lfos.push(o);
    });
    return {
      stop: function (fadeSec) {
        var f = (fadeSec == null ? 0.6 : fadeSec), now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
        master.gain.exponentialRampToValueAtTime(0.0001, now + f);
        setTimeout(function () {
          [s1, s2].concat(lfos).forEach(function (n) { try { n.stop(); } catch (e) {} });
        }, (f + 0.05) * 1000);
      }
    };
  }

  $('oc').onclick = function (e) {
    if (e) e.stopPropagation();
    var b = this;
    if (oceanWantOn && (oct || !b.classList.contains('off'))) {
      oceanWantOn = false;
      if (oct) { try { oct.stop(0.6); } catch (err) {} oct = null; }
      b.classList.add('off');
      return;
    }
    oceanWantOn = true;
    try {
      au = au || new (window.AudioContext || window.webkitAudioContext)();
      if (au.state === 'suspended') au.resume();
      oct = buildOcean(au, au.destination, 0.085);
      b.classList.remove('off');
    } catch (err) {}
  };
  document.addEventListener('pointerdown', function onFirstGesture(e) {
    if (e && e.target && e.target.closest && e.target.closest('#oc')) return;
    startOceanAuto();
    document.removeEventListener('pointerdown', onFirstGesture);
  }, { passive: true });

  [].forEach.call(document.querySelectorAll('.fan .nt'), function (n) {
    var btn = document.createElement('button'); btn.className = 'hp'; btn.type = 'button'; btn.innerHTML = T('helpBtn');
    btn.onclick = function () { n.classList.toggle('o'); };
    n.parentNode.insertBefore(btn, n);
  });

  if ('IntersectionObserver' in window) {
    var animIo = new IntersectionObserver(function (entries) {
      entries.forEach(function (ent) { ent.target.classList.toggle('is-offscreen', !ent.isIntersecting); });
    });
    [].forEach.call(document.querySelectorAll('.g.c'), function (card) { animIo.observe(card); });
  }

  /* Zero-reflow cached hover glow (skip .mp map container; 1 rAF per move, 0 layout reads on move) */
  var hoverCard = null, hoverRect = null, hoverRaf = 0, lastPx = 0, lastPy = 0;
  document.addEventListener('pointerover', function (e) {
    var c = e.target.closest && e.target.closest('.g:not(.mp)');
    if (c !== hoverCard) { hoverCard = c; hoverRect = c ? c.getBoundingClientRect() : null; }
  }, { passive: true });
  document.addEventListener('pointermove', function (e) {
    if (!hoverCard || !hoverRect) return;
    lastPx = e.clientX; lastPy = e.clientY;
    if (hoverRaf) return;
    hoverRaf = requestAnimationFrame(function () {
      hoverRaf = 0;
      if (!hoverCard || !hoverRect) return;
      hoverCard.style.setProperty('--mx', (lastPx - hoverRect.left) + 'px');
      hoverCard.style.setProperty('--my', (lastPy - hoverRect.top) + 'px');
    });
  }, { passive: true });
  var islEl = document.querySelector('.isl'), islScrolled = false;
  addEventListener('scroll', function () {
    var next = scrollY > 12;
    if (islEl && next !== islScrolled) { islScrolled = next; islEl.classList.toggle('sc2', next); }
  }, { passive: true });

  function tickClk(force) {
    if (!force && ($('appShell').style.display === 'none' || curSection !== 'recent-data')) return;
    var sec = Math.floor(Date.now() / 1000);
    if (!force && sec === lastClkSec) return;
    lastClkSec = sec;
    var d = new Date(), b = curB(), nxVal = '—';
    if (b && b.intervalSec) {
      var ivMs = Math.max(1000, b.intervalSec * 1000);
      var baseMs = b.lastTelTs || Date.now();
      var rem = ivMs - ((Date.now() - baseMs) % ivMs);
      var h = Math.floor(rem / 3600000), m = Math.floor(rem % 3600000 / 60000), s = Math.floor(rem % 60000 / 1000);
      var z = function (n) { return F(n).padStart(2, F(0)); };
      nxVal = z(h) + ':' + z(m) + ':' + z(s);
    }
    if ($('nx') && nxVal !== lastNxTxt) { lastNxTxt = nxVal; $('nx').textContent = nxVal; }
    var nowVal = d.toLocaleDateString(dateLocale()) + ' · ' + d.toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    if ($('now') && nowVal !== lastNowTxt) { lastNowTxt = nowVal; $('now').textContent = nowVal; }
  }

  function handleUrlStartupParams() {
    try {
      var sp = new URLSearchParams(location.search || '');
      var hm = sp.get('hm') || sp.get('mobile'), ref = sp.get('ref'), rParam = sp.get('role');
      if (ref || rParam === 'guest') {
        selectRole('guest');
        if (hm && $('guestMobile')) $('guestMobile').value = hm;
        if (ref && $('guestRef')) $('guestRef').value = ref;
      }
      var smsIn = sp.get('sms_in') || sp.get('sms');
      if (smsIn) {
        parseAndApplySayraSms(smsIn, 'Shortcut URL');
        sp.delete('sms_in'); sp.delete('sms'); sp.delete('from'); sp.delete('sender');
        var qs = sp.toString();
        history.replaceState(null, '', location.pathname + (qs ? '?' + qs : ''));
      }
      if (window.__RAYKA_LOCAL) {
        var lr = window.__RAYKA_LOCAL.role || 'guest';
        localServerUrl = location.origin;
        currentUser = { role: lr, uid: 'local-' + lr, username: lr === 'host' ? 'میزبان محلی' : 'مهمان محلی', local: true };
        connMode = 'sms'; smsReceiver = 'proxy';
        enterApp(lr);
        return true;
      }
    } catch (e) {}
    return false;
  }

  mountIcons();
  syncThemeUI();
  renderSmsSetupSteps();
  mountIosFilmPlayer('smsInlineFilm');
  tickClk(true);
  setInterval(function () { if (!document.hidden) tickClk(false); }, 1000);

  if (!handleUrlStartupParams() && S.sb && S.ready) {
    S.sb.auth.getSession().then(function (res) {
      var user = res && res.data && res.data.session ? res.data.session.user : null;
      if (!user || currentUser) return;
      S.sb.from('hosts').select('*').eq('id', user.id).maybeSingle().then(function (hr) {
        var row = hr && hr.data;
        if (row) {
          currentUser = { role: 'host', uid: user.id, username: row.username, email: row.email, mobile: row.mobile, referralCode: row.referral_code || row.host_code || '' };
          enterApp('host');
        }
      }).catch(function () {});
    }).catch(function () {});
  }
})();
