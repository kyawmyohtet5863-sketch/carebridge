<?php

/*
 * Labels on the report PDF (planning report v1.1, section 7). They follow
 * the web wording (web/src/i18n/en.ts, `report.*`). Names, marks and
 * comments are printed as written, never translated.
 */
return [
    'kicker' => 'Monthly report · :period',
    'student_number' => 'Student number :number',
    'subject' => 'Subject',
    'mark' => 'Mark',
    'grade' => 'Grade',
    'grades' => 'Grades:',
    'grade_from' => ':grade from :percent%',
    'not_assessed' => 'Not assessed',
    'teacher_comment' => "Teacher's comment",
    'attendance' => 'Attendance (:from to :to)',
    'present' => 'Present',
    'absent' => 'Absent',
    'late' => 'Late',
    'leave' => 'Leave',
    'general_comment' => 'General comment',
    'published_by' => 'Published by :name on :date',
    'version' => 'Version :revision',
    'corrected_version' => 'Version :revision (corrected)',
    'correction_title' => 'This report was corrected',
    'correction_text' => 'It replaces the version published on :date.',
    'correction_reason' => 'Reason: :reason',
    'earlier_title' => 'This is an earlier version',
    'earlier_text' => 'The school corrected this report. Version :latest is the current version.',
];
