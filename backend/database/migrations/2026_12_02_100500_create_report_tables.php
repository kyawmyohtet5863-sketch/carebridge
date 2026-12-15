<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Monthly reports and their workflow:
 * draft -> submitted -> published -> archived, with submitted -> returned -> draft.
 * Guardians may only read published and archived reports.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('monthly_reports', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->unique();
            $table->foreignId('student_id')->constrained();
            $table->foreignId('section_id')->constrained();
            $table->foreignId('exam_period_id')->constrained();
            $table->enum('status', ['draft', 'submitted', 'returned', 'published', 'archived'])
                ->default('draft');
            $table->unsignedInteger('revision')->default(0); // increases on each publication

            $table->foreignId('submitted_by')->nullable()->constrained('users');
            $table->timestamp('submitted_at')->nullable();
            $table->foreignId('returned_by')->nullable()->constrained('users');
            $table->timestamp('returned_at')->nullable();
            $table->text('return_reason')->nullable();
            $table->foreignId('published_by')->nullable()->constrained('users');
            $table->timestamp('published_at')->nullable();
            $table->timestamps();

            $table->unique(['student_id', 'exam_period_id']);
            $table->index(['section_id', 'exam_period_id']);
            $table->index('status');
        });

        Schema::create('report_comments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('monthly_report_id')->constrained()->cascadeOnDelete();
            $table->foreignId('subject_id')->nullable()->constrained(); // null = general comment
            $table->foreignId('author_id')->constrained('users');
            $table->text('body');
            $table->timestamps();

            $table->index('monthly_report_id');
        });

        // An immutable record of every publication, so a published report can
        // be reproduced exactly even if it is later corrected and republished.
        Schema::create('report_publications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('monthly_report_id')->constrained();
            $table->unsignedInteger('revision');
            $table->foreignId('published_by')->constrained('users');
            $table->timestamp('published_at');
            $table->json('snapshot');
            $table->timestamps();

            $table->unique(['monthly_report_id', 'revision']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('report_publications');
        Schema::dropIfExists('report_comments');
        Schema::dropIfExists('monthly_reports');
    }
};
