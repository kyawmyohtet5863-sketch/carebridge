<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Earlier versions of shared growth entries (planning report v1.1, section 4:
 * readers see the "relevant shared revision history"). A row is written when
 * a revision replaces a version that readers could have seen; rows are only
 * ever added. Draft wording that was never shared is not kept.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('portfolio_entry_revisions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('portfolio_entry_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('revision');
            $table->string('kind', 20);
            $table->string('context', 10);
            $table->date('occurred_on');
            $table->string('title', 150);
            $table->text('observation');
            $table->text('interpretation')->nullable();
            $table->text('student_words')->nullable();
            $table->text('next_step')->nullable();
            // Why this version was made (null for the first), and when.
            $table->text('reason')->nullable();
            $table->timestamp('made_at')->nullable();
            $table->timestamp('replaced_at');

            $table->unique(['portfolio_entry_id', 'revision']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('portfolio_entry_revisions');
    }
};
