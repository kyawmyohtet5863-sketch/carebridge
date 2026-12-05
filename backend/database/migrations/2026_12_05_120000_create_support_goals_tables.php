<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Practical support goals (planning report v1.1, section 5): the student's
 * preference, one realistic action, a responsible adult and a follow-up date,
 * agreed with the family. Every step (agreement, comments, reviews with
 * evidence, revisions, completion with reflection, closure) is an event on
 * the goal's timeline, shown to the student's circle.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('support_goals', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->unique();
            $table->foreignId('student_id')->constrained();
            $table->foreignId('proposed_by')->constrained('users');
            $table->foreignId('responsible_user_id')->constrained('users');

            $table->string('title', 200);
            $table->text('student_preference')->nullable();
            $table->text('action');
            $table->date('follow_up_on');

            $table->string('status', 12)->default('proposed');
            // Increases each time the goal is revised.
            $table->unsignedInteger('revision')->default(1);
            $table->timestamps();

            $table->index(['student_id', 'status']);
        });

        // Rows are only ever added.
        Schema::create('support_goal_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('support_goal_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained();
            // proposed, agreed, commented, started, reviewed, continued, revised, completed, closed
            $table->string('type', 12);
            $table->text('body')->nullable();
            // A revision keeps what it replaced; continuing keeps the new follow-up date.
            $table->json('details')->nullable();
            $table->unsignedInteger('revision');
            $table->timestamp('created_at')->nullable();

            $table->index('support_goal_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('support_goal_events');
        Schema::dropIfExists('support_goals');
    }
};
