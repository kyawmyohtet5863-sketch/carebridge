<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Capability;
use App\Http\Controllers\Controller;
use App\Models\Branding;
use App\Services\AccessService;
use App\Services\BrandingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The branding draft and its published versions. Editing needs
 * `branding.edit`, publishing `branding.publish` (checked by the routes);
 * either one may look. Every step answers with the new state.
 */
class BrandingController extends Controller
{
    /** How many earlier versions are offered for recovery. */
    private const VERSIONS = 20;

    public function __construct(
        private readonly BrandingService $branding,
        private readonly AccessService $access,
    ) {}

    /** GET /branding */
    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless(
            $this->access->can($user, Capability::BrandingEdit) || $this->access->can($user, Capability::BrandingPublish),
            403,
            'You do not have permission to see the branding draft.',
        );

        return $this->present();
    }

    /** PUT /branding/draft { revision, name, primary_color, accent_color }: null is the CareBridge default. */
    public function update(Request $request): JsonResponse
    {
        $color = ['present', 'nullable', 'string', 'regex:/^#[0-9a-fA-F]{6}$/D'];
        $data = $request->validate([
            'revision' => ['required', 'integer'],
            // One line of visible text: no control or text-direction characters.
            'name' => ['present', 'nullable', 'string', 'max:60', 'not_regex:/[\p{Cc}\x{202A}-\x{202E}\x{2066}-\x{2069}]/u'],
            'primary_color' => $color,
            'accent_color' => $color,
        ], [
            'primary_color.regex' => 'Enter a colour such as #0f766e.',
            'accent_color.regex' => 'Enter a colour such as #1d4ed8.',
        ]);
        $this->branding->update($request->user(), (int) $data['revision'], [
            'name' => $data['name'],
            'primary_color' => $data['primary_color'],
            'accent_color' => $data['accent_color'],
        ]);

        return $this->present();
    }

    /** POST /branding/draft/logo (multipart) { revision, logo } */
    public function storeLogo(Request $request): JsonResponse
    {
        $data = $request->validate([
            'revision' => ['required', 'integer'],
            'logo' => ['required', 'file'],
        ]);
        $this->branding->setLogo($request->user(), (int) $data['revision'], $data['logo']->getContent());

        return $this->present();
    }

    /** DELETE /branding/draft/logo { revision } */
    public function destroyLogo(Request $request): JsonResponse
    {
        $this->branding->removeLogo($request->user(), $this->revision($request));

        return $this->present();
    }

    /** POST /branding/draft/restore { revision, version }: version 0 is the CareBridge default. */
    public function restore(Request $request): JsonResponse
    {
        $data = $request->validate([
            'revision' => ['required', 'integer'],
            'version' => ['required', 'integer', 'between:0,2147483647'],
        ]);
        $this->branding->restore($request->user(), (int) $data['revision'], (int) $data['version']);

        return $this->present();
    }

    /** POST /branding/publish { revision } */
    public function publish(Request $request): JsonResponse
    {
        $this->branding->publish($request->user(), $this->revision($request));

        return $this->present();
    }

    private function revision(Request $request): int
    {
        return (int) $request->validate(['revision' => ['required', 'integer']])['revision'];
    }

    private function present(): JsonResponse
    {
        $draft = $this->branding->draft();
        $current = Branding::current();
        $versions = Branding::query()->whereNotNull('version')->with('updater')
            ->orderByDesc('version')->limit(self::VERSIONS)->get();
        $problems = $this->branding->problems($draft);

        return response()->json(['data' => [
            'draft' => [
                'revision' => $draft->revision,
                'name' => $draft->name,
                'primary_color' => $draft->primary_color,
                'accent_color' => $draft->accent_color,
                'has_logo' => $draft->logo_id !== null,
                'updated_by' => $draft->updater?->name,
                'has_changes' => $this->branding->differs($draft, $current),
                // As they would look when published. An unpublished logo has no public address.
                'preview' => [
                    'name' => $draft->displayName(),
                    'colors' => $draft->colors(),
                    'logo' => $draft->logo?->dataUri(),
                ],
                'errors' => (object) array_map(fn (array $p) => [$p[1]], $problems),
                'error_codes' => (object) array_map(fn (array $p) => [$p[0]], $problems),
            ],
            'published_version' => $current->version,
            'versions' => $versions->map(fn (Branding $v) => [
                'version' => $v->version,
                'name' => $v->displayName(),
                'primary_color' => $v->colors()['primary']['700'],
                'accent_color' => $v->colors()['accent']['700'],
                'has_logo' => $v->logo_id !== null,
                'published_by' => $v->updater?->name,
                'published_at' => $v->published_at?->toIso8601String(),
            ]),
        ]]);
    }
}
