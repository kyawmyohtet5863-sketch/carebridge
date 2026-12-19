<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Teacher absence and cover.
 *
 * - teacher_absences: the days a teacher is away, both included.
 * - lesson_covers: who takes one of their lessons on one date. The section,
 *   subject and lesson period are copied from the timetable, so a past cover
 *   still says what was taught when the timetable changes later.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('teacher_absences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('teacher_id')->constrained()->restrictOnDelete();
            $table->date('starts_on');
            $table->date('ends_on');
            // For school-wide administrators only. Never health details.
            $table->string('note', 500)->nullable();
            $table->foreignId('recorded_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();

            $table->index(['teacher_id', 'starts_on']);
            $table->index(['ends_on']);
        });

        Schema::create('lesson_covers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('teacher_absence_id')->constrained()->cascadeOnDelete();
            $table->date('date');
            $table->foreignId('section_id')->constrained()->restrictOnDelete();
            $table->foreignId('subject_id')->constrained()->restrictOnDelete();
            $table->foreignId('lesson_period_id')->constrained()->restrictOnDelete();
            // Who covers.
            $table->foreignId('teacher_id')->constrained()->restrictOnDelete();
            $table->foreignId('assigned_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();

            // One cover per lesson, and a teacher covers one lesson at a time.
            $table->unique(['section_id', 'date', 'lesson_period_id']);
            $table->unique(['teacher_id', 'date', 'lesson_period_id']);
            $table->index(['teacher_absence_id']);
            $table->index(['lesson_period_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('lesson_covers');
        Schema::dropIfExists('teacher_absences');
    }
};
