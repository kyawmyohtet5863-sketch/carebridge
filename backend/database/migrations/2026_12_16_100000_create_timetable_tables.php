<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Weekly timetable: what each section is taught on which weekday and lesson
 * period, and by whom.
 *
 * - lesson_periods: the school's lesson times, the same every school day.
 * - timetable_lessons: one teacher assignment in one slot. The assignment
 *   already says which section, subject and teacher; section_id is copied so
 *   the database allows only one lesson per section, weekday and period.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('lesson_periods', function (Blueprint $table) {
            $table->id();
            $table->string('name', 50);
            // 24-hour HH:MM in school time.
            $table->string('starts_at', 5)->unique();
            $table->string('ends_at', 5);
            $table->timestamps();
        });

        Schema::create('timetable_lessons', function (Blueprint $table) {
            $table->id();
            $table->foreignId('section_id')->constrained()->restrictOnDelete();
            $table->foreignId('teacher_assignment_id')->constrained()->restrictOnDelete();
            $table->foreignId('lesson_period_id')->constrained()->restrictOnDelete();
            // ISO weekday: 1 = Monday ... 7 = Sunday.
            $table->unsignedTinyInteger('weekday');
            $table->timestamps();

            $table->unique(['section_id', 'weekday', 'lesson_period_id']);
            $table->index(['teacher_assignment_id']);
            $table->index(['lesson_period_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('timetable_lessons');
        Schema::dropIfExists('lesson_periods');
    }
};
