<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Locale;
use App\Http\Controllers\Controller;
use App\Models\SchoolSetting;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * School-wide display settings. Language only (planning report v1.1,
 * section 7); branding comes later.
 */
class SchoolSettingsController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * GET /school: public, so the sign-in page can use the school's language
     * before anyone signs in. Contains nothing private.
     */
    public function show(): JsonResponse
    {
        return $this->present(SchoolSetting::current());
    }

    /** PATCH /school { default_locale }: Main Admin, or a Sub-admin with settings.language. */
    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'default_locale' => ['required', Rule::in(Locale::values())],
        ]);

        $settings = SchoolSetting::current();
        $settings->default_locale = Locale::from($data['default_locale']);
        $settings->updated_by = $request->user()->id;
        $settings->save();
        $this->audit->updated('school_setting', $settings);

        return $this->present($settings);
    }

    private function present(SchoolSetting $settings): JsonResponse
    {
        return response()->json(['data' => [
            'default_locale' => $settings->default_locale->value,
            'locales' => array_map(
                fn (Locale $l) => ['code' => $l->value, 'name' => $l->nativeName()],
                Locale::cases(),
            ),
        ]]);
    }
}
