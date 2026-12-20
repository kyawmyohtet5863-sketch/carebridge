// The guide's text and pictures, together, so that the number on a picture is
// always the number of its step. After changing only text: node build.mjs.
// After changing a picture, or when the app looks different: node shots.mjs.
//
// Finders: 'b:Save' a button, link or label by its text or aria-label;
//          'f:Email' the field with that label; 't:…' text; 'css:…' a selector.
//          'b:View#1' is the second one on the page.
// A picture: { as, path, phone, do, marks: { step: finder }, from, to, height }.
//
// The phone app's pictures are screenshots of the Android app, not of the web:
// { app: 'screenshot', top, bottom, marks: { step: [left, top, right, bottom] } },
// in pixels of a 1080 x 2400 screenshot. See tools/app-shots.mjs.

const parent = { as: 'guardian.one', phone: true }
const teacher = { as: 'math.teacher' }
const admin = { as: 'admin' }
const menu = (path) => `css:nav a[href="/admin/${path}"]`

export const parts = [
  {
    id: 'everyone', title: 'Everyone', who: 'Sign in, password and language',
    intro: 'Start here. These steps are the same for parents, teachers and the school office.',
    tasks: [
      {
        id: 'sign-in', title: 'Sign in',
        intro: 'The school makes your account and gives you your email and a first password. There is no “Sign up” button, because CareBridge holds information about children.',
        steps: ['Open the CareBridge address the school gave you. Type your email.', 'Type your password.', 'Tick Keep me signed in only on your own phone or computer. Never tick it on a shared one.', 'Press Sign in.'],
        note: 'Forgotten your password? Ask the school office. They can set a new one for you. CareBridge signs you out by itself after 2 hours without use, or after 30 days if you ticked Keep me signed in.',
        pictures: [{ path: '/login', phone: true, marks: { 1: 'f:Email', 2: 'f:Password', 3: 't:Keep me signed in', 4: 'css:form button[type=submit]' }, to: 't:Forgotten your password' }],
      },
      {
        id: 'own-password', title: 'Choose your own password',
        intro: 'CareBridge asks for this the first time you sign in, and after the school sets a new password for you. From then on, nobody at the school knows your password.',
        steps: ['Type the temporary password from the school once more.', 'Type a new password with at least 8 characters.', 'Type the new password again.', 'Press Save my password.'],
        pictures: [{ as: 'new.parent', phone: true, path: '/parent', marks: { 1: 'f:Temporary password from the school', 2: 'f:New password', 3: 'f:New password again', 4: 'b:Save my password' } }],
      },
      {
        id: 'language', title: 'Change the language, or use dark colours',
        steps: ['Press English or မြန်မာ at the top of any page.', 'Press your own name to open My account.', 'Under Light or dark, choose Automatic, Light or Dark.'],
        note: 'This only changes what you see. Names and comments stay in the language they were written in.',
        pictures: [{ ...parent, path: '/account', marks: { 1: 'b:English', 2: 'css:header a[href="/account"]', 3: 'b:Light' }, to: 'b:Dark' }],
      },
      {
        id: 'password', title: 'Change your password, or sign out another device',
        steps: ['Press your name at the top of the page. Under Password, type your current password.', 'Type the new password, then type it again.', 'Press Change password. Your other devices are signed out.', 'Under Where you are signed in, sign out any phone or computer you no longer use.'],
        pictures: [{ ...parent, path: '/account', marks: { 1: 'f:Current password', 2: 'f:New password', 3: 'b:Change password', 4: 't:Where you are signed in' }, from: 't:Use at least 8' }],
      },
    ],
  },
  {
    id: 'parents', title: 'Parents and guardians', who: 'Reports, attendance and talking with the school',
    intro: 'The pictures show the website on a phone. On a computer, the pages have the same words and buttons. For the CareBridge app, see The phone app below.',
    tasks: [
      {
        id: 'my-children', title: 'See your children',
        intro: 'My children is the first page after you sign in. There is one box for each child.',
        steps: ['A new report, entry or answer is marked “new”.', 'If a support goal needs your answer, press Read and answer.', 'Press a button to open your child’s reports, attendance, timetable, growth portfolio or support goals.', 'Press Check details to see what the school has written down about your child.'],
        pictures: [{ ...parent, path: '/parent', marks: { 1: 't:2 new', 2: 't:Read and answer', 3: 't:Reports', 4: 't:Check details' }, to: 't:Check details' }],
      },
      {
        id: 'read-report', title: 'Read a monthly report',
        intro: 'You see a report after the school has checked and published it.',
        steps: ['On My children, press Reports. Then press View next to the month.', 'Read the mark, the grade and the teacher’s comment for each subject.', 'To keep a copy, press Print or Download PDF.', 'Press I have received this report. This tells the school you have it. It does not mean you agree with everything.', 'If something is wrong, or you want to talk about it, press the link next to it.'],
        pictures: [
          { ...parent, path: '/parent/children/{child}/reports', marks: { 1: 't:View' }, to: 't:View#1' },
          { ...parent, path: '/parent/children/{child}/reports/{published}', marks: { 2: 'css:main table', 3: 't:Download PDF', 4: 't:I have received this report', 5: 't:Something is wrong, or I want' } },
        ],
      },
      {
        id: 'marks-chart', title: 'See marks month by month',
        intro: 'The chart appears after two reports of the same school year have been published.',
        steps: ['Open Reports and go down to Marks by month. Each line is one subject.', 'Press a subject to see its line alone.', 'Press Show as a table to see the numbers.'],
        note: 'A small change up or down is normal, because exams are different every month.',
        pictures: [{ ...parent, path: '/parent/children/{child}/reports', marks: { 1: 'css:main svg[role=img]', 2: 'css:main button#1', 3: 't:Show as a table' }, from: 't:Marks by month' }],
      },
      {
        id: 'child-attendance', title: 'Check attendance',
        steps: ['On My children, press Attendance. Choose a month.', 'See how many days your child was present, absent, late or on leave.', 'If a day is wrong, press Report an error in this attendance at the end of the page.'],
        pictures: [{ ...parent, path: '/parent/children/{child}/attendance', marks: { 1: 'f:Month', 2: 'css:main dl', 3: 't:Report an error' } }],
      },
      {
        id: 'child-timetable', title: 'See the timetable',
        steps: ['On My children, press Timetable. Choose This week or Next week.', 'If the usual teacher is away, you see the name of the cover teacher.'],
        pictures: [{ ...parent, path: '/parent/children/{child}/timetable', marks: { 1: 't:This week', 2: 't:Cover teacher' }, to: 't:Cover teacher' }],
      },
      {
        id: 'parent-portfolio', title: 'Share something your child did at home',
        intro: 'The growth portfolio collects activities, interests and achievements. You can read what teachers share with you, and add your own.',
        steps: ['On My children, press Growth portfolio, then New entry. Choose the type, where it was and the date.', 'Write a short title and what happened.', 'Press Save draft. Only you can see a draft.', 'On the saved entry, press Share…, choose the teachers, and confirm that your child agreed.'],
        note: 'You can press Withdraw later. Then they no longer see the entry.',
        pictures: [{ ...parent, path: '/parent/children/{child}/portfolio', do: [['click', 'b:New entry'], ['fill', 'f:Activity', 'Painted the garden gate'], ['fill', 'f:What happened', 'Mixed the colours and finished the whole gate in one afternoon.']], marks: { 1: 'f:Type', 2: 'f:Activity', 3: 'b:Save draft' }, to: 'b:Save draft' }],
      },
      {
        id: 'agree-goal', title: 'Answer a support goal',
        intro: 'A support goal is one small thing that the school and the family do together. It starts only after you agree.',
        steps: ['On My children, press Support goals. Read the goal, the action and the follow-up date.', 'To say yes, press Agree. You can add a note for the teachers.', 'To ask something, or if you do not agree, press Add a comment.'],
        pictures: [{ ...parent, path: '/parent/children/{child}/support', marks: { 1: 't:Practise fractions at home', 2: 't:Agree', 3: 't:Add a comment' }, to: 't:Add a comment' }],
      },
      {
        id: 'ask-school', title: 'Ask the school for a correction or a talk',
        steps: ['On My children, press Requests to the school. Choose your child.', 'Choose what you need: a correction or a conversation.', 'Choose what it is about.', 'Write what is wrong, or what you would like to talk about.', 'Press Send request.', 'Come back to this page to read the answer. You will not get a message when the school answers.'],
        note: 'If a child is in danger or it is urgent, do not use this form. Contact the school directly.',
        pictures: [{ ...parent, path: '/parent/requests?child={child}&topic=attendance', do: [['fill', 'f:What is wrong, and what should it say?', 'My child was at school on Monday.']], marks: { 1: 'f:Child', 2: 'f:What do you need?', 3: 'f:What is it about?', 4: 'f:What is wrong, and what should it say?', 5: 'b:Send request', 6: 't:Your requests' }, to: 't:Your requests' }],
      },
      {
        id: 'add-child', title: 'Add a child to your account',
        intro: 'The school checks every request before you can see anything about the child. This can take a few days.',
        steps: ['On My children, press Add a child. Type the student number from a school letter or report.', 'Type the child’s full name.', 'Write who you are to the child, for example mother or grandfather.', 'Press Send request.', 'Under Your requests, you can see whether the school has answered.'],
        pictures: [{ ...parent, path: '/parent/add-child', marks: { 1: 'f:Student number', 2: "f:Child's full name", 3: "f:You are the child's…", 4: 'b:Send request', 5: 't:Your requests' } }],
      },
    ],
  },
  {
    id: 'app', title: 'The phone app', who: 'For parents: CareBridge on an Android phone',
    intro: 'Parents and guardians can also use the CareBridge app on an Android phone. It shows the same information as the website, with your school’s name and logo at the top. Ask the school how to get the app. An iPhone version is being prepared.',
    tasks: [
      {
        id: 'app-sign-in', title: 'Sign in to the app',
        intro: 'Use the same email and password as on the website.',
        steps: ['Type your email.', 'Type your password.', 'Tick Keep me signed in only on your own phone. Never tick it on a shared phone.', 'Press Sign in.'],
        note: 'To change the language, press English or မြန်မာ at the top. To sign out, press the door button at the top of My children.',
        pictures: [{ app: 'sign-in', top: 130, bottom: 1560, marks: { 1: [53, 577, 1028, 724], 2: [53, 829, 1028, 976], 3: [53, 997, 1028, 1207], 4: [53, 1249, 1028, 1375] } }],
      },
      {
        id: 'app-children', title: 'Your children in the app',
        intro: 'My children is the first page after you sign in. There is one box for each child.',
        steps: ['A new report is marked “new”.', 'Press a button to open your child’s reports, attendance, timetable, growth portfolio or support goals.', 'Press Check details to see what the school has written down about your child.'],
        note: 'My account is under the welcome line. Requests to the school and Add a child are at the end of the page.',
        pictures: [{ app: 'children', top: 282, bottom: 1330, marks: { 1: [465, 837, 556, 879], 2: [87, 916, 920, 1189], 3: [87, 1189, 418, 1315] } }],
      },
      {
        id: 'app-report', title: 'Read a report and keep a copy',
        intro: 'On My children, press Reports. Then press the month.',
        steps: ['Read the mark and the grade for each subject. Not assessed means your child did not take that exam.', 'Press I have received this report. This tells the school you have it. It does not mean you agree with everything.', 'To keep a copy, press Save or share as PDF. Your phone asks where to save or send the file.', 'If something is wrong, or you want to talk about it, press Ask about this report.'],
        pictures: [{ app: 'report', top: 282, bottom: 2310, marks: { 1: [87, 549, 993, 1022], 2: [87, 1809, 993, 1935], 3: [42, 2022, 595, 2148], 4: [42, 2169, 538, 2295] } }],
      },
      {
        id: 'app-marks-chart', title: 'See marks month by month in the app',
        intro: 'The chart appears after two reports of the same school year have been published.',
        steps: ['Open Reports and go down to Marks by month. Each line is one subject. Touch the chart to read one month below it.', 'Press a subject to see its line alone.', 'Press Show as a table to see the numbers.'],
        note: 'A gap in a line means the subject was not assessed that month. A small change up or down is normal, because exams are different every month.',
        pictures: [{ app: 'marks-chart', top: 770, bottom: 2300, marks: { 1: [87, 1258, 993, 1836], 2: [376, 1124, 749, 1224], 3: [87, 2124, 538, 2250] } }],
      },
      {
        id: 'app-requests', title: 'Send a request to the school from the app',
        intro: 'Press Ask about this report on a report, Report an error on the attendance page, or New request on Requests to the school. The form already knows the child and the topic.',
        steps: ['Choose what you need: a correction or a conversation.', 'Choose what it is about.', 'If it is about one day, choose the date. You can leave it empty.', 'Write what is wrong, or what you would like to talk about.', 'Press Send request.', 'Requests to the school is at the end of My children. Press New request to ask about something else.', 'Each request shows whether it is Waiting, Being handled or Answered.', 'If you no longer need it, press Withdraw request.', 'The school’s answer appears under your request. You will not get a message, so please check back.'],
        note: 'If a child is in danger or it is urgent, do not use this form. Contact the school directly.',
        pictures: [
          { app: 'request-form', top: 420, bottom: 2120, marks: { 1: [53, 500, 726, 626], 2: [53, 731, 979, 1151], 3: [53, 1256, 226, 1382], 4: [53, 1539, 1028, 1875], 5: [53, 1980, 1028, 2106] } },
          { app: 'requests', top: 300, bottom: 1850, marks: { 6: [42, 971, 468, 1097], 7: [87, 1309, 993, 1677], 8: [87, 1708, 517, 1834] } },
          { app: 'requests-answered', top: 1550, bottom: 2200, marks: { 9: [121, 1933, 959, 2174] } },
        ],
      },
      {
        id: 'app-details', title: 'Check your child’s details',
        intro: 'On My children, press Check details.',
        steps: ['Read what the school has written down: name, student number, date of birth, class and status.', 'If something is wrong, press Ask for a correction under it.', 'Your link to this child shows how you are related to the child, and when the school checked it.', 'Write what it should say. The form already says which detail it is about.', 'Press Send request.'],
        note: 'The corrections you asked for are listed at the top of the page until the school answers. The page also shows your child’s teachers this year.',
        pictures: [
          { app: 'details', top: 610, bottom: 2270, marks: { 1: [87, 639, 993, 755], 2: [87, 755, 488, 881], 3: [87, 1605, 993, 2114] } },
          { app: 'correction-form', top: 470, bottom: 2120, marks: { 4: [53, 1539, 1028, 1875], 5: [53, 1980, 1028, 2106] } },
        ],
      },
      {
        id: 'app-account', title: 'Your account in the app',
        intro: 'On My children, press My account.',
        steps: ['Choose Automatic, Light or Dark. Automatic follows your phone’s setting.', 'To change your password, type your current password, then the new one twice.', 'Press Change password. This signs you out on your other devices, but not on this phone.', 'Where you are signed in lists your phones and computers. Press Sign out under one you no longer use.', 'Press Sign out all other devices if you do not recognise one, and change your password too.'],
        note: 'Ask the school if your name or email needs to change.',
        pictures: [
          { app: 'account', top: 900, bottom: 2330, marks: { 1: [87, 1225, 805, 1351], 2: [87, 1830, 993, 1975] } },
          { app: 'account-devices', top: 380, bottom: 2290, marks: { 3: [87, 660, 993, 786], 4: [87, 1568, 319, 1694], 5: [87, 2124, 993, 2250] } },
        ],
      },
      {
        id: 'app-add-child', title: 'Ask the school to add a child',
        intro: 'If a child of yours is not on My children, ask the school to link them to your account. The school checks that you are the child’s parent or guardian first, so this can take a few days.',
        steps: ['Press Add a child at the end of My children.', 'Type the student number. It is on school letters and reports.', 'Type the child’s full name.', 'If you like, choose the date of birth.', 'Write how you are related to the child: mother, father, grandparent, aunt…', 'Press Send request.', 'Your request shows Waiting for the school. The child appears on My children once the school approves it.', 'If you asked by mistake, press Withdraw.'],
        note: 'The school may contact you or ask you to visit the office. If the school cannot confirm it, your request shows Not confirmed. Then please contact the school office.',
        pictures: [
          { app: 'children-end', top: 1990, bottom: 2330, marks: { 1: [42, 2169, 1038, 2295] } },
          { app: 'add-child', top: 380, bottom: 2030, marks: { 2: [87, 522, 993, 669], 3: [87, 774, 993, 921], 4: [87, 1026, 260, 1152], 5: [87, 1309, 993, 1456], 6: [87, 1876, 993, 2002] } },
          { app: 'add-child-requests', top: 1060, bottom: 1650, marks: { 7: [87, 1258, 467, 1310], 8: [87, 1479, 349, 1605] } },
        ],
      },
    ],
  },
  {
    id: 'teachers', title: 'Teachers', who: 'Attendance, marks, reports and support',
    intro: 'You only see the classes and subjects the school has assigned to you.',
    tasks: [
      {
        id: 'teacher-today', title: 'See what to do today',
        intro: 'My classes is the first page after you sign in.',
        steps: ['At the top, open your timetable, your students, family requests, or growth and support.', 'Today lists what is waiting: attendance, marks, reports and family requests. Press the button next to it to start.', 'Under Your classes, open attendance, marks or reports for any of your classes.'],
        pictures: [{ ...teacher, path: '/teacher', marks: { 1: 't:My timetable', 2: 't:Today', 3: 't:Your classes' } }],
      },
      {
        id: 'take-attendance', title: 'Take attendance',
        steps: ['Press Take attendance next to your class. Check the date.', 'Choose Absent, Late or Leave for the students who need it. You can add a remark.', 'Press Mark remaining as present for everybody else.', 'Press Save attendance.'],
        note: 'If you change something saved on an earlier day, CareBridge asks for a reason. The change is kept in the history.',
        pictures: [{ ...teacher, path: '/teacher/attendance/{section}', do: [['click', 'b:Absent#1'], ['click', 'b:Late#3']], marks: { 1: 'f:Date', 2: 'b:Absent#1', 3: 'b:Mark remaining as present', 4: 'b:Save attendance' } }],
      },
      {
        id: 'enter-marks', title: 'Enter marks',
        steps: ['Press Enter marks next to your class. Choose the exam period.', 'Type the mark for each student.', 'If a student did not take the exam, tick Not assessed. Do not type 0: a zero is a score.', 'Add a short comment for the family if you want.', 'Press Save marks.'],
        note: 'Families do not see marks yet. They see them when the report is published.',
        pictures: [{ ...teacher, path: '/teacher/results/{section}/{math}', do: [['fill', 'css:main tbody tr:nth-child(1) td:nth-child(2) input:not([type=checkbox])', '78'], ['fill', 'css:main tbody tr:nth-child(2) td:nth-child(2) input:not([type=checkbox])', '64']], marks: { 1: 'f:Exam period', 2: 'css:main tbody tr:nth-child(1) td:nth-child(2) input:not([type=checkbox])', 3: 't:Not assessed#2', 4: 'css:main tbody tr:nth-child(1) td:nth-child(3) :is(input, textarea)', 5: 'b:Save marks' } }],
      },
      {
        id: 'submit-report', title: 'Finish a report and send it for approval',
        intro: 'There is one report for each student and exam period. Every subject first needs a mark, or Not assessed.',
        steps: ['Press Reports next to your class. Choose the exam period.', 'Open a student’s report.', 'Write a general comment for the family and press Save comment.', 'Press Submit for approval.'],
        note: 'After you submit, marks and comments are locked. If the office returns the report, correct it and submit it again.',
        pictures: [
          { ...teacher, path: '/teacher/sections/{section}/reports', do: [['choose', 'f:Exam period', 'November 2026']], marks: { 1: 'f:Exam period', 2: 'css:main tbody tr:nth-child(6) a' } },
          { ...teacher, path: '/teacher/reports/{draft}', marks: { 3: 'css:main textarea', 4: 'b:Submit for approval' } },
        ],
      },
      {
        id: 'teacher-timetable', title: 'See your timetable and cover lessons',
        steps: ['Press My timetable at the top of My classes. Today’s column is marked.'],
        note: 'If you cover a lesson for a colleague, it also appears on your Today list.',
        pictures: [{ ...teacher, path: '/teacher/timetable', marks: { 1: 't:Today' } }],
      },
      {
        id: 'teacher-portfolio', title: 'Record an activity, interest or achievement',
        steps: ['Press Growth and support, then Growth portfolio next to the student. Press New entry, write what happened and save the draft.', 'Only you can see a private draft. Press Share… when it is ready.', 'Choose who can see it, confirm that the student agreed, and press Share.'],
        pictures: [{ ...teacher, path: '/teacher/portfolio/{child}', do: [['click', 'b:Share “Football club”']], marks: { 1: 'b:New entry', 2: 't:Private draft', 3: 'b:Share' }, to: 'b:Share' }],
      },
      {
        id: 'teacher-goal', title: 'Plan a support goal with the family',
        steps: ['Press Growth and support, then Support goals next to the student. Press Propose a goal.', 'Write the goal and one small action that is possible before the follow-up date.', 'Choose the responsible adult and the follow-up date.', 'Press Propose. The family sees it and can agree or comment.'],
        note: 'After the family agrees, start the goal. At the follow-up date, press Review progress.',
        pictures: [{ ...teacher, path: '/teacher/support/{child}', do: [['click', 'b:Propose a goal'], ['fill', 'f:Goal', 'Bring the English book every day'], ['fill', 'f:One realistic action', 'Check the bag together every evening.']], marks: { 2: 'f:Goal', 3: 'f:Responsible adult', 4: 'b:Propose' }, to: 'b:Propose' }],
      },
      {
        id: 'teacher-request', title: 'Answer a family request',
        intro: 'You only see requests that the school office has handed to you.',
        steps: ['Press Family requests at the top of My classes, then open the request and read it.', 'Choose the outcome and write your answer.', 'Press Send answer. The family can read it.'],
        pictures: [{ ...teacher, path: '/teacher/requests/{teacherRequest}', marks: { 1: 't:Could we talk about', 2: 'f:Outcome', 3: 'b:Send answer' } }],
      },
    ],
  },
  {
    id: 'office', title: 'School office', who: 'Students, classes, requests and publishing reports',
    intro: 'A Main Admin sees every menu item. A Sub-admin sees only what a Main Admin has allowed.',
    tasks: [
      {
        id: 'overview', title: 'See what is waiting',
        steps: ['Overview is the first page. It lists the work that is waiting for you. Press a button to start.', 'Use the menu on the left to open any other page. On a phone, the menu is at the top.'],
        pictures: [{ ...admin, path: '/admin', marks: { 1: 't:Plan cover', 2: menu('students') }, height: 640 }],
      },
      {
        id: 'set-up-year', title: 'Set up a school year',
        intro: 'Do this once, in this order, before teachers and parents start.',
        steps: ['Academic years: add the year and make it the current year.', 'Classes: add each class, for example Grade 7.', 'Sections: add each section, for example A and B.', 'Subjects: add the subjects you teach.', 'Exam periods: add one for each monthly report. Open its Grades to set A, B, C and D.', 'School calendar: add holidays, so a holiday does not look like missing attendance.', 'Lesson times: add the periods of a school day.'],
        pictures: [{ ...admin, path: '/admin/exam-periods', marks: { 1: menu('academic-years'), 2: menu('classes'), 3: menu('sections'), 4: menu('subjects'), 5: menu('exam-periods'), 6: menu('settings/calendar'), 7: menu('settings/lesson-times') }, to: menu('settings/lesson-times') }],
      },
      {
        id: 'add-student', title: 'Add a student',
        steps: ['Open Students. Type the student number and the name. The date of birth helps when you check a parent’s request later.', 'Choose the section.', 'Press Add student.', 'Press a student’s name to change details, move the student, or see the family.'],
        pictures: [{ ...admin, path: '/admin/students', do: [['fill', 'f:Student number', 'S-0013'], ['fill', 'f:Name', 'Demo Student Thirteen'], ['choose', 'f:Section', 'Grade 7 A']], marks: { 1: 'f:Student number', 2: 'f:Section', 3: 'b:Add student', 4: 'b:Demo Student One' }, height: 760 }],
      },
      {
        id: 'add-teacher', title: 'Add a teacher or a parent',
        steps: ['Open Teachers, or Parents and guardians. Type the name and email.', 'Type a first password. The person must choose their own when they first sign in.', 'Press Add teacher or Add guardian.', 'Give the person their email and first password yourself. CareBridge does not send them.'],
        note: 'A new parent sees no child yet. Link the child from the student’s page, or approve the parent’s request.',
        pictures: [{ ...admin, path: '/admin/teachers', do: [['fill', 'f:Name', 'Demo History Teacher'], ['fill', 'f:Email', 'history.teacher@carebridge.test'], ['fill', 'f:Staff number', 'T-004']], marks: { 1: 'f:Name', 2: 'f:First password', 3: 'b:Add teacher' }, height: 700 }],
      },
      {
        id: 'assign-teachers', title: 'Choose who teaches what',
        intro: 'A teacher can only take attendance and enter marks for classes assigned here.',
        steps: ['Open Teacher assignments. Choose the teacher.', 'Choose the section.', 'Choose the subject.', 'Press Assign.'],
        pictures: [{ ...admin, path: '/admin/assignments', do: [['choose', 'f:Teacher', 'Demo Science'], ['choose', 'f:Section', 'Grade 8 A (2026'], ['choose', 'f:Subject', 'Science']], marks: { 1: 'f:Teacher', 2: 'f:Section', 3: 'f:Subject', 4: 'b:Assign' }, height: 700 }],
      },
      {
        id: 'plan-timetable', title: 'Plan the timetable',
        intro: 'Set the lesson times and the teacher assignments first.',
        steps: ['Open Timetable. To look at one teacher or one day instead, use Show.', 'Choose the class.', 'In each box, choose the subject and teacher.'],
        pictures: [{ ...admin, path: '/admin/timetable', do: [['choose', 'f:Section', 'Grade 7 A']], marks: { 1: 'f:Show', 2: 'f:Section', 3: 'css:main table select' } }],
      },
      {
        id: 'link-request', title: 'Check a parent’s request to see a child',
        intro: 'Knowing a child’s name or student number is not proof. Check who is asking before you approve.',
        steps: ['Open Guardian link requests, then press Review. Compare what the family says with the school record.', 'Choose how you checked the person, and write why you approve.', 'Press Approve and link. The parent can now see the child.', 'If you cannot confirm it, write a reason and press Reject request.'],
        pictures: [{ ...admin, path: '/admin/link-requests/{link}', marks: { 1: 'css:main table', 2: 'css:main select', 3: 'b:Approve and link', 4: 'b:Reject request' } }],
      },
      {
        id: 'office-request', title: 'Answer a family request',
        steps: ['Open Family requests, then open the request and read it.', 'Press Take this request, so the family can see who is handling it. You can also hand it to one of the child’s teachers.', 'Choose the outcome, write your answer and press Send answer.'],
        pictures: [
          { ...admin, path: '/admin/family-requests/{request}', marks: { 1: 't:The spelling of my', 2: 'b:Take this request' } },
          { ...admin, path: '/admin/family-requests/{request}', do: [['click', 'b:Take this request']], marks: { 3: 'b:Send answer' } },
        ],
      },
      {
        id: 'cover', title: 'Plan cover when a teacher is away',
        steps: ['Open Absence and cover. Choose the teacher and the first day away. Press Record and plan cover.', 'For each lesson, choose a teacher who is free, or cancel the lesson.', 'The cover teacher sees the lesson on their Today list. Parents see the cover teacher’s name in the timetable.'],
        pictures: [{ ...admin, path: '/admin/absences/{absence}', marks: { 2: 'css:main select#2' } }],
      },
      {
        id: 'publish', title: 'Check and publish reports',
        intro: 'Families see a report only after you publish it.',
        steps: ['Open Monthly reports. Choose the section and the exam period, then open a report that is awaiting approval.', 'Read the marks and comments. If all is right, press Publish.', 'If something is wrong, write what to correct and press Return for correction.'],
        note: 'Normally you cannot publish a report you prepared yourself. A second person checks it first.',
        pictures: [{ ...admin, path: '/admin/reports/{submitted}', marks: { 2: 'b:Publish', 3: 'b:Return for correction' } }],
      },
      {
        id: 'move-class', title: 'Move a class up at the end of the year',
        steps: ['Add next year and its sections first. Then open Move a class up and choose this year’s class.', 'Choose the class they move into. Untick any student who stays, then press the Enrol button.', 'When everything is ready, open Academic years and make the new year current. Until then, nothing changes for teachers and families.'],
        note: 'Use Copy assignments to give the new classes the same teachers.',
        pictures: [{ ...admin, path: '/admin/move-class', do: [['choose', 'f:Move students from', 'Grade 7 A'], ['choose', 'f:Into', 'Grade 8 A (2027']], marks: { 1: 'f:Move students from', 2: 'f:Into', 3: menu('academic-years') } }],
      },
    ],
  },
  {
    id: 'main-admin', title: 'Main Admin', who: 'Accounts, access and school settings',
    intro: 'These pages are for Main Admins. Branding, the school language and the change history can also be opened to a Sub-admin.',
    tasks: [
      {
        id: 'new-password', title: 'Help someone who forgot their password',
        steps: ['Open Teachers, Parents and guardians, Sub-admin access or Main Admins. Press Set a new password next to the person.', 'Make sure it is really that person. Write how you checked.', 'Press Create temporary password. Tell it to the person yourself: CareBridge shows it only once.'],
        note: 'The person is signed out everywhere and must choose their own password.',
        pictures: [{ ...admin, path: '/admin/guardians', do: [['click', 'b:Set a new password for Demo Guardian Two'], ['fill', 'f:How did you check who is asking?', 'Came to the office with an ID card.']], marks: { 2: 'f:How did you check who is asking?', 3: 'b:Create temporary password' } }],
      },
      {
        id: 'sub-admins', title: 'Let office staff do some of the work',
        intro: 'A Sub-admin starts with no access. You choose each permission, and for which section.',
        steps: ['Open Sub-admin access. Type the name, email and a first password, then press Add Sub-admin.', 'Press Manage next to the person, then choose what they may do and where. Write a reason and press Give access.', 'You can take a permission away again at any time.'],
        pictures: [{ ...admin, path: '/admin/sub-admins/{subAdmin}', marks: { 2: 'f:Access', 3: 't:Remove' } }],
      },
      {
        id: 'main-admins', title: 'Add a second Main Admin',
        intro: 'Have at least two. If one is locked out, the other can help.',
        steps: ['Open Main Admins. Type the person’s name and email, a first password and the reason.', 'Type your own password, to confirm it is you.', 'Press Add a Main Admin.'],
        note: 'A Main Admin can do everything in CareBridge. Give this only to people the school fully trusts.',
        pictures: [{ ...admin, path: '/admin/main-admins', marks: { 1: 'f:Name', 2: 'f:Your own password, to confirm it is you', 3: 'css:main form button[type=submit]' } }],
      },
      {
        id: 'branding', title: 'Set the school name, logo and colours',
        steps: ['Open Branding. Type the school name and choose the colours.', 'Press Save draft. Nobody else sees a draft.', 'Add a logo: a PNG file, 200 KB at most.', 'Check the preview. Then press Publish.'],
        pictures: [{ ...admin, path: '/admin/settings/branding', do: [['fill', 'f:School name', 'Demo School'], ['click', 'b:Save draft'], ['wait', 't:The draft is ready to publish']], marks: { 1: 'f:School name', 2: 'b:Save draft', 3: 'css:main input[type=file]', 4: 'b:Publish' } }],
      },
      {
        id: 'rules', title: 'Choose the school’s rules',
        steps: ['Language: the language people see before they choose their own.', 'Time zone: set this first. It decides which day is “today” for attendance.', 'Publishing rule: whether someone may publish a report they prepared themselves.', 'Portfolio sharing: whom growth entries may be shared with.'],
        pictures: [{ ...admin, path: '/admin/settings/timezone', marks: { 1: menu('settings/language'), 2: menu('settings/timezone'), 3: menu('settings/publishing'), 4: menu('settings/portfolio') } }],
      },
      {
        id: 'history', title: 'See who changed what',
        steps: ['Open Change history. Use Show to see only accounts, guardian links, school setup or reports.', 'Each row shows when it happened, who did it and what changed.'],
        note: 'Changes to attendance and marks have their own history on their own pages.',
        pictures: [{ ...admin, path: '/admin/audit', marks: { 1: 'f:Show', 2: 'css:main table' }, height: 640 }],
      },
    ],
  },
]

/** Every picture with its file name, in the order of the guide. */
export const allPictures = parts.flatMap((part) => part.tasks.flatMap((task) => task.pictures.map((picture, i) => ({
  ...picture, name: task.pictures.length > 1 ? `${task.id}-${i + 1}` : task.id,
}))))
/** The pictures of the website, which shots.mjs takes. */
export const pictures = allPictures.filter((picture) => !picture.app)
/** The pictures of the phone app, which app-shots.mjs makes from screenshots. */
export const appPictures = allPictures.filter((picture) => picture.app)
