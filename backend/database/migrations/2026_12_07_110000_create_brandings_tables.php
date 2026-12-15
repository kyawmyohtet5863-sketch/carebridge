<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * School branding (planning report v1.1, section 6): name, logo and two theme
 * colours. One shared draft (`version` is null), plus every published version.
 */
return new class extends Migration
{
    public function up(): void
    {
        // Small PNG files (200 KB at most), kept in the database so that
        // backups and prior-version recovery always include them.
        Schema::create('branding_logos', function (Blueprint $table) {
            $table->id();
            $table->char('hash', 64)->unique(); // SHA-256 of the file
            $table->text('data');               // base64
            $table->timestamps();
        });

        Schema::create('brandings', function (Blueprint $table) {
            $table->id();
            $table->unsignedInteger('version')->nullable()->unique(); // null: the draft

            // null: the CareBridge default (config/branding.php)
            $table->string('name', 60)->nullable();
            $table->char('primary_color', 7)->nullable(); // #rrggbb
            $table->char('accent_color', 7)->nullable();
            $table->foreignId('logo_id')->nullable()->constrained('branding_logos');

            // The draft only: goes up with every change, so nobody overwrites
            // or publishes a draft they have not seen.
            $table->unsignedInteger('revision')->default(1);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('published_at')->nullable();
            $table->timestamps();

            $table->index('logo_id');
        });

        DB::table('brandings')->insert(['created_at' => now(), 'updated_at' => now()]);
    }

    public function down(): void
    {
        Schema::dropIfExists('brandings');
        Schema::dropIfExists('branding_logos');
    }
};
