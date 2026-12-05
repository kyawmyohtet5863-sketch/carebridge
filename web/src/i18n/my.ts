import type { MessageKey } from './en'
import { myStaff } from './my.staff'

/**
 * Myanmar (Burmese) interface text, in Unicode (not Zawgyi).
 *
 * Review status: NOT YET REVIEWED. These are first drafts. A Myanmar-speaking
 * reviewer from the school must check the wording before release (planning
 * report v1.1, section 7: "Human review of Myanmar wording is a release check").
 *
 * A missing key falls back to English while developing; the i18n test fails
 * until every key has a Myanmar translation.
 */
export const myReviewStatus: 'unreviewed' | 'reviewed' = 'unreviewed'

export const my: Partial<Record<MessageKey, string>> = {
  // App shell
  'app.name': 'CareBridge',
  'app.tagline': 'ဆရာ/ဆရာမများ၊ စီမံခန့်ခွဲသူများနှင့် မိဘများအတွက် ကျောင်းသားများ၏ ကျောင်းတက်ရောက်မှုနှင့် လစဉ်ရလဒ် အစီရင်ခံစာများ။',
  'common.loading': 'ဖွင့်နေသည်…',
  'common.save': 'သိမ်းရန်',
  'common.saved': 'သိမ်းပြီးပါပြီ။',
  'common.cancel': 'မလုပ်တော့ပါ',
  'common.dateRange': '{from} မှ {to} အထိ',
  'common.active': 'အသုံးပြုနေသည်',
  'common.inactive': 'ရပ်ဆိုင်းထားသည်',
  'header.signOut': 'ထွက်ရန်',
  'language.label': 'ဘာသာစကား',
  'notFound.title': 'စာမျက်နှာ မတွေ့ပါ',
  'notFound.backHome': 'ပင်မစာမျက်နှာသို့ ပြန်သွားရန်',
  'access.denied': 'ဤစာမျက်နှာကို ကြည့်ခွင့် မရှိပါ။ လိုအပ်ပါက ပင်မ စီမံခန့်ခွဲသူကို မေးပါ။',

  'role.main_admin': 'ပင်မ စီမံခန့်ခွဲသူ',
  'role.sub_admin': 'လက်ထောက် စီမံခန့်ခွဲသူ',
  'role.teacher': 'ဆရာ/ဆရာမ',
  'role.guardian': 'မိဘ / အုပ်ထိန်းသူ',

  'pagination.label': 'စာမျက်နှာများ',
  'pagination.summary': 'စာမျက်နှာ {page} / {pages} · စုစုပေါင်း {total}',
  'pagination.previous': 'ရှေ့သို့',
  'pagination.next': 'နောက်သို့',

  // Sign in
  'home.signIn': 'အကောင့်ဝင်ရန်',
  'login.title': 'အကောင့်ဝင်ရန်',
  'login.email': 'အီးမေးလ်',
  'login.password': 'စကားဝှက်',
  'login.submit': 'အကောင့်ဝင်ရန်',
  'login.submitting': 'ဝင်ရောက်နေသည်…',

  // Errors
  'error.network': 'ဆာဗာသို့ ချိတ်ဆက်၍ မရပါ။ ထပ်မံ ကြိုးစားပါ။',
  'error.bad_request': 'တောင်းဆိုချက်ကို နားမလည်နိုင်ပါ။',
  'error.unauthenticated': 'ကျေးဇူးပြု၍ အကောင့် ပြန်ဝင်ပါ။',
  'error.forbidden': 'ဤလုပ်ဆောင်ချက်ကို ပြုလုပ်ခွင့် မရှိပါ။',
  'error.not_found': 'မတွေ့ပါ။',
  'error.method_not_allowed': 'ဤလုပ်ဆောင်ချက်ကို အသုံးပြု၍ မရပါ။',
  'error.conflict': 'မှတ်တမ်း ပြောင်းလဲသွားခြင်း သို့မဟုတ် အသုံးပြုနေခြင်းကြောင့် ယခု ပြုလုပ်၍ မရပါ။',
  'error.validation_failed': 'အမှားပြထားသော အကွက်များကို စစ်ဆေးပါ။',
  'error.too_many_requests': 'ကြိုးစားမှု များလွန်းနေပါသည်။ တစ်မိနစ်ခန့် စောင့်ပြီး ထပ်ကြိုးစားပါ။',
  'error.pdf_unavailable': 'ယခု PDF ဖန်တီး၍ မရပါ။ နောက်မှ ထပ်ကြိုးစားပါ သို့မဟုတ် အစီရင်ခံစာကို ပုံနှိပ်ပါ။',
  'error.server_error': 'ဆာဗာတွင် အမှားတစ်ခု ဖြစ်ပေါ်ခဲ့သည်။ နောက်မှ ထပ်ကြိုးစားပါ။',
  'validation.required': 'ဤအကွက်ကို ဖြည့်ရန် လိုအပ်ပါသည်။',
  'validation.in': 'ရွေးချယ်စရာများထဲမှ တစ်ခုကို ရွေးပါ။',
  'validation.max': 'ရှည်လွန်းနေပါသည်။',
  'validation.min': 'တိုလွန်းနေပါသည်။',
  'validation.email': 'မှန်ကန်သော အီးမေးလ်လိပ်စာ ထည့်ပါ။',
  'validation.date': 'မှန်ကန်သော ရက်စွဲ ထည့်ပါ။',
  'validation.before': 'စောသော ရက်စွဲ ထည့်ပါ။',
  'validation.after': 'နောက်ကျသော ရက်စွဲ ထည့်ပါ။',
  'validation.uuid': 'ဤတန်ဖိုး မမှန်ကန်ပါ။',
  'validation.exists': 'ရှာမတွေ့ပါ။',
  'validation.unique': 'ဤတန်ဖိုးကို အသုံးပြုပြီး ဖြစ်ပါသည်။',
  'validation.invalid': 'ဤတန်ဖိုး မမှန်ကန်ပါ။',
  'validation.auth.failed': 'အီးမေးလ် သို့မဟုတ် စကားဝှက် မှားနေပါသည်။',

  // Administration menu
  'nav.administration': 'စီမံခန့်ခွဲမှု',
  'nav.overview': 'အကျဉ်းချုပ်',
  'nav.people': 'လူများ',
  'nav.students': 'ကျောင်းသားများ',
  'nav.teachers': 'ဆရာ/ဆရာမများ',
  'nav.guardians': 'မိဘနှင့် အုပ်ထိန်းသူများ',
  'nav.linkRequests': 'အုပ်ထိန်းသူ ချိတ်ဆက်ရန် တောင်းဆိုချက်များ',
  'nav.assignments': 'ဆရာ/ဆရာမ တာဝန်ချထားမှု',
  'nav.subAdmins': 'လက်ထောက် စီမံခန့်ခွဲသူ ခွင့်ပြုချက်',
  'nav.records': 'မှတ်တမ်းများ',
  'nav.attendance': 'ကျောင်းတက်ရောက်မှု',
  'nav.reports': 'လစဉ် အစီရင်ခံစာများ',
  'nav.structure': 'ကျောင်းဖွဲ့စည်းပုံ',
  'nav.academicYears': 'ပညာသင်နှစ်များ',
  'nav.classes': 'အတန်းများ',
  'nav.sections': 'အခန်းများ',
  'nav.subjects': 'ဘာသာရပ်များ',
  'nav.examPeriods': 'စာမေးပွဲကာလများ',
  'nav.settings': 'ကျောင်း ဆက်တင်များ',
  'nav.language': 'ဘာသာစကား',

  // School language setting
  'settings.language.title': 'ကျောင်း၏ ဘာသာစကား',
  'settings.language.intro':
    'မိမိဘာသာ မရွေးချယ်ရသေးသူများ မြင်ရမည့် ဘာသာစကား ဖြစ်ပါသည်။ လူတိုင်း မိမိအတွက် ပြောင်းလဲနိုင်ပါသည်။ ဘာသာစကားသည် မည်သူမဆို မြင်ခွင့် သို့မဟုတ် လုပ်ခွင့်ကို ပြောင်းလဲခြင်း မရှိပါ။',
  'settings.language.field': 'ပုံသေ ဘာသာစကား',

  // Attendance statuses
  'attendance.status.present': 'တက်ရောက်',
  'attendance.status.absent': 'ပျက်ကွက်',
  'attendance.status.late': 'နောက်ကျ',
  'attendance.status.leave': 'ခွင့်',

  // Family panel
  'parent.kicker': 'မိဘ / အုပ်ထိန်းသူ',
  'parent.title': 'ကျွန်ုပ်၏ ကလေးများ',
  'parent.welcome': 'မင်္ဂလာပါ၊ {name}။',
  'parent.addChild': 'ကလေး ထည့်ရန်',
  'parent.empty': 'သင့်အကောင့်နှင့် ချိတ်ဆက်ထားသော ကလေး မရှိသေးပါ။',
  'parent.emptyLink': 'သင့်ကလေးကို ထည့်ပေးရန် ကျောင်းကို တောင်းဆိုပါ',
  'parent.notEnrolled': 'အတန်းတွင် စာရင်းမသွင်းရသေးပါ',
  'parent.noLongerEnrolled': 'ကျောင်းတွင် မရှိတော့ပါ',
  'parent.noReports': 'ထုတ်ပြန်ထားသော အစီရင်ခံစာ မရှိသေးပါ။',
  'parent.reportCount.one': 'ထုတ်ပြန်ထားသော အစီရင်ခံစာ ၁ စောင်',
  'parent.reportCount.other': 'ထုတ်ပြန်ထားသော အစီရင်ခံစာ {count} စောင်',
  'parent.reports': 'အစီရင်ခံစာများ',
  'parent.reportsFor': '{name} ၏ အစီရင်ခံစာများ',
  'parent.attendance': 'ကျောင်းတက်ရောက်မှု',
  'parent.attendanceFor': '{name} ၏ ကျောင်းတက်ရောက်မှု',
  'parent.backToChildren': '← ကျွန်ုပ်၏ ကလေးများ',
  'parent.childNotLinked': 'ဤကလေးသည် သင့်အကောင့်နှင့် ချိတ်ဆက်ထားခြင်း မရှိပါ။',

  'childReports.title': 'အစီရင်ခံစာများ',
  'childReports.none': 'ထုတ်ပြန်ထားသော အစီရင်ခံစာ မရှိသေးပါ။ ကျောင်းက အတည်ပြုပြီးမှ ဤနေရာတွင် ပေါ်လာပါမည်။',
  'childReports.corrected': 'ပြင်ဆင်ထားသည် (မူ {revision})',
  'childReports.view': 'ကြည့်ရန်',
  'childReports.viewAria': '{period} အစီရင်ခံစာကို ကြည့်ရန်',

  'report.allReports': '← အစီရင်ခံစာ အားလုံး',
  'report.print': 'ပုံနှိပ်ရန်',
  'report.downloadPdf': 'PDF ဒေါင်းလုဒ်ရယူရန်',
  'report.downloadingPdf': 'PDF ပြင်ဆင်နေသည်…',
  'report.notFound': 'အစီရင်ခံစာ မတွေ့ပါ။',
  'report.kicker': 'လစဉ် အစီရင်ခံစာ · {period}',
  'report.studentNumber': 'ကျောင်းသားအမှတ် {number}',
  'report.caption': 'အမှတ်များနှင့် ဆရာ/ဆရာမ၏ မှတ်ချက်များ',
  'report.subject': 'ဘာသာရပ်',
  'report.mark': 'အမှတ်',
  'report.notAssessed': 'အကဲဖြတ်ခြင်း မပြုလုပ်ရ',
  'report.teacherComment': 'ဆရာ/ဆရာမ၏ မှတ်ချက်',
  'report.attendance': 'ကျောင်းတက်ရောက်မှု ({range})',
  'report.generalComment': 'ယေဘုယျ မှတ်ချက်',
  'report.publishedBy': '{date} တွင် {name} က ထုတ်ပြန်သည်',
  'report.correctedVersion': 'မူ {revision} (ပြင်ဆင်ထားသည်)',
  'report.correctionTitle': 'ဤအစီရင်ခံစာကို ပြင်ဆင်ထားပါသည်',
  'report.correctionText': '{date} တွင် ထုတ်ပြန်ခဲ့သော မူကို အစားထိုးပါသည်။',
  'report.correctionReason': 'အကြောင်းရင်း- {reason}',
  'report.seeEarlier': 'ယခင်မူကို ကြည့်ရန်',
  'report.earlierTitle': 'ဤသည်မှာ ယခင်မူ ဖြစ်ပါသည်',
  'report.earlierText': 'ကျောင်းက ဤအစီရင်ခံစာကို ပြင်ဆင်ခဲ့ပါသည်။ နှိုင်းယှဉ်ကြည့်နိုင်ရန် ယခင်မူကို သိမ်းထားပါသည်။',
  'report.seeCurrent': 'လက်ရှိမူကို ကြည့်ရန်',

  'childAttendance.title': 'ကျောင်းတက်ရောက်မှု',
  'childAttendance.month': 'လ',
  'childAttendance.none': 'ဤလအတွက် ကျောင်းတက်ရောက်မှု မှတ်တမ်း မရှိသေးပါ။',

  'addChild.title': 'ကလေး ထည့်ရန်',
  'addChild.intro':
    'သင့်အကောင့်နှင့် ကလေးကို ချိတ်ဆက်ပေးရန် ကျောင်းကို တောင်းဆိုပါ။ မည်သည့်အချက်အလက်ကိုမျှ မမြင်ရမီ သင်သည် ကလေး၏ မိဘ သို့မဟုတ် အုပ်ထိန်းသူ ဖြစ်ကြောင်း ကျောင်းက စစ်ဆေးပါမည်။ ထို့ကြောင့် ရက်အနည်းငယ် ကြာနိုင်ပါသည်။ ကျောင်းက သင့်ကို ဆက်သွယ်နိုင်သည် သို့မဟုတ် ရုံးခန်းသို့ လာရောက်ရန် ပြောနိုင်ပါသည်။',
  'addChild.studentNumber': 'ကျောင်းသားအမှတ်',
  'addChild.studentNumberHint': 'ကျောင်းစာများနှင့် အစီရင်ခံစာများတွင် ပါသည်၊ ဥပမာ S-0001',
  'addChild.studentName': 'ကလေး၏ အမည်အပြည့်အစုံ',
  'addChild.dateOfBirth': 'မွေးသက္ကရာဇ် (မဖြစ်မနေ မဟုတ်)',
  'addChild.relationship': 'သင်သည် ကလေး၏…',
  'addChild.relationshipHint': 'အမေ၊ အဖေ၊ အဘိုး/အဘွား၊ အဒေါ်…',
  'addChild.note': 'ကျောင်းသိထားသင့်သည့် အချက် (မဖြစ်မနေ မဟုတ်)',
  'addChild.send': 'တောင်းဆိုချက် ပို့ရန်',
  'addChild.sent': 'တောင်းဆိုချက် ပို့ပြီးပါပြီ။ ကျောင်းက စစ်ဆေးပါမည်။',
  'addChild.yourRequests': 'သင်၏ တောင်းဆိုချက်များ',
  'addChild.noRequests': 'ကလေး တစ်ဦးမျှ မတောင်းဆိုရသေးပါ။',
  'addChild.requestLine': '{relationship} အဖြစ် · {date} တွင် ပို့သည်',
  'addChild.withdraw': 'ပြန်ရုပ်သိမ်းရန်',
  'addChild.withdrawAria': '{name} အတွက် တောင်းဆိုချက်ကို ပြန်ရုပ်သိမ်းရန်',
  'addChild.withdrawConfirm': '{name} အတွက် တောင်းဆိုချက်ကို ပြန်ရုပ်သိမ်းမလား။',
  'addChild.status.pending': 'ကျောင်း၏ စစ်ဆေးမှုကို စောင့်နေသည်',
  'addChild.status.approved': 'အတည်ပြုပြီး',
  'addChild.status.rejected': 'အတည်မပြုနိုင်ပါ',
  'addChild.status.withdrawn': 'ပြန်ရုပ်သိမ်းပြီး',
  'addChild.message.pending': 'ကျောင်းက ဤတောင်းဆိုချက်ကို စစ်ဆေးနေပါသည်။ အတည်ပြုပြီးပါက ကလေးကို သင့်စာရင်းတွင် မြင်ရပါမည်။',
  'addChild.message.approved': 'အတည်ပြုပြီးပါပြီ။ ကလေးကို သင့်စာရင်းတွင် ယခု မြင်ရပါမည်။',
  'addChild.message.rejected': 'ကျောင်းက ဤတောင်းဆိုချက်ကို အတည်မပြုနိုင်ပါ။ ကျောင်းရုံးကို ဆက်သွယ်ပါ။',
  'addChild.message.withdrawn': 'ဤတောင်းဆိုချက်ကို သင် ပြန်ရုပ်သိမ်းခဲ့သည်။',

  // Administration and teacher panels
  ...myStaff,
}
