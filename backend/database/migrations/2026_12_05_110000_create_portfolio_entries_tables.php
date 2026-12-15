<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Growth portfolio (planning report v1.1, section 5, "Growth and student voice").
 *
 * An entry starts as a draft private to its author. The author shares it with
 * people they choose, from the student's verified guardians and current
 * teachers, and can revise or withdraw it later. Each step is recorded.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('portfolio_entries', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->unique();
            $table->foreignId('student_id')->constrained();
            $table->foreignId('author_id')->constrained('users');

            $table->string('kind', 20);        // activity, interest, achievement
            $table->string('context', 10);     // school, home
            $table->date('occurred_on');
            $table->string('title', 150);
            // What happened, kept apart from what it might show.
            $table->text('observation');
            $table->text('interpretation')->nullable();
            $table->text('student_words')->nullable();
            $table->text('next_step')->nullable();

            $table->string('status', 12)->default('draft'); // draft, shared, withdrawn
            // Increases when an entry is changed after it was first shared.
            $table->unsignedInteger('revision')->default(1);
            $table->timestamp('revised_at')->nullable();
            $table->text('revision_reason')->nullable();
            $table->timestamp('student_agreed_at')->nullable();
            $table->timestamp('first_shared_at')->nullable();
            $table->timestamp('shared_at')->nullable();
            $table->timestamp('withdrawn_at')->nullable();
            $table->text('withdrawal_reason')->nullable();
            $table->timestamps();

            $table->index(['student_id', 'status']);
            $table->index('author_id');
        });

        // Who the author shared an entry with. Read access is checked again on
        // every request, so a revoked guardian link or a teacher who no longer
        // teaches the student ends access even while they are still listed.
        Schema::create('portfolio_entry_audiences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('portfolio_entry_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained();
            $table->timestamps();

            $table->unique(['portfolio_entry_id', 'user_id']);
            $table->index('user_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('portfolio_entry_audiences');
        Schema::dropIfExists('portfolio_entries');
    }
};
