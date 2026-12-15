<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Locale;
use App\Http\Controllers\Controller;
use App\Models\Branding;
use App\Models\BrandingLogo;
use App\Models\SchoolSetting;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

/**
 * School-wide display settings: the default language and the published
 * branding (planning report v1.1, section 6). BrandingController edits branding.
 */
class SchoolSettingsController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * GET /school: public, so the sign-in page can use the school's language
     * and branding before anyone signs in. Contains nothing private.
     */
    public function show(): JsonResponse
    {
        return $this->present(SchoolSetting::current());
    }

    /**
     * GET /school/logo/{hash}: a logo that is or was published. Public like
     * GET /school; a draft's logo is a 404. The address changes with the
     * file, so clients can keep it for good.
     */
    public function logo(string $hash): Response
    {
        $logo = BrandingLogo::query()->where('hash', $hash)
            ->whereHas('brandings', fn ($q) => $q->whereNotNull('version'))->firstOrFail();

        return response(base64_decode($logo->data), 200, [
            'Content-Type' => 'image/png',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'public, max-age=31536000, immutable',
        ]);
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
        $branding = Branding::current();

        return response()->json(['data' => [
            'default_locale' => $settings->default_locale->value,
            'locales' => array_map(
                fn (Locale $l) => ['code' => $l->value, 'name' => $l->nativeName()],
                Locale::cases(),
            ),
            'timezone' => $settings->timezone, // clients show moments in it
            'branding' => [
                'version' => $branding->version, // 0: the CareBridge default
                'name' => $branding->displayName(),
                'colors' => $branding->colors(),
                'logo' => $branding->logo?->path(), // relative to /api/v1; null: the client's own placeholder
            ],
        ]]);
    }
}
